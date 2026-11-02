import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-genres-test-${process.pid}`;
const admin = '00000000-0000-0000-0000-000000000001';
const user = '00000000-0000-0000-0000-000000000002';
const other = '00000000-0000-0000-0000-000000000004';
function sql(input) {
  return execFileSync('docker', ['exec', '-i', container, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
const identity = (id) => `reset role; select set_config('request.jwt.claim.sub', '${id}', true); set local role authenticated;`;
const tx = (input) => sql(`begin; ${input} rollback;`);
before(async () => {
  execFileSync('docker', ['run', '--rm', '-d', '--network', 'none', '--name', container, '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:17-alpine'], { stdio: 'pipe' });
  for (let n = 0; n < 60; n++) {
    try { sql('select 1'); break; } catch (error) { if (n === 59) throw error; await setTimeout(250); }
  }
  sql(readFileSync(new URL('./bootstrap.sql', import.meta.url), 'utf8'));
  sql(`create table public.franchises (id text primary key, name text not null, aliases text[] not null default '{}');
    alter table public.franchises enable row level security;
    create policy "public read" on public.franchises for select using (true);
    grant select on public.franchises to anon, authenticated;
    insert into public.franchises values ('chiikawa', '치이카와', array['먼작귀']);`);
  sql(readFileSync(new URL('../../supabase/038_genre_requests.sql', import.meta.url), 'utf8'));
});
after(() => { try { execFileSync('docker', ['rm', '-f', container], { stdio: 'pipe' }); } catch {} });

test('genre submission requires authentication and a bounded, nonempty new name', () => {
  tx(`set local role anon; select test_rejected('select request_genre(''새 장르'')'); select test_rejected('select * from genre_requests');`);
  tx(`${identity(user)}
    select test_rejected('select request_genre(null)');
    select test_rejected('select request_genre(E''  \\t  '')');
    select test_rejected('select request_genre(repeat(''가'',81))');
    select test_rejected('select request_genre('' 치 이 카 와 '')');
    select test_rejected('select request_genre(''먼 작 귀'')');
    select test_assert((select count(*) = 0 from genre_requests), 'invalid names rejected');`);
});
test('same-user pending requests are idempotent across whitespace and case; other users stay private', () => {
  tx(`${identity(user)} select request_genre('  Test   Genre '); select request_genre('testgenre');
    select test_assert((select count(*) = 1 from genre_requests), 'idempotent request');
    ${identity(other)} select test_assert((select count(*) = 0 from genre_requests), 'other history hidden'); select request_genre('Test Genre');
    select test_assert((select count(*) = 1 from genre_requests), 'own request only');
    ${identity(admin)} select test_assert((select count(*) = 2 from genre_requests), 'admin sees queue');`);
});
test('users and admins cannot forge, edit, or remove request rows directly', () => {
  tx(`${identity(user)} select request_genre('테스트 요청');
    select test_rejected('update genre_requests set status = ''rejected''');
    select test_rejected('delete from genre_requests');
    select test_rejected('insert into genre_requests (user_id,name) values (''${other}'',''위조'')');
    select test_rejected('select review_genre_request((select id from genre_requests limit 1),''reject'')');
    ${identity(admin)} select test_rejected('update genre_requests set name = ''변조''');`);
});
test('approval creates one canonical genre with the requested alias, reviewer, and notification', () => {
  tx(`${identity(user)} select request_genre('테스트 별명');
    ${identity(admin)} select review_genre_request((select id from genre_requests limit 1),'approve','테스트 정식 이름');
    select test_assert((select count(*) = 1 from franchises where name='테스트 정식 이름' and '테스트 별명'=any(aliases)), 'canonical and alias');
    select test_assert((select status='approved' and reviewed_by='${admin}' and reviewed_at is not null and franchise_id is not null from genre_requests), 'review recorded');
    select test_rejected('select review_genre_request((select id from genre_requests limit 1),''reject'')');
    reset role; select test_assert((select count(*) = 1 from notifications where user_id='${user}' and title='장르 등록 완료'), 'one notification');`);
});
test('linking reuses an existing genre and adds its missing requested alias', () => {
  tx(`${identity(user)} select request_genre('테스트 장르 별명');
    ${identity(admin)} select test_rejected('select review_genre_request((select id from genre_requests limit 1),''link'',null,''missing'')');
    select review_genre_request((select id from genre_requests limit 1),'link',null,'chiikawa');
    select test_assert((select count(*) = 1 from franchises), 'no extra canonical');
    select test_assert((select '테스트 장르 별명'=any(aliases) from franchises where id='chiikawa'), 'alias added');
    select test_assert((select franchise_id='chiikawa' and status='approved' from genre_requests), 'linked request');`);
});
test('rejection preserves history, sends a notification, and permits a new request', () => {
  tx(`${identity(user)} select request_genre('테스트 거절');
    ${identity(admin)} select review_genre_request((select id from genre_requests limit 1),'reject');
    ${identity(user)} select request_genre('테스트 거절');
    select test_assert((select count(*)=2 from genre_requests), 'history retained');
    reset role; select test_assert((select count(*)=1 from notifications where title='장르 등록 요청 거절'), 'rejected notification');
    select test_assert((select count(*)=1 from franchises), 'no rejected canonical');`);
});
test('approval and alias linking reject collisions introduced after submission', () => {
  tx(`${identity(user)} select request_genre('테스트 충돌'); reset role;
    insert into franchises values ('late', '테스트 충돌', '{}');
    ${identity(admin)} select test_rejected('select review_genre_request((select id from genre_requests limit 1),''approve'',''새 정식 이름'')');
    select test_rejected('select review_genre_request((select id from genre_requests limit 1),''link'',null,''chiikawa'')');
    select test_rejected('select review_genre_request((select id from genre_requests limit 1),null)');
    select test_assert((select status='pending' from genre_requests), 'state unchanged');`);
});
test('concurrent approvals cannot create two genres with the same canonical name', async () => {
  sql(`begin; ${identity(user)} select request_genre('경합 요청 A'); select request_genre('경합 요청 B'); commit;`);
  const ids = sql('select id from genre_requests order by name').trim().split('\n');
  const run = (id) => new Promise((resolve) => {
    const child = spawn('docker', ['exec', '-i', container, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.stdin.end(`begin; ${identity(admin)} select review_genre_request('${id}','approve','동일 정식 이름'); commit;`);
    child.on('close', resolve);
  });
  const results = await Promise.all(ids.map(run));
  assert.equal(results.filter((code) => code === 0).length, 1);
  assert.equal(sql("select count(*) from franchises where name='동일 정식 이름'").trim(), '1');
  assert.equal(sql('select count(*) from notifications').trim(), '1');
});
