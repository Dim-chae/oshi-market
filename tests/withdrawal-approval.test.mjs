import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=async(source)=>import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText).toString('base64')}`);
const {processWithdrawal,ownedPhotoPath}=await compile(readFileSync(new URL('../src/lib/withdrawals/process.ts',import.meta.url),'utf8'));
const uid='00000000-0000-0000-0000-000000000004',id='00000000-0000-0000-0000-000000000100',url='https://fixture.supabase.co';
const photo=path=>`${url}/storage/v1/object/public/listing-photos/${path}`;
function fixture(){
 let state={id,userId:uid,state:'processing',filesDone:false,retainPhotos:[photo(`${uid}/proof.jpg`)]},files=[`${uid}/proof.jpg`,`${uid}/draft.jpg`];
 const calls=[];
 const deps={operation:async(action)=>{calls.push(action);if(action==='files_done')state.filesDone=true;if(action==='finish')state.state='completed';return {...state};},files:async()=>files,archive:async(...args)=>{calls.push(['archive',...args]);},remove:async(paths)=>{calls.push(['remove',...paths]);files=[];},deleteIdentity:async(user)=>{calls.push(['delete',user]);}};
 return {deps,calls,setState:patch=>Object.assign(state,patch),setFiles:values=>{files=values;}};
}
test('preserves transaction evidence before removing files and deletes identity only after media completion',async()=>{
 const f=fixture();const result=await processWithdrawal(f.deps,url);assert.equal(result.state,'completed');
 assert.deepEqual(f.calls,['begin',['archive',`${uid}/proof.jpg`,`${id}/proof.jpg`],['remove',`${uid}/proof.jpg`,`${uid}/draft.jpg`],'files_done',['delete',uid],'finish']);
});
test('archive or removal failure never reports completion or deletes identity',async()=>{
 for(const step of ['archive','remove']){const f=fixture();f.deps[step]=async()=>{throw Error('failed');};await assert.rejects(()=>processWithdrawal(f.deps,url));assert.ok(!f.calls.includes('files_done'));assert.ok(!f.calls.some(c=>Array.isArray(c)&&c[0]==='delete'));}
});
test('bounded cleanup leaves processing state until another batch finishes',async()=>{
 const f=fixture();f.deps.remove=async()=>{};const result=await processWithdrawal(f.deps,url);assert.equal(result.state,'processing');assert.ok(!f.calls.includes('files_done'));
});
test('identity deletion failure can resume without repeating media cleanup; completed requests are no-ops',async()=>{
 const f=fixture();f.setState({filesDone:true});f.deps.deleteIdentity=async()=>{throw Error('lost response');};await assert.rejects(()=>processWithdrawal(f.deps,url));assert.deepEqual(f.calls,['begin']);
 f.setState({state:'completed'});assert.equal((await processWithdrawal(f.deps,url)).state,'completed');assert.deepEqual(f.calls,['begin','begin']);
});
test('only project-owned flat upload paths are accepted',async()=>{
 assert.equal(ownedPhotoPath(photo(`${uid}/proof.jpg`),url,uid),`${uid}/proof.jpg`);
 for(const path of [`${uid}/../proof.jpg`,`${uid}/%2e%2e/proof.jpg`,`${uid}/folder/proof.jpg`,'other/proof.jpg'])assert.equal(ownedPhotoPath(photo(path),url,uid),null);
 assert.equal(ownedPhotoPath(photo(`${uid}/proof.jpg`).replace(url,'https://foreign.test'),url,uid),null);
 const f=fixture();f.setFiles(['other/proof.jpg']);await assert.rejects(()=>processWithdrawal(f.deps,url));assert.ok(!f.calls.some(c=>Array.isArray(c)&&['remove','delete'].includes(c[0])));
});

let admin=true,user=true,approved=0,approvalError=false;
const client={auth:{getUser:async()=>({data:{user:user?{id:uid}:null},error:null})},rpc:async()=>({data:admin,error:null})};
globalThis.__withdrawalRouteFixture={createClient:()=>client,approveWithdrawal:async()=>{approved++;if(approvalError)throw Error('PRIVATE DATABASE DETAIL');return {state:'completed'};}};
let route=readFileSync(new URL('../src/app/api/admin/withdrawals/route.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
route=readFileSync(new URL('../src/lib/request-body.ts',import.meta.url),'utf8')+'\n'+route;
route='const {createClient,approveWithdrawal}=globalThis.__withdrawalRouteFixture;\n'+route;
const {POST}=await compile(route);
const request=(options={})=>new Request('https://oshi.market/api/admin/withdrawals',{method:'POST',headers:{origin:'https://oshi.market',authorization:'Bearer fixture','content-type':'application/json',...options.headers},body:options.body??JSON.stringify({id})});
test('approval API rejects cross-origin, anonymous and non-admin calls before any mutation',async()=>{
 process.env.NEXT_PUBLIC_SUPABASE_URL=url;process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='fixture';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture';
 assert.equal((await POST(request({headers:{origin:'https://foreign.test'}}))).status,403);
 assert.equal((await POST(request({headers:{authorization:''}}))).status,401);
 user=false;assert.equal((await POST(request())).status,401);user=true;
 admin=false;assert.equal((await POST(request())).status,403);admin=true;assert.equal(approved,0);
});
test('approval API validates request, returns safe errors and reports only verified processing state',async()=>{
 assert.equal((await POST(request({body:JSON.stringify({id:'bad'})}))).status,409);assert.equal(approved,0);
 approvalError=true;const failure=await POST(request());assert.equal(failure.status,409);assert.ok(!(await failure.text()).includes('PRIVATE'));
 approvalError=false;const response=await POST(request());assert.equal(response.status,200);assert.deepEqual(await response.json(),{state:'completed'});
});
test('oversized withdrawal input is rejected before account deletion',async()=>{
 const before=approved;
 assert.equal((await POST(request({body:JSON.stringify({id,note:'가'.repeat(400)}),headers:{'content-length':'1'}}))).status,409);
 assert.equal(approved,before);
});

const serverSource=readFileSync(new URL('../src/lib/withdrawals/server.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
globalThis.__withdrawalServerFixture={processWithdrawal};
const {approveWithdrawal}=await compile('const {processWithdrawal}=globalThis.__withdrawalServerFixture;\n'+serverSource);
function serverFixture({copyLost=false,lookupMissing=false,authDeleted=false}={}){
 let files=[{id:'file-id',name:'proof.jpg'}],state='processing',filesDone=false;const archived=new Set(),calls=[];
 const db={rpc:async(_name,args)=>{calls.push(args.p_action);if(args.p_action==='files_done')filesDone=true;if(args.p_action==='finish'){if(!authDeleted)return {error:Error('identity remains')};state='completed';}return {data:{id,userId:uid,state,filesDone,retainPhotos:[photo(`${uid}/proof.jpg`)]},error:null};},
 storage:{from:bucket=>({list:async()=>({data:files,error:null}),exists:async path=>({data:archived.has(path),error:null}),copy:async(_source,path,options)=>{assert.equal(options.destinationBucket,'withdrawal-retained');archived.add(path);calls.push('copy');return {error:copyLost?Error('lost response'):null};},remove:async()=>{assert.equal(bucket,'listing-photos');files=[];calls.push('remove');return {error:null};}})},
 auth:{admin:{getUserById:async()=>lookupMissing?{error:{status:404},data:{user:null}}:{error:null,data:{user:{deleted_at:authDeleted?'date':null}}},deleteUser:async(user,soft)=>{assert.equal(user,uid);assert.equal(soft,true);authDeleted=true;calls.push('deleteIdentity');return {error:null};}}}};
 return {db,calls};
}
test('storage adapter recovers a lost copy response and uses soft identity deletion',async()=>{
 const f=serverFixture({copyLost:true});assert.equal((await approveWithdrawal(f.db,id,uid,url)).state,'completed');assert.deepEqual(f.calls,['begin','copy','remove','files_done','deleteIdentity','finish']);
});
test('missing Auth lookup may resume only when database completion proves deletion',async()=>{
 const deleted=serverFixture({lookupMissing:true,authDeleted:true});assert.equal((await approveWithdrawal(deleted.db,id,uid,url)).state,'completed');
 const live=serverFixture({lookupMissing:true});await assert.rejects(()=>approveWithdrawal(live.db,id,uid,url));
});
test('large evidence plans use one database completion checkpoint instead of per-file network verification',async()=>{
 const f=fixture();f.setFiles([]);f.setState({retainPhotos:Array.from({length:1000},(_,n)=>photo(`${uid}/proof-${n}.jpg`))});
 assert.equal((await processWithdrawal(f.deps,url)).state,'completed');
 assert.deepEqual(f.calls,['begin','files_done',['delete',uid],'finish']);
});
