import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildItemCatalog, groupHref, selectCatalogItems, recommendCatalogItems } from '../src/lib/item-catalog.ts';
import { readAllPages } from '../src/lib/paged-read.ts';
const product = (id, extra={}) => ({id, franchiseId:'f',name:'공통 상품',type:'plush',...extra});
const listing = (id, extra={}) => ({id,productId:'p',franchiseName:'장르',goodsType:'plush',title:'자유 상품',sellerId:id,price:1000,status:'active',quantity:1,createdAt:'2026-11-01',isSet:false,setFranchises:[],setCharacters:[],...extra});

test('one catalog card per product without requiring a photo, with all offers and sellers aggregated', () => {
 const source=[listing('a'),listing('b',{price:700,createdAt:'2026-11-02'}),listing('c',{sellerId:'a'})];
 const snapshot=structuredClone(source);
 const [item]=buildItemCatalog([product('p')],source,{f:'장르'});
 assert.equal(item.href,'/products/p');assert.equal(item.offerCount,3);assert.equal(item.minPrice,700);assert.deepEqual(item.sellerIds,['a','b']);assert.equal(item.newestAt,'2026-11-02');assert.equal(item.photo,undefined);
 assert.deepEqual(source,snapshot);
});
test('free titles group only under matching genre, character and type; no catalog auto merge', () => {
 const rows=[listing('a',{productId:undefined}),listing('b',{productId:undefined,price:500}),listing('c',{productId:undefined,character:'캐릭터'}),listing('d',{productId:undefined,goodsType:'badge'}),listing('e',{productId:undefined,franchiseName:'다른 장르'})];
 const items=buildItemCatalog([product('p',{name:'자유 상품'})],rows,{f:'장르'});
 assert.equal(items.length,5);assert.equal(items.find(i=>i.href===groupHref(rows[0])).offerCount,2);assert.equal(items[0].offerCount,0);
 assert.equal(new URL(groupHref(listing('x',{title:'%_ & /? " 😀'})),'https://test').searchParams.get('t'),'%_ & /? " 😀');
});
test('pending product metadata never leaks; unavailable offers and sets do not enter product totals', () => {
 const items=buildItemCatalog([product('p'),product('secret',{pending:true,name:'보호 이름',aliases:['보호 별명']})],[listing('a'),listing('b',{status:'hidden'}),listing('c',{quantity:0}),listing('d',{isSet:true}),listing('e',{productId:'secret',title:'공개 제목'})],{f:'장르'});
 assert.equal(items.find(i=>i.productId==='p').offerCount,1);assert.equal(items.find(i=>i.isSet).href,'/listings/d');assert.equal(selectCatalogItems(items,{query:'보호'}).length,0);assert.equal(selectCatalogItems(items,{query:'공개 제목'}).length,0);
});
test('word order, literal wildcards, metadata aliases and global price sorting work before any presentation slice', () => {
 const products=Array.from({length:350},(_,n)=>product(`p${n}`,{name:`상품 ${n}`,catalogCode:`CODE-${n}`,aliases:['별칭']}));
 const rows=products.map((p,n)=>listing(`l${n}`,{productId:p.id,price:n+1,createdAt:`2026-11-${String(n%28+1).padStart(2,'0')}`}));
 const items=buildItemCatalog(products,rows,{f:'장르'});
 assert.equal(selectCatalogItems(items,{query:'CODE-349'}).length,1);assert.equal(selectCatalogItems(items,{query:'별칭 장르'}).length,350);
 assert.equal(selectCatalogItems(items,{order:'price-asc'})[0].minPrice,1);assert.equal(selectCatalogItems(items,{order:'price-desc'})[0].minPrice,350);
 assert.equal(selectCatalogItems(items,{query:'%_'}).length,0);assert.equal(selectCatalogItems(items,{query:'x'.repeat(201)}).length,0);
});
test('unlisted catalog items remain searchable, missing prices sort last, recommendations stay unique', () => {
 const items=buildItemCatalog([product('p'),product('empty')],[listing('a'),listing('b')],{f:'장르'});
 assert.equal(selectCatalogItems(items,{order:'price-desc'}).at(-1).productId,'empty');
 assert.equal(recommendCatalogItems(items,['장르'],[]).length,1);
 assert.equal(recommendCatalogItems(items,[],[], 'a').length,1);
});
test('page reads cross server caps without truncation and reject partial failures', async () => {
 const source=Array.from({length:1201},(_,n)=>n), calls=[];
 const rows=await readAllPages(async(from,to)=>{calls.push([from,to]);return {data:source.slice(from,to+1),error:null};});
 assert.deepEqual(rows,source);assert.deepEqual(calls,[[0,499],[500,999],[1000,1499]]);
 await assert.rejects(readAllPages(async(from)=>from?{data:null,error:{message:'failed'}}:{data:[1,2],error:null},2),/failed/);
});


test('multi-genre and multi-character sets remain findable without entering canonical product totals', () => {
 const items=buildItemCatalog([], [listing('set',{productId:undefined,isSet:true,setFranchises:['장르 A','장르 B'],setCharacters:['캐릭터 A','캐릭터 B']})],{});
 assert.equal(selectCatalogItems(items,{franchise:'장르 B',character:'캐릭터 B'}).length,1);
 assert.equal(selectCatalogItems(items,{query:'장르 B 캐릭터 B'}).length,1);
 assert.equal(selectCatalogItems(items,{character:'다른 캐릭터'}).length,0);
});

test('historical trades belong only to their approved catalog product and never change offers or price sorting', () => {
 const trade={productId:'p',price:8000,completedAt:'2026-10-28T00:00:00Z'};
 const items=buildItemCatalog([product('p'),product('q'),product('pending',{pending:true})],[listing('a',{productId:'q',price:9000}),listing('free',{productId:undefined})],{f:'장르'},[trade]);
 const historical=items.find(i=>i.productId==='p');
 assert.deepEqual(historical.recentTrade,trade);assert.equal(historical.minPrice,null);assert.equal(historical.offerCount,0);
 assert.equal(items.find(i=>i.productId==='q').recentTrade,undefined);
 assert.equal(items.find(i=>!i.productId).recentTrade,undefined);
 assert.equal(selectCatalogItems(items,{order:'price-asc'}).at(-1).productId,'p');
 assert.equal(recommendCatalogItems(items,[],[]).some(i=>i.productId==='p'),false);
});
