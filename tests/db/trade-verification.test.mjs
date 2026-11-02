import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const container=`oshi-verification-${process.pid}`;
const buyer='00000000-0000-0000-0000-000000000002',owner='00000000-0000-0000-0000-000000000003';
const seller='00000000-0000-0000-0000-000000000010',listing='00000000-0000-0000-0000-000000001000';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const tx=body=>sql(`begin; ${body} rollback;`);
const as=uid=>`reset role; select set_config('request.jwt.claim.sub','${uid}',true); set local role authenticated;`;
const reject=q=>`select test_rejected('${q.replaceAll("'","''")}');`;
const verifyIdentity=uid=>`reset role; insert into identity_verifications(user_id,provider,reference,verified_at) values('${uid}','test-provider','test-${uid}',now());`;
const verifyBank=`reset role; insert into bank_verifications(seller_id,identity_id,identity_verified_at,bank_token,provider,reference,verified_at)
 select '${seller}',i.id,i.verified_at,b.verification_token,'test-provider','test-bank',now() from identity_verifications i,seller_bank b where i.user_id='${owner}' and b.seller_id='${seller}';`;
const qualified=`${verifyIdentity(buyer)} ${verifyIdentity(owner)} ${verifyBank}`;
const order=(method='safe')=>`select place_order('${seller}',array['${listing}']::uuid[],'normal','${method}','홍길동','01012345678','서울 중구 세종대로 110',null,null)`;
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));sql('create role service_role bypassrls;');sql(file('./direct-payment-fixture.sql'));
 sql(file('../../supabase/021_quantity.sql'));sql('update listings set quantity=5;');
 sql(file('../../supabase/025_claim_note_dedupe.sql'));sql(file('../../supabase/041_order_shipping_validation.sql'));sql(file('../../supabase/043_direct_payment_stages.sql'));
 sql(`alter table listings enable row level security; grant select,insert,update,delete on listings to authenticated;
 create policy "read listings" on listings for select using(true);
 create policy "own insert" on listings for insert to authenticated with check(seller_id=my_seller_id());
 create policy "own update" on listings for update to authenticated using(seller_id=my_seller_id()) with check(seller_id=my_seller_id());`);
 sql(file('../../supabase/044_trade_verification.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('unverified buyer cannot place either payment type; stock and old orders stay unchanged',()=>{
 for(const method of ['safe','direct'])tx(`${verifyIdentity(owner)} ${verifyBank} ${as(buyer)} ${reject(order(method))} reset role;
 select test_assert((select quantity=5 from listings where id='${listing}'),'failed order stock unchanged');
 select test_assert((select count(*)=2 from orders),'no new order');`);
});
test('verified buyer may buy without their own bank but unverified seller blocks a new order',()=>{
 tx(`${verifyIdentity(buyer)} ${as(buyer)} ${reject(order())}`);
 tx(`${qualified} ${as(buyer)} ${order()}; select test_assert((my_trade_eligibility()->>'identity_verified')::boolean,'buyer verified');
 select test_assert(not (my_trade_eligibility()->>'bank_verified')::boolean,'buyer bank not required');`);
});
test('seller identity alone cannot publish; verified bank permits publication and republication',()=>{
 tx(`${verifyIdentity(owner)} ${as(owner)} ${reject(`update listings set title='new title' where id='${listing}'`)}
 update listings set status='hidden' where id='${listing}'; ${reject(`update listings set status='active' where id='${listing}'`)}
 ${verifyBank} ${as(owner)} update listings set status='active' where id='${listing}';
 select test_assert(can_publish_listing('${seller}'),'seller qualified');`);
});
test('hidden listing drafts remain allowed but active inserts and forged evidence do not',()=>{
 tx(`${as(owner)} insert into listings(id,seller_id,status,quantity) values(gen_random_uuid(),'${seller}','hidden',1);
 ${reject(`insert into listings(id,seller_id,status,quantity) values(gen_random_uuid(),'${seller}','active',1)`)}
 ${reject(`insert into identity_verifications(user_id,provider,reference,verified_at) values('${owner}','fake','fake',now())`)}
 ${reject(`select * from bank_verifications`)}
 reset role; grant all on identity_verifications,bank_verifications to authenticated;
 ${as(owner)} ${reject(`insert into identity_verifications(user_id,provider,reference,verified_at) values('${owner}','fake','fake',now())`)}
 select test_assert((select count(*)=0 from identity_verifications),'RLS hides evidence even with grants');`);
});
test('changing and restoring bank data invalidates old evidence and clients cannot restore its token',()=>{
 tx(`${qualified} create temp table old_bank as select * from seller_bank;
 ${as(owner)} update seller_bank set account='987654321' where seller_id='${seller}';
 select test_assert(not can_publish_listing('${seller}'),'changed bank invalid');
 update seller_bank set account='123456789' where seller_id='${seller}';
 reset role; update seller_bank set verification_token=(select verification_token from old_bank) where seller_id='${seller}';
 ${as(owner)} select test_assert(not can_publish_listing('${seller}'),'restoring data or token cannot restore evidence');
 ${as(buyer)} ${reject(order())}`);
});
test('deleting and recreating bank or revoking identity cannot reuse old eligibility',()=>{
 tx(`${qualified} ${as(owner)} delete from seller_bank where seller_id='${seller}';
 insert into seller_bank(seller_id,bank,account,holder) values('${seller}','테스트 은행','123456789','테스트 판매자');
 select test_assert(not can_publish_listing('${seller}'),'new bank token');`);
 tx(`${qualified} reset role; update identity_verifications set revoked_at=now() where user_id='${owner}';
 ${as(owner)} select test_assert(not (my_trade_eligibility()->>'identity_verified')::boolean,'revoked identity');
 ${as(buyer)} ${reject(order())}`);
});
test('eligibility exposes only own booleans and helper functions are not callable by clients',()=>{
 tx(`${qualified} ${as(owner)} select test_assert((my_trade_eligibility()->>'bank_verified')::boolean,'owner verified');
 ${as(buyer)} select test_assert(not can_publish_listing('${seller}'),'cannot query another seller eligibility');
 ${reject(`select seller_has_trade_verification('${seller}')`)} ${reject(`select identity_is_verified('${owner}')`)}
 reset role; set local role anon; ${reject('select my_trade_eligibility()')}`);
});
test('legacy accepted orders still cancel and restore stock after the seller becomes unqualified',()=>{
 tx(`${qualified} reset role; update identity_verifications set revoked_at=now() where user_id='${owner}';
 ${as(owner)} select cancel_direct_order('00000000-0000-0000-0000-000000000100'); reset role;
 select test_assert((select quantity=6 from listings where id='${listing}'),'legacy stock restored');
 select test_assert((select status='cancelled' from orders where id='00000000-0000-0000-0000-000000000100'),'legacy canceled');`);
});
test('only trusted service evidence grants identity and revoked buyers cannot order',()=>{
 tx(`set local role service_role;
 insert into identity_verifications(user_id,provider,reference,verified_at) values('${buyer}','test-provider','trusted-buyer',now());
 ${verifyIdentity(owner)} ${verifyBank} ${as(buyer)}
 select test_assert((my_trade_eligibility()->>'identity_verified')::boolean,'trusted evidence visible as own flag');
 reset role; update identity_verifications set revoked_at=now() where user_id='${buyer}';
 ${as(buyer)} ${reject(order())} ${reject(order('direct'))}`);
});
test('new identity evidence invalidates a bank tied to the previous identity result',()=>{
 tx(`${qualified} reset role; update identity_verifications set verified_at=now()+interval '1 second' where user_id='${owner}';
 ${as(owner)} select test_assert((my_trade_eligibility()->>'identity_verified')::boolean,'identity still verified');
 select test_assert(not can_publish_listing('${seller}'),'bank must match current identity result');`);
});
