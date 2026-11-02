import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBrowseFilters,browseResults} from '../src/lib/browse-results.ts';
const product=(id,type,minPrice,listingCount)=>({product:{id,type},minPrice,listingCount});
const listing=(id,goodsType,price)=>({id,goodsType,price,createdAt:`2026-11-0${price}T00:00:00Z`});
const catalog={products:[product('b','mascot',200,1),product('a','plush',100,3),product('c','mascot',null,0)],listings:[listing('free','plush',1),listing('unprepared','mascot',2)]};

test('browse parses known types/orders and rejects unsupported or repeated parameters',()=>{
 assert.deepEqual(parseBrowseFilters({type:'mascot',sort:'price-desc'}),{type:'mascot',sort:'price-desc'});
 for(const params of [{type:'fake',sort:'random'},{type:['plush','mascot'],sort:['price-asc','price-desc']},{}])assert.deepEqual(parseBrowseFilters(params),{type:undefined,sort:'offers'});
});
test('goods filters retain unprepared/free listings and sets in their own sections without mutating input',()=>{
 const snapshot=structuredClone(catalog);
 const result=browseResults(catalog,[listing('set','mascot',3)],'mascot','offers');
 assert.deepEqual(result.products.map(s=>s.product.id),['b','c']);
 assert.deepEqual(result.listings.map(l=>l.id),['unprepared']);assert.deepEqual(result.sets.map(l=>l.id),['set']);
 assert.deepEqual(catalog,snapshot);
});
test('catalog price sorting uses minimum offer prices with missing prices last in either direction',()=>{
 for(const [sort,expected] of [['price-asc',['a','b','c']],['price-desc',['b','a','c']]])assert.deepEqual(browseResults(catalog,[],undefined,sort).products.map(s=>s.product.id),expected);
 assert.deepEqual(browseResults(catalog,[],undefined,'offers').products.map(s=>s.product.id),['a','b','c']);
 assert.deepEqual(browseResults(catalog,[],undefined,'price-desc').listings.map(s=>s.id),['unprepared','free']);
 assert.deepEqual(browseResults(catalog,[],'figure','offers'),{products:[],listings:[],sets:[]});
});
