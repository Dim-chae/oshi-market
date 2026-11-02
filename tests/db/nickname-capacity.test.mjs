import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const container = `oshi-nickname-capacity-${process.pid}`;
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
  sql(file('../../supabase/046_nickname_capacity.sql'));
});
after(() => {try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('pool contains 20,000 distinct short names and keeps existing profiles and trigger', () => {
  const result = sql(`select count(*),count(distinct nickname),max(char_length(nickname)) from signup_nickname_pool;
    select count(*) from sellers where nickname in ('덕친1234','직접지은이름');
    select (select oid from pg_trigger where tgname='on_auth_user_created')=(select oid from old_trigger);`);
  assert.match(result,/20000\|20000\|10\n2\nt\n/);
});

test('1,000 signups receive distinct names without numeric suffixes', () => {
  const result = tx(`insert into auth.users select gen_random_uuid() from generate_series(1,1000);
    select count(distinct nickname),count(*) filter(where nickname ~ '[0-9]') from sellers where user_id is not null;`);
  assert.match(result,/1000\|0\n/);
});

test('a repeated random starting point chooses another free name before using digits', () => {
  const result = tx(`select setseed(0.25); insert into auth.users values ('00000000-0000-0000-0000-000000000301');
    select setseed(0.25); insert into auth.users values ('00000000-0000-0000-0000-000000000302');
    select count(distinct nickname),count(*) filter(where nickname ~ '[0-9]') from sellers where user_id is not null;`);
  assert.match(result,/2\|0\n/);
});

test('the last free combination is found after wrapping around the pool', () => {
  const result = tx(`insert into sellers(nickname) select nickname from signup_nickname_pool where id<>1;
    select setseed(0.9); insert into auth.users values ('00000000-0000-0000-0000-000000000303');
    select (select nickname from sellers where user_id='00000000-0000-0000-0000-000000000303')=(select nickname from signup_nickname_pool where id=1);`);
  assert.match(result,/\nt\n/);
});

test('only an exhausted pool uses digits and existing suffixes are skipped', () => {
  const result = tx(`insert into sellers(nickname) select nickname from signup_nickname_pool;
    select setseed(0.5);
    create temp table chosen_name as select nickname from signup_nickname_pool where id=(select 1+floor(random()*20000)::integer);
    insert into sellers(nickname) select nickname||'2' from chosen_name;
    select setseed(0.5); insert into auth.users values ('00000000-0000-0000-0000-000000000304');
    select (select nickname from sellers where user_id='00000000-0000-0000-0000-000000000304')=(select nickname||'3' from chosen_name);`);
  assert.match(result,/\nt\n/);
});

test('clients cannot read or change the pool and signup does not need direct function execution', () => {
  const result = tx(`select not has_table_privilege('authenticated','signup_nickname_pool','UPDATE');
    grant select on signup_nickname_pool to authenticated;
    grant usage on schema auth to authenticated; grant insert on auth.users to authenticated;
    set local role authenticated;
    select count(*) from signup_nickname_pool;
    select not has_function_privilege('authenticated','public.handle_new_user()','EXECUTE');
    insert into auth.users values ('00000000-0000-0000-0000-000000000305');
    reset role; select count(*) from sellers where user_id='00000000-0000-0000-0000-000000000305';`);
  assert.match(result,/t\n[\s\S]*0\nt\n[\s\S]*1\n/);
});

test('concurrent signups with the same seed get different names without suffixes', async () => {
  const run = id => promisify(execFile)('docker', [...args, '-c', `begin; select setseed(0.75); insert into auth.users values ('00000000-0000-0000-0000-00000000040${id}'); select pg_sleep(0.3); commit;`]);
  await Promise.all([run(1),run(2)]);
  const names = sql("select nickname from sellers where user_id in ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000402')").trim().split('\n');
  assert.equal(new Set(names).size,2);
  for(const name of names)assert.match(name,/^[가-힣]+$/);
});
