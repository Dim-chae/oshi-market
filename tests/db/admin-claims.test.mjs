import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const name = `oshi-claims-test-${process.pid}`;
const order = '00000000-0000-0000-0000-000000000100';
const admin = '00000000-0000-0000-0000-000000000001';
function sql(input) {
  return execFileSync('docker', ['exec', '-i', name, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function asUser(id, statement) {
  return `set local role authenticated; select set_config('request.jwt.claim.sub', '${id}', true); ${statement}`;
}
function transaction(statement) { return sql(`begin; ${statement} rollback;`); }
before(async () => {
  execFileSync('docker', ['run', '--rm', '-d', '--network', 'none', '--name', name, '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:17-alpine'], { stdio: 'pipe' });
  for (let n = 0; n < 60; n++) {
    try { sql('select 1'); break; } catch (error) { if (n === 59) throw error; await setTimeout(250); }
  }
  sql(readFileSync(new URL('./bootstrap.sql', import.meta.url), 'utf8'));
  sql(readFileSync(new URL('../../supabase/024_claims.sql', import.meta.url), 'utf8'));
  sql(readFileSync(new URL('../../supabase/037_admin_claims.sql', import.meta.url), 'utf8'));
  sql(`grant select on claims to authenticated;
    insert into claims (order_id, reason, detail, photos, status, refund_amount)
    values ('${order}', 'grade', '테스트 하자', array['https://example.com/photo.jpg'], 'disputed', 1000);`);
});
after(() => { try { execFileSync('docker', ['rm', '-f', name], { stdio: 'pipe' }); } catch {} });

test('anonymous and non-admin users cannot inspect or resolve disputes', () => {
  transaction(`set local role anon; select test_rejected('select * from admin_claims()'); select test_rejected('select resolve_claim(''${order}'', ''return'', ''사유'')');`);
  for (const id of ['00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000004']) {
    transaction(asUser(id, `select test_rejected('select * from admin_claims()'); select test_rejected('select resolve_claim(''${order}'', ''return'', ''사유'')'); select test_assert((select count(*) = 0 from claim_decisions), 'history hidden');`));
  }
});
test('admin queue exposes disputed claims without granting order access', () => {
  transaction(asUser(admin, `select test_assert((select count(*) = 1 from admin_claims()), 'dispute queue'); select test_assert((select count(*) = 0 from orders), 'private orders remain hidden');`));
  transaction(`update claims set status = 'open'; ${asUser(admin, `select test_assert((select count(*) = 0 from admin_claims()), 'open excluded');`)}`);
});
test('decision validates action, note, and current state atomically', () => {
  transaction(asUser(admin, `
    select test_rejected('select resolve_claim(''${order}'', ''refund'', ''사유'')');
    select test_rejected('select resolve_claim(''${order}'', null, ''사유'')');
    select test_rejected('select resolve_claim(''${order}'', ''return'', '' '')');
    select test_rejected('select resolve_claim(''${order}'', ''return'', repeat(''a'', 2001))');
    select test_assert((select count(*) = 0 from claim_decisions), 'no invalid history');`));
  transaction(`update claims set status = 'returning'; ${asUser(admin, `select test_rejected('select resolve_claim(''${order}'', ''dismiss'', ''사유'')');`)}`);
});
test('return decision preserves money and stock, notifies both parties, and records trimmed rationale', () => {
  transaction(asUser(admin, `select resolve_claim('${order}', 'return', '  반품 사유  '); reset role;
    select test_assert((select status = 'return_requested' and refund_amount is null from claims), 'return state');
    select test_assert((select status = 'claimed' and total = 12000 from orders), 'money unchanged');
    select test_assert((select quantity = 0 and status = 'reserved' from listings), 'stock unchanged');
    select test_assert((select count(distinct user_id) = 2 from notifications), 'both notified');
    select test_assert((select note = '반품 사유' and admin_id = '${admin}' from claim_decisions), 'audit');`));
});
test('dismiss returns order to shipped and duplicate decisions are rejected', () => {
  transaction(asUser(admin, `select resolve_claim('${order}', 'dismiss', '증빙 확인');
    select test_rejected('select resolve_claim(''${order}'', ''dismiss'', ''중복'')'); reset role;
    select test_assert((select status = 'shipped' and total = 12000 from orders), 'dismissed order');
    select test_assert((select status = 'resolved' and resolved_at is not null from claims), 'closed claim');
    select test_assert((select count(*) = 1 from claim_decisions), 'one decision');`));
});
test('decision history cannot be forged, updated, or deleted by admins', () => {
  transaction(asUser(admin, `select resolve_claim('${order}', 'return', '사유');
    select test_rejected('update claim_decisions set note = ''변조''');
    select test_rejected('delete from claim_decisions');
    select test_rejected('insert into claim_decisions(order_id, admin_id, action, note) values (''${order}'', ''${admin}'', ''dismiss'', ''위조'')');`));
});
test('concurrent admin decisions produce exactly one result and one pair of notifications', async () => {
  const run = (action) => new Promise((resolve) => {
    const child = spawn('docker', ['exec', '-i', name, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.end(`begin; ${asUser(admin, `select resolve_claim('${order}', '${action}', '경합 테스트');`)} commit;`);
    child.on('close', resolve);
  });
  const results = await Promise.all([run('return'), run('dismiss')]);
  assert.equal(results.filter((code) => code === 0).length, 1);
  assert.equal(sql('select count(*) from claim_decisions').trim(), '1');
  assert.equal(sql('select count(*) from notifications').trim(), '2');
});
