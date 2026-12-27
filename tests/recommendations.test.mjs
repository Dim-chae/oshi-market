import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommendListings} from '../src/lib/recommendations.ts';
const item=(id,genre,date='2026-11-02T00:00:00Z',extra={})=>({name:`상품 ${id}`,listing:{id,franchiseName:genre,setFranchises:[],sellerId:id,status:'active',quantity:1,createdAt:date,photos:[],...extra}});
test('interest genre outranks a newer unrelated listing',()=>{
 const a=item('a','관심','2026-10-01T00:00:00Z'),b=item('b','다른');assert.equal(recommendListings([b,a],['관심'])[0].listing.id,'a');
});
test('wishlist product and keyword matches outrank genre affinity',()=>{
 const rows=[item('a','관심'),item('b','다른',undefined,{productId:'p'}),{...item('c','세트',undefined,{setFranchises:['위시장르']}),name:'찾는 상품'}];
 const result=recommendListings(rows,['관심'],[{product_id:'p',franchise:'다른',keyword:''},{product_id:null,franchise:'위시장르',keyword:'찾는 상품'}]);assert.deepEqual(new Set(result.slice(0,2).map(x=>x.listing.id)),new Set(['b','c']));
});
test('anonymous recommendations use recency and deterministic ties without mutating input',()=>{
 const rows=[item('b','B'),item('a','A'),item('old','C','2026-10-01T00:00:00Z')];assert.equal(recommendListings(rows,[])[0].listing.id,'a');assert.equal(rows[0].listing.id,'b');
});
test('sold, empty stock and own listings are excluded',()=>{
 assert.deepEqual(recommendListings([item('a','A',undefined,{status:'sold'}),item('b','B',undefined,{quantity:0}),item('c','C',undefined,{sellerId:'self'})],[],[],'self'),[]);
});
test('set genre affinity and seller diversity influence ordering',()=>{
 const rows=[item('a','세트',undefined,{setFranchises:['관심'],sellerId:'same'}),item('b','관심',undefined,{sellerId:'same'}),item('c','관심',undefined,{sellerId:'different'})];
 assert.deepEqual(recommendListings(rows,['관심'],[],undefined,2).map(x=>x.listing.id),['a','c']);
});
test('recommendation limit is enforced with sparse and empty pools',()=>{
 assert.equal(recommendListings([],[]).length,0);assert.equal(recommendListings([item('a','A'),item('b','B')],[],[],undefined,1).length,1);
});
test('photo listings rank ahead of equally relevant ones but below interest genres',()=>{
 const plain=item('plain','다른'),photo=item('photo','다른','2026-10-25T00:00:00Z',{photos:['a.jpg']}),interest=item('interest','관심','2026-10-01T00:00:00Z');
 assert.deepEqual(recommendListings([plain,photo,interest],['관심']).map(x=>x.listing.id),['interest','photo','plain']);
});
