import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareOffers,offerShipping,offerShippingOptions} from '../src/lib/product-comparison.ts';
import {CATALOG_STARTERS} from '../src/lib/catalog-starters.ts';
const offer=(id,price,extra={},sellerExtra={})=>({listing:{id,price,status:'active',quantity:1,isSet:false,sealed:false,bodyGrade:'A',shipMethods:['normal','half'],shipFees:{},createdAt:`2026-11-0${id}T00:00:00Z`,...extra},seller:{id,shipFees:{normal:4000,half:2000},storeChains:['gs'],...sellerExtra}});

test('single-item delivery compares allowed methods, overrides and free-shipping thresholds',()=>{
 assert.deepEqual(offerShipping(offer('1',10000)),{method:'half',fee:2000});
 assert.deepEqual(offerShipping(offer('1',10000,{shipFees:{normal:1500}})),{method:'normal',fee:1500});
 assert.deepEqual(offerShipping(offer('1',10000,{}, {storeChains:[]})),{method:'normal',fee:4000});
 assert.equal(offerShipping(offer('1',10000,{}, {freeShippingOver:10000})).fee,0);
 assert.equal(offerShipping(offer('1',9999,{}, {freeShippingOver:10000})).fee,2000);
 assert.equal(offerShipping(offer('1',10000,{shipMethods:[]})),undefined);
});
test('delivered sorting keeps cheapest eligible totals while normal and half fees remain visible',()=>{
 const rows=[offer('1',9000,{shipMethods:['normal']}),offer('2',10000,{shipFees:{half:500}}),offer('3',11000,{}, {freeShippingOver:11000})];
 assert.deepEqual(compareOffers(rows,'all','price').map(x=>x.listing.id),['1','2','3']);
 assert.deepEqual(compareOffers(rows,'all','delivered').map(x=>x.listing.id),['2','3','1']);
 assert.deepEqual(offerShippingOptions(rows[1]),[{method:'normal',fee:4000},{method:'half',fee:500}]);
 assert.deepEqual(rows[1].listing.shipMethods,['normal','half']);
});
test('sealed and opened grades stay separate and unavailable listings never affect comparisons',()=>{
 const rows=[offer('1',1,{sealed:true}),offer('2',2,{bodyGrade:'B'}),offer('3',3,{bodyGrade:'C'}),offer('4',4),offer('5',0,{quantity:0}),offer('6',0,{status:'reserved'}),offer('7',0,{isSet:true})];
 assert.deepEqual(compareOffers(rows,'sealed','price').map(x=>x.listing.id),['1']);
 assert.deepEqual(compareOffers(rows,'A','price').map(x=>x.listing.id),['4']);
 assert.deepEqual(compareOffers(rows,'B','price').map(x=>x.listing.id),['2']);
 assert.equal(compareOffers(rows,'all','price').length,4);
 assert.deepEqual(compareOffers(rows,'all','newest').map(x=>x.listing.id),['4','3','2','1']);
});
test('unknown delivery prices sort last and verified presets have distinct source identifiers without image imports',()=>{
 assert.deepEqual(compareOffers([offer('1',1,{shipMethods:[]}),offer('2',10)],'all','delivered').map(x=>x.listing.id),['2','1']);
 assert.equal(new Set(CATALOG_STARTERS.map(x=>x.catalogCode)).size,5);
 for(const item of CATALOG_STARTERS){assert.equal(item.photo,undefined);assert.equal(item.sourceUrl,`https://chiikawamarket.jp/products/${item.catalogCode}`);assert.ok(item.originalName);}
});


test('shipping presentation orders normal first without losing half-only, free or invalid-fee handling',()=>{
 assert.deepEqual(offerShippingOptions(offer('1',10000,{shipMethods:['half','normal']})),[{method:'normal',fee:4000},{method:'half',fee:2000}]);
 assert.deepEqual(offerShippingOptions(offer('1',10000,{shipMethods:['half']})),[{method:'half',fee:2000}]);
 assert.deepEqual(offerShippingOptions(offer('1',10000,{}, {storeChains:[]})),[{method:'normal',fee:4000}]);
 assert.deepEqual(offerShippingOptions(offer('1',10000,{}, {freeShippingOver:10000})),[{method:'normal',fee:0},{method:'half',fee:0}]);
 assert.deepEqual(offerShippingOptions(offer('1',10000,{shipFees:{normal:-1,half:NaN}})),[]);
});
