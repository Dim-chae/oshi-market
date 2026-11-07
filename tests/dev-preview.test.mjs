import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { browserSupabaseUrl, canonicalPhotoUrl, displayPhotoUrl, isDevPreview } from '../src/lib/dev-supabase.ts';
import nextConfig from '../next.config.ts';
import { devPreviewBootstrap } from '../src/lib/dev-preview-bootstrap.ts';

const project='https://project.supabase.co';
function environment(t,mode='development') {
 const saved={mode:process.env.NODE_ENV,url:process.env.NEXT_PUBLIC_SUPABASE_URL,window:globalThis.window,base:globalThis.__MEW_PORT_PREVIEW_BASE_PATH__};
 process.env.NODE_ENV=mode;process.env.NEXT_PUBLIC_SUPABASE_URL=project;
 globalThis.window={location:{origin:'http://localhost:3001'}};
 globalThis.__MEW_PORT_PREVIEW_BASE_PATH__='/__mew_port_preview/origin/session';
 t.after(()=>{
  for(const [key,value] of [['NODE_ENV',saved.mode],['NEXT_PUBLIC_SUPABASE_URL',saved.url]])if(value===undefined)delete process.env[key];else process.env[key]=value;
  if(saved.window===undefined)delete globalThis.window;else globalThis.window=saved.window;
  if(saved.base===undefined)delete globalThis.__MEW_PORT_PREVIEW_BASE_PATH__;else globalThis.__MEW_PORT_PREVIEW_BASE_PATH__=saved.base;
 });
}

test('the gateway rewrites only the configured project APIs and is absent in production',async t=>{
 environment(t);
 const rules=await nextConfig.rewrites();
 assert.equal(rules.length,3);
 for(const rule of rules){assert.ok(rule.source.startsWith('/__dev/supabase/'));assert.ok(rule.destination.startsWith(project+'/'));}
 process.env.NODE_ENV='production';
 assert.deepEqual(await nextConfig.rewrites(),[]);
});

test('only development preview browsers route Supabase through the current dev origin',t=>{
 environment(t);
 assert.equal(isDevPreview(),true);
 assert.equal(browserSupabaseUrl(project),'http://localhost:3001/__dev/supabase');
 delete globalThis.__MEW_PORT_PREVIEW_BASE_PATH__;
 assert.equal(browserSupabaseUrl(project),project);
 globalThis.__MEW_PORT_PREVIEW_BASE_PATH__='/preview';
 delete globalThis.window;
 assert.equal(browserSupabaseUrl(project),project);
});

test('public photo display uses the dev gateway and uploaded URLs stay canonical',t=>{
 environment(t);
 const path='/storage/v1/object/public/listing-photos/user/photo.jpg';
 assert.equal(displayPhotoUrl(project+path),'/__dev/supabase'+path);
 assert.equal(canonicalPhotoUrl('http://localhost:3001/__dev/supabase'+path),project+path);
 for(const src of [undefined,'blob:temporary','data:image/png;base64,abc','/samples/test.jpg','https://unrelated.test/photo.jpg',project+'.evil.test'+path,project+'/storage/v1/object/sign/private.jpg'])assert.equal(displayPhotoUrl(src),src);
 assert.equal(canonicalPhotoUrl(project+path),project+path);
});

test('production keeps the configured Auth endpoint and public image URLs',t=>{
 environment(t,'production');
 assert.equal(browserSupabaseUrl(project),project);
 const photo=project+'/storage/v1/object/public/listing-photos/image.jpg';
 assert.equal(displayPhotoUrl(photo),photo);
});

function runtime() {
 const base='/__mew_port_preview/origin/session';
 class Socket {constructor(url,protocols){this.url=url;this.protocols=protocols;}}
 const context=vm.createContext({__MEW_PORT_PREVIEW_BASE_PATH__:base,WebSocket:Socket,URL,location:{href:'http://localhost:3001/'}});
 vm.runInContext(devPreviewBootstrap,context);
 return {context,base,script:src=>({getAttribute:name=>name==='src'?src:null})};
}

test('preview chunks resolve the same identifiers before and after Turbopack initializes',()=>{
 const {context:c,base,script}=runtime();
 const chunk=base+'/_next/static/chunks/module_%40scope.js?cache=1';
 vm.runInContext('globalThis.TURBOPACK=[];globalThis.TURBOPACK_CHUNK_LISTS=[]',c);
 c.TURBOPACK.push([script(chunk),{module:'test'}]);
 assert.equal(c.TURBOPACK[0][0],'static/chunks/module_@scope.js');
 const registered=[];
 c.TURBOPACK={push:entry=>registered.push(entry[0])};
 c.TURBOPACK.push([script(chunk),{module:'lazy'}]);
 assert.deepEqual(registered,['static/chunks/module_@scope.js']);
 c.TURBOPACK_CHUNK_LISTS.push({script:script(chunk),chunks:[]});
 assert.equal(c.TURBOPACK_CHUNK_LISTS[0].script,'static/chunks/module_@scope.js');
 const other=script('/unrelated.js');c.TURBOPACK.push([other,{}]);
 assert.equal(registered[1],other);
});

test('preview HMR drops the injected HTTP prefix before the preview websocket wrapper',()=>{
 const {context:c,base}=runtime();
 const socket=vm.runInContext(`new WebSocket('ws://localhost:3001${base}/_next/hmr?id=test',['hmr'])`,c);
 assert.equal(socket.url,'ws://localhost:3001/_next/hmr?id=test');
 assert.equal(socket.protocols[0],'hmr');
 const direct=vm.runInContext("new WebSocket('ws://localhost:3001/_next/hmr?id=test')",c);
 assert.equal(direct.url,'ws://localhost:3001/_next/hmr?id=test');
});

test('ordinary browsers keep their native websocket and bundler globals',()=>{
 const Socket=function(){};const c=vm.createContext({WebSocket:Socket});
 vm.runInContext(devPreviewBootstrap,c);
 assert.equal(c.WebSocket,Socket);
 assert.equal(Object.hasOwn(c,'TURBOPACK'),false);
});
