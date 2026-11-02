import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLoginMethods,loadLoginMethods} from '../src/lib/login-methods.ts';

test('login methods accept only explicit boolean provider flags',()=>{
 assert.deepEqual(parseLoginMethods({external:{google:false,kakao:true,email:true,phone:true}}),{google:false,kakao:true,email:true});
 for(const value of [null,[],{}, {external:null},{external:{google:'true',kakao:true,email:true}},{external:{google:true,kakao:true}}]) assert.throws(()=>parseLoginMethods(value));
});
test('public settings request omits session credentials and rejects upstream failures',async()=>{
 const signal=new AbortController().signal;
 const methods=await loadLoginMethods('https://auth.example','public-key',signal,async(url,options)=>{
  assert.equal(url,'https://auth.example/auth/v1/settings');assert.equal(options.headers.apikey,'public-key');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.signal,signal);
  return Response.json({external:{google:false,kakao:true,email:false}});
 });
 assert.deepEqual(methods,{google:false,kakao:true,email:false});
 await assert.rejects(loadLoginMethods('https://auth.example','public-key',signal,async()=>Response.json({},{status:503})));
 await assert.rejects(loadLoginMethods('https://auth.example','public-key',signal,async()=>Response.json({external:{}})));
});
