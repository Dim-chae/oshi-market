import {test,expect} from '@playwright/test';
const host={host:'oshi.market','x-forwarded-proto':'http'};
test('production HTTP pages preserve paths and query values in HTTPS redirects',async({request})=>{
 for(const path of ['/','/login?next=%2Fcheckout','/search?q=%EC%9D%B8%ED%98%95&sort=price-asc']){
  const response=await request.get(path,{headers:host,maxRedirects:0});
  expect(response.status()).toBe(308);
  const target=new URL(response.headers().location);
  const original=new URL(path,'https://oshi.market');
  expect(target.origin).toBe('https://oshi.market');expect(target.pathname).toBe(original.pathname);
  expect([...target.searchParams]).toEqual([...original.searchParams]);
 }
});
test('HTTP API POST receives a method-preserving redirect before application processing',async({request})=>{
 const response=await request.post('/api/payments?transport=check',{headers:host,maxRedirects:0,data:{dummy:true}});
 expect(response.status()).toBe(308);expect(response.headers().location).toBe('https://oshi.market/api/payments?transport=check');
});
test('production HTTPS does not loop and advertises a bounded HSTS policy',async({request})=>{
 const response=await request.get('/login',{headers:{host:'oshi.market','x-forwarded-proto':'https'},maxRedirects:0});
 expect(response.status()).toBe(200);expect(response.headers().location).toBeUndefined();
 expect(response.headers()['strict-transport-security']).toBe('max-age=86400');
});
test('local development and unrelated hosts receive no production redirect or HSTS',async({request})=>{
 const cases:Record<string,string>[]=[{}, {host:'local.example','x-forwarded-proto':'http'},{host:'oshixmarket','x-forwarded-proto':'http'}];
 for(const headers of cases){
  const response=await request.get('/login',{headers,maxRedirects:0});
  expect(response.status()).toBe(200);expect(response.headers().location).toBeUndefined();expect(response.headers()['strict-transport-security']).toBeUndefined();
 }
});
