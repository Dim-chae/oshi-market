import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const container = `oshi-profile-test-${process.pid}`;
const owner = '00000000-0000-0000-0000-000000000003';
const other = '00000000-0000-0000-0000-000000000002';
const identity = (id) => `reset role; select set_config('request.jwt.claim.sub','${id}',true); set local role authenticated;`;
function sql(input) { return execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}); }
const tx = (input) => sql(`begin; ${input} rollback;`);
before(async () => {
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
 sql(`alter table sellers add column interests text[] default '{치이카와}', add column nickname text default '판매자', add column avatar_url text;
 alter table sellers enable row level security;
 create policy "public seller read" on sellers for select using(true);
 create policy "own seller update" on sellers for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
 grant select on sellers to anon,authenticated; grant update on sellers to authenticated;`);
 sql(readFileSync(new URL('../../supabase/042_seller_profile.sql',import.meta.url),'utf8'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
test('owner updates public profile together while recommendation interests stay unchanged',()=>tx(`${identity(owner)}
 update sellers set nickname='새 이름',bio=E'소개 첫 줄\n둘째 줄',profile_genres=array['치이카와','직접 입력 장르'],avatar_url='https://example.test/avatar.jpg';
 select test_assert((select bio like '소개%' and cardinality(profile_genres)=2 and interests=array['치이카와'] and nickname='새 이름' and avatar_url is not null from sellers),'profile saved separately');
 update sellers set bio='',profile_genres='{}',avatar_url=null;
 select test_assert((select bio='' and profile_genres='{}' and avatar_url is null from sellers),'optional fields cleared');`));
test('public profile is readable but guests and other accounts cannot edit or take ownership',()=>tx(`${identity(owner)} update sellers set bio='공개 소개';
 ${identity(other)} update sellers set bio='침입'; select test_assert((select bio='공개 소개' from sellers),'other update ignored');
 ${identity(owner)} select test_rejected('update sellers set user_id=''${other}''');
 reset role; set local role anon; select test_assert((select bio='공개 소개' from sellers),'guest reads profile'); select test_rejected('update sellers set bio=''guest''');`));
test('database rejects invalid genre limits, empty tags, duplicates and bypassed long bio',()=>tx(`${identity(owner)}
 select test_rejected('update sellers set bio=repeat(''가'',501)');
 select test_rejected('update sellers set profile_genres=array(select n::text from generate_series(1,11)n)');
 select test_rejected('update sellers set profile_genres=array[repeat(''가'',41)]');
 select test_rejected('update sellers set profile_genres=array['''']');
 select test_rejected('update sellers set profile_genres=array['' padded '']');
 select test_rejected('update sellers set profile_genres=array[''Same'',''same'']');
 select test_rejected('update sellers set profile_genres=array[null]');
 select test_rejected('update sellers set profile_genres=E''{line\\nfeed}''');
 select test_rejected('update sellers set profile_genres=array[[''a''],[''b'']]');
 select test_assert((select bio='' and profile_genres='{}' from sellers),'failed updates unchanged');`));
test('maximum valid biography and ten genre labels are accepted',()=>tx(`${identity(owner)} update sellers set bio=repeat('가',500),profile_genres=array(select n::text from generate_series(1,10)n);
 select test_assert((select char_length(bio)=500 and cardinality(profile_genres)=10 from sellers),'boundary accepted');`));
