import {test} from 'node:test';
import assert from 'node:assert/strict';
test('photo contribution responses require an explicit versioned boolean or undecided state',async()=>{
 const {readPhotoContribution}=await import('../src/lib/photo-contribution.ts');
 for(const allowed of [null,false,true])assert.equal(readPhotoContribution({allowed,first_listing_id:null,policy_version:1}).allowed,allowed);
 for(const value of [null,{},[],{allowed:'true',first_listing_id:null,policy_version:1},{allowed:true,first_listing_id:null,policy_version:2}])assert.throws(()=>readPhotoContribution(value));
});
