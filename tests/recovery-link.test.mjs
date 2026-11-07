import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryTokenFromLink } from '../src/lib/recovery-link.ts';
import { authRedirectOrigin } from '../src/lib/auth-redirect.ts';

const project='https://project.supabase.co';
const token='0123456789abcdef'.repeat(4);
const link=`${project}/auth/v1/verify?token=${token}&type=recovery&redirect_to=https%3A%2F%2Foshi.market`;
test('recover only the configured project recovery hash without following its production redirect',()=>{
  assert.equal(recoveryTokenFromLink(` ${link} `,project),token);
  assert.equal(recoveryTokenFromLink(link,project+'/'),token);
});
test('reject wrong sites, credential URLs, other auth operations and ambiguous or missing hashes',()=>{
  for(const url of [link.replace(project,'https://evil.example'),link.replace('https://','http://'),link.replace('project.supabase.co','project.supabase.co.evil.example'),link.replace('https://','https://user:pass@'),link.replace('/verify','/callback'),link.replace('type=recovery','type=signup'),link+'&type=recovery',link+'&token='+token,link.replace(token,''),link+'#fragment','javascript:alert(1)','not a URL']) {
    assert.equal(recoveryTokenFromLink(url,project),null,url);
  }
});
test('auth redirects use the actual local preview target and use normal origins outside development preview',t=>{
  const saved={mode:process.env.NODE_ENV,window:globalThis.window,base:globalThis.__MEW_PORT_PREVIEW_BASE_PATH__,virtual:globalThis.__mewBrowserVirtualUrl};
  t.after(()=>{
    if(saved.mode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=saved.mode;
    for(const [key,val] of [['window',saved.window],['__MEW_PORT_PREVIEW_BASE_PATH__',saved.base],['__mewBrowserVirtualUrl',saved.virtual]])if(val===undefined)delete globalThis[key];else globalThis[key]=val;
  });
  globalThis.window={location:{origin:'https://mew.example'}};
  globalThis.__MEW_PORT_PREVIEW_BASE_PATH__='/__mew_port_preview/session';
  globalThis.__mewBrowserVirtualUrl='http://localhost:3001/login?next=%2Fcheckout';
  process.env.NODE_ENV='development';
  assert.equal(authRedirectOrigin(),'http://localhost:3001');
  globalThis.__mewBrowserVirtualUrl='http://127.0.0.1:4000/login';
  assert.equal(authRedirectOrigin(),'http://127.0.0.1:4000');
  globalThis.__mewBrowserVirtualUrl='https://evil.example/login';
  assert.equal(authRedirectOrigin(),'https://mew.example');
  globalThis.__mewBrowserVirtualUrl='invalid';
  assert.equal(authRedirectOrigin(),'https://mew.example');
  globalThis.__mewBrowserVirtualUrl='http://localhost:3001/login';
  process.env.NODE_ENV='production';
  assert.equal(authRedirectOrigin(),'https://mew.example');
  process.env.NODE_ENV='development';delete globalThis.__MEW_PORT_PREVIEW_BASE_PATH__;
  assert.equal(authRedirectOrigin(),'https://mew.example');
});

test('recovery intent survives SDK hash cleanup and clears only after completion',async t=>{
  const {capturePasswordRecovery,passwordRecoveryPending,setPasswordRecoveryPending}=await import('../src/lib/password-recovery.ts');
  const saved=globalThis.window;
  t.after(()=>{setPasswordRecoveryPending(false);if(saved===undefined)delete globalThis.window;else globalThis.window=saved;});
  globalThis.window={location:{hash:'#access_token=test&type=recovery'}};
  capturePasswordRecovery();
  assert.equal(passwordRecoveryPending(),true);
  globalThis.window.location.hash='';
  capturePasswordRecovery();
  assert.equal(passwordRecoveryPending(),true);
  setPasswordRecoveryPending(false);
  assert.equal(passwordRecoveryPending(),false);
});

test('auth navigation retains the preview capability prefix and uses the router in normal browsers',async t=>{
  const {navigateAuth}=await import('../src/lib/auth-navigation.ts');
  const saved={mode:process.env.NODE_ENV,window:globalThis.window,base:globalThis.__MEW_PORT_PREVIEW_BASE_PATH__,virtual:globalThis.__mewBrowserVirtualUrl};
  t.after(()=>{
    if(saved.mode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=saved.mode;
    for(const [key,val] of [['window',saved.window],['__MEW_PORT_PREVIEW_BASE_PATH__',saved.base],['__mewBrowserVirtualUrl',saved.virtual]])if(val===undefined)delete globalThis[key];else globalThis[key]=val;
  });
  const calls=[];
  const router={push:path=>calls.push(['router push',path]),replace:path=>calls.push(['router replace',path])};
  globalThis.window={location:{assign:path=>calls.push(['assign',path]),replace:path=>calls.push(['replace',path])}};
  process.env.NODE_ENV='development';
  globalThis.__MEW_PORT_PREVIEW_BASE_PATH__='/__mew_port_preview/origin/capability';
  globalThis.__mewBrowserVirtualUrl='http://localhost:3001/login';
  navigateAuth(router,'/login/password?next=%2Fcheckout');
  navigateAuth(router,'/checkout',true);
  assert.deepEqual(calls.splice(0),[['assign','/__mew_port_preview/origin/capability/login/password?next=%2Fcheckout'],['replace','/__mew_port_preview/origin/capability/checkout']]);
  process.env.NODE_ENV='production';
  navigateAuth(router,'/orders',true);
  assert.deepEqual(calls.splice(0),[['router replace','/orders']]);
  process.env.NODE_ENV='development';delete globalThis.__MEW_PORT_PREVIEW_BASE_PATH__;
  navigateAuth(router,'/login/password');
  assert.deepEqual(calls,[['router push','/login/password']]);
});
