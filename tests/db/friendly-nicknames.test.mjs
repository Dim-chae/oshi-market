import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const container = `oshi-nicknames-${process.pid}`;
const args = ['exec', '-i', container, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'];
const sql = input => execFileSync('docker', args, { input, encoding: 'utf8', stdio: ['pipe','pipe','pipe'] });
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const tx = input => sql(`begin; ${input} rollback;`);
before(async () => {
  execFileSync('docker', ['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'], { stdio: 'pipe' });
  for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
  sql(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
    create table public.sellers(id uuid primary key default gen_random_uuid(),user_id uuid unique references auth.users on delete cascade,nickname text not null);
    insert into sellers(nickname) values ('덕친1234'),('직접지은이름');`);
  const old = file('../../supabase/002_auth_free_listings.sql');
  sql(old.slice(old.indexOf('create function public.handle_new_user()'),old.indexOf('-- 쓰기:')));
  sql("create table old_trigger as select oid from pg_trigger where tgname='on_auth_user_created'");
  sql(file('../../supabase/045_friendly_nicknames.sql'));
});
after(() => {try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('signup creates short word combinations without default digits and keeps the existing trigger', () => {
  const result = tx(`insert into auth.users select gen_random_uuid() from generate_series(1,100);
    select count(*) from sellers where user_id is not null and nickname ~ '^[가-힣]{3,9}[0-9]*$';
    select count(distinct nickname) from sellers where user_id is not null;
    select exists(select 1 from sellers where user_id is not null and nickname ~ '^[가-힣]+$');
    select (select oid from pg_trigger where tgname='on_auth_user_created')=(select oid from old_trigger);`);
  assert.match(result, /100\n100\nt\nt\n/);
});

test('a colliding generated name gets a suffix only when needed, skipping existing suffixes', () => {
  const result = tx(`select setseed(0.25); insert into auth.users values ('00000000-0000-0000-0000-000000000101');
    create temp table first_name as select nickname from sellers where user_id='00000000-0000-0000-0000-000000000101';
    insert into sellers(nickname) select nickname||'2' from first_name;
    select setseed(0.25); insert into auth.users values ('00000000-0000-0000-0000-000000000102');
    select (select nickname from sellers where user_id='00000000-0000-0000-0000-000000000102')=(select nickname||'3' from first_name);`);
  assert.match(result, /\nt\n/);
});

test('migration preserves existing names and profile edits remain independent of signup', () => {
  const result = tx(`select count(*) from sellers where nickname in ('덕친1234','직접지은이름');
    insert into auth.users values ('00000000-0000-0000-0000-000000000103');
    update sellers set nickname='내가고른이름' where user_id='00000000-0000-0000-0000-000000000103';
    select count(*) from sellers where nickname='내가고른이름';
    select not has_function_privilege('authenticated','public.handle_new_user()','EXECUTE');
    select not has_function_privilege('anon','public.handle_new_user()','EXECUTE');`);
  assert.match(result, /2\n[\s\S]*1\nt\nt\n/);
});

test('concurrent signups with the same random seed receive different nicknames', async () => {
  const run = id => promisify(execFile)('docker', [...args, '-c', `begin; select setseed(0.75); insert into auth.users values ('00000000-0000-0000-0000-00000000020${id}'); select pg_sleep(0.3); commit;`]);
  await Promise.all([run(1),run(2)]);
  const names = sql("select nickname from sellers where user_id in ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000202') order by length(nickname),nickname").trim().split('\n');
  assert.equal(names.length,2);
  assert.match(names[0],/^[가-힣]+$/);
  assert.equal(names[1],names[0]+'2');
});
