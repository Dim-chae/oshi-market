import { createServer } from 'node:http';

const products = [
  { id: 'test-p1', franchise_id: 'chiikawa', name: '테스트 인형', type: 'plush', status: 'approved', aliases: [], series: '테스트 시리즈', catalog_code: 'TEST-001', variant: 'S', original_name: 'テスト', photo: 'http://127.0.0.1:45433/storage/v1/object/public/catalog-ready.jpg' },
  { id: 'test-p2', franchise_id: 'chiikawa', character: '치이카와', name: '테스트 인형 2', type: 'plush', status: 'approved', aliases: [] },
  { id: 'test-p3', franchise_id: 'chiikawa', name: '테스트 피규어', type: 'figure', status: 'approved', aliases: [] },
];
const catalogProducts = [
 ...products.map(p => ({...p, franchise_id:'catalog-check'})),
 {id:'home-product',franchise_id:'vocaloid',name:'위시 상품 매물',type:'plush',status:'approved',aliases:[]},
 ...Array.from({length:5},(_,index)=>({id:`grid-${index}`,franchise_id:'test-grid',name:`화면 검사 상품 ${index+1}`,type:index===4?'figure':'mascot',character:index===3?'하치와레':'우사기',status:'approved',photo:`http://127.0.0.1:45433/storage/v1/object/public/grid-${index}.jpg`})),
];
const catalogRows = [
 ['home-new','보컬로이드','다른 장르 새 매물',null,20000,'2026-11-02T03:00:00Z'],
 ['home-interest','치이카와','관심 장르 매물',null,5000,'2026-11-01T03:00:00Z'],
 ['home-wish','보컬로이드','위시 상품 매물','home-product',10000,'2026-10-30T03:00:00Z'],
 ['older-match','테스트','오래된 단독 매물',null,1000,'2025-01-01T00:00:00Z'],
 ['ready-1','카탈로그검증',null,'test-p1',12000],['ready-2','카탈로그검증',null,'test-p1',9000],['ready-3','카탈로그검증',null,'test-p1',11000],
 ['unprepared','카탈로그검증',null,'test-p2',8000],
 ['free-1','카탈로그검증','같은 이름 자유 매물',null,7000],['free-2','카탈로그검증','같은 이름 자유 매물',null,6000],
].map(([id,franchise_name,title,product_id,price,created_at='2026-10-20T00:00:00Z'])=>({id,franchise_name,title,product_id,price,created_at,seller_id:id,character:null,goods_type:'plush',status:'active',quantity:1,photos:[],set_franchises:[],set_characters:[],body_grade:'A',box_grade:'none',sealed:true,ship_methods:['normal'],ship_fees:{},is_set:false,sellers:{id,nickname:`판매자 ${id}`,ship_fees:{normal:3800},store_chains:[]}}));
catalogRows.push(...Array.from({length:5},(_,index)=>({ ...catalogRows[0],id:`grid-listing-${index}`,title:null,product_id:`grid-${index}`,franchise_name:'카탈로그격자',character:index===3?'하치와레':'우사기',goods_type:index===4?'figure':'mascot',price:(5-index)*10000,created_at:'2026-10-15T00:00:00Z'})));
catalogRows.push(...['캐릭터 A','캐릭터 B'].map((character,index)=>({...catalogRows[0],id:`identity-${index}`,title:'분류 비교 품목',franchise_name:'카탈로그검증',character,price:3000+index,created_at:'2020-01-01T00:00:00Z'})));
catalogRows.push({...catalogRows[0],id:'character-set',is_set:true,title:'세트 비교 품목',franchise_name:'카탈로그격자',set_franchises:['카탈로그격자'],set_characters:['우사기','하치와레'],created_at:'2020-01-01T00:00:00Z'});
// 홈 배너·바로가기용 실제 굿즈 사진 (public/samples)
for(const [id,photo,goods_type] of [['home-new','/samples/miku-birthday.jpg','figure'],['home-interest','/samples/usagi-scissors.jpg','mascot'],['home-wish','/samples/rakko.jpg','plush']])Object.assign(catalogRows.find(row=>row.id===id),{photos:[photo],goods_type});
let failNextCatalog = false;
let failNextMarketplace = false;
let failNextTrade = false;
const searchFailures = new Set();
createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  response.setHeader('Content-Type', 'application/json');
  if (request.method === 'OPTIONS') { response.end(); return; }
  const url = new URL(request.url, 'http://127.0.0.1:45433');
  if (url.pathname === '/fixture/fail-next-trade') { failNextTrade = true; response.end('{}'); return; }
  if (url.pathname === '/fixture/fail-next-catalog') { failNextCatalog = true; response.end('{}'); return; }
  if (url.pathname === '/fixture/fail-next-marketplace') { failNextMarketplace = true; response.end('{}'); return; }
  const table = url.pathname.split('/').pop();
  const marketplace = table === 'listings' && url.searchParams.get('select')?.includes('products(name,aliases,');
  if (marketplace && failNextMarketplace) { failNextMarketplace=false; response.statusCode=400; response.end(JSON.stringify({message:'fixture marketplace failure'})); return; }
  if (table === 'listings' && url.searchParams.get('select') === '*' && failNextCatalog) {
    failNextCatalog = false; response.statusCode = 400; response.end(JSON.stringify({message:'fixture catalog failure'})); return;
  }
  let data = [];
  if (url.pathname === '/auth/v1/settings') data = {external:{google:true,kakao:true,email:true},disable_signup:false};
  if (table === 'listings' && url.searchParams.get('id')?.startsWith('eq.photo-')) {
    const id = url.searchParams.get('id').slice(3);
    const count = id === 'photo-multiple' ? 3 : id === 'photo-single' ? 1 : 0;
    const colors = ['#dbe6ed', '#e9ded7', '#dce5d6'];
    data = {
      id, title: '사진 테스트 매물', product_id: null, seller_id: id === 'photo-trust' ? 'test-trust' : 'test-seller',
      franchise_name: '치이카와', goods_type: 'plush', price: 12000,
      body_grade: 'A', box_grade: 'A', sealed: false, quantity: 1, status: 'active',
      ship_methods: ['normal'], ship_fees: {}, is_set: false,
      set_franchises: [], set_characters: [], created_at: '2026-11-02T00:00:00Z',
      photos: colors.slice(0, count).map((color, index) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${color}"/><text x="300" y="320" text-anchor="middle" font-size="64">${index + 1}</text></svg>`)),
      products: null,
      sellers: { id: id === 'photo-trust' ? 'test-trust' : 'test-seller', nickname: '테스트 판매자', store_chains: [], ship_fees: { normal: 3800, half: 2000 } },
    };
  }
  if (table === 'listings' && url.searchParams.get('id') === 'eq.delivery-layout') data = {
    ...catalogRows[0], id:'delivery-layout', title:'배송 배치 검사', product_id:null,
    ship_methods:['half','normal'], ship_fees:{normal:3800,half:2000}, photos:[], products:null,
    sellers:{id:'test-seller',nickname:'배송 검사 판매자',store_chains:['gs','cu'],ship_fees:{normal:4000,half:2200},free_shipping_over:50000,bundle_min_count:2,bundle_rate:0.05},
  };
  if (table === 'listings' && ['eq.delivery-normal','eq.delivery-half'].includes(url.searchParams.get('id'))) {
    const half=url.searchParams.get('id')==='eq.delivery-half';
    data={...catalogRows[0],id:half?'delivery-half':'delivery-normal',title:'단일 배송 검사',product_id:null,products:null,
      ship_methods:[half?'half':'normal'],ship_fees:{normal:0,half:2000},photos:[],
      sellers:{id:'test-seller',nickname:'배송 검사 판매자',store_chains:['gs','cu','seven'],ship_fees:{normal:4000,half:2200}},
    };
  }
  if (table === 'listings' && url.searchParams.get('id') === 'eq.contribution-listing') data={...catalogRows[0],id:'contribution-listing',title:'하치와레 캔뱃지',product_id:null,products:null,photos:['http://127.0.0.1:45433/storage/v1/object/public/contribution.jpg'],sellers:{id:'test-seller',nickname:'테스트 판매자',ship_fees:{normal:3800},store_chains:[]}};
  if (table === 'my_photo_contribution') data={allowed:null,first_listing_id:null,policy_version:1};
  if (table === 'offer_photo_contribution') data=false;
  if (table === 'products') data = products;
  if (table === 'products' && url.searchParams.get('id')?.startsWith('eq.')) data = products.find(p => `eq.${p.id}` === url.searchParams.get('id')) ?? null;
  if (table === 'products' && /^eq\.grid-[0-4]$/.test(url.searchParams.get('id') ?? '')) {
    const index = Number(url.searchParams.get('id').slice(-1));
    data = {id:`grid-${index}`,franchise_id:'test-grid',name:`화면 검사 상품 ${index+1}`,type:index===4?'figure':'mascot',character:index===3?'하치와레':'우사기',status:'approved',photo:`http://127.0.0.1:45433/storage/v1/object/public/grid-${index}.jpg`};
  }
  if (table === 'franchises') data = [{ id: 'chiikawa', name: '치이카와', aliases: [] }];
  if (table === 'listings' && url.searchParams.get('select') === '*,products(name)' && !url.searchParams.has('seller_id')) data = [
    ['home-new','보컬로이드','2026-11-02T03:00:00Z',null,'다른 장르 새 매물',20000],
    ['home-interest','치이카와','2026-11-01T03:00:00Z',null,'관심 장르 매물',5000],
    ['home-wish','보컬로이드','2026-10-30T03:00:00Z','home-product','위시 상품 매물',10000],
  ].map(([id,franchise_name,created_at,product_id,title,price])=>({id,franchise_name,created_at,product_id,title,seller_id:id,goods_type:'plush',status:'active',quantity:1,photos:[],set_franchises:[],set_characters:[],products:product_id?{name:title}:null,price,body_grade:'A',box_grade:'none',sealed:true,ship_methods:['normal'],ship_fees:{},is_set:false}));
  if (table === 'sellers') data = { id: 'test-seller', nickname: '테스트 판매자', store_chains: [], ship_fees: { normal: 3800, half: 2000 }, seller_verifications: url.searchParams.get('id') === 'eq.test-verified' ? { seller_id: 'test-seller' } : null };
  if (table === 'sellers' && ['eq.test-report','eq.test-trust'].includes(url.searchParams.get('id'))) data = {...data,id:url.searchParams.get('id').slice(3),user_id:'00000000-0000-0000-0000-000000000002'};
  if (table === 'sellers' && url.searchParams.get('id') === 'eq.test-profile') data = {
    ...data, id: 'test-profile', user_id: '00000000-0000-0000-0000-000000000001',
    bio: '소개 첫 줄\n둘째 줄', profile_genres: ['치이카와', '직접 입력 장르'],
  };
  if (table === 'sellers' && ['eq.test-shipping','eq.test-shipping-bundle'].includes(url.searchParams.get('id'))) data = {
    ...data, store_chains: ['gs','cu','seven'], free_shipping_over: url.searchParams.get('id') === 'eq.test-shipping' ? 60000 : null,
    bundle_min_count: 3, bundle_rate: 0.1,
  };
  if (table === 'listings' && url.searchParams.get('franchise_name') === 'eq.카탈로그검증') {
    data = url.searchParams.get('is_set') === 'eq.false' ? [
      ['ready-1', products[0], null, 12000], ['ready-2', products[0], null, 9000],
      ['unprepared', products[1], null, 8000],
      ['free-1', null, '같은 이름 자유 매물', 7000], ['free-2', null, '같은 이름 자유 매물', 6000],
    ].map(([id, product, title, price]) => ({
      id, product_id: product?.id ?? null, title, products: product,
      sellers: { id: 'test-seller', nickname: '테스트 판매자', ship_fees: { normal: 3800 }, store_chains: [] },
      franchise_name: '카탈로그검증', character: null, goods_type: 'plush', seller_id: 'test-seller',
      price, body_grade: 'A', box_grade: 'none', sealed: false, quantity: 1, status: 'active',
      photos: [`http://127.0.0.1:45433/storage/v1/object/public/listing-${id}.jpg`],
      ship_methods: ['normal'], ship_fees: {}, is_set: false, set_franchises: [], set_characters: [], created_at: '2026-11-02T00:00:00Z',
    })) : [];
  }
  if (table === 'listings' && url.searchParams.get('franchise_name') === 'eq.카탈로그격자') {
    if (url.searchParams.get('select') === 'character') data = [{ character: '우사기' }, { character: '하치와레' }];
    else data = Array.from({ length: 5 }, (_, index) => {
      const type = index === 4 ? 'figure' : 'mascot';
      const character = index === 3 ? '하치와레' : '우사기';
      const product = { id: `grid-${index}`, franchise_id: 'test-grid', name: `화면 검사 상품 ${index + 1}`, type, character, status: 'approved', photo: `http://127.0.0.1:45433/storage/v1/object/public/grid-${index}.jpg` };
      return { id: `grid-listing-${index}`, product_id: product.id, products: product, sellers: { id: 'test-seller', nickname: '테스트 판매자', ship_fees: {normal:3800}, store_chains:[] }, seller_id: 'test-seller', franchise_name:'카탈로그격자', character, goods_type:type, price:(5-index)*10000, status:'active', quantity:1, is_set:false, set_franchises:[], set_characters:[], photos:[], ship_methods:['normal'], ship_fees:{}, body_grade:'A', box_grade:'none', sealed:true, created_at:'2026-11-02T00:00:00Z' };
    }).filter(row => !url.searchParams.has('character') || url.searchParams.get('character') === `eq.${row.character}`);
  }
  if(table==='listings' && url.searchParams.get('product_id')==='eq.test-p1')data=[
    {id:'offer-a',price:9000,body_grade:'A',sealed:true,ship_methods:['normal'],ship_fees:{normal:4000}},
    {id:'offer-b',price:10000,body_grade:'B',sealed:false,ship_methods:['normal','half'],ship_fees:{normal:4000,half:500}},
    {id:'offer-c',price:11000,body_grade:'C',sealed:false,ship_methods:['normal'],ship_fees:{normal:0}},
  ].map((row,index)=>({product_id:'test-p1',seller_id:`offer-seller-${index}`,status:'active',quantity:1,goods_type:'plush',franchise_name:'치이카와',box_grade:'A',is_set:false,set_franchises:[],set_characters:[],memo:index===1?'작은 흠집, 실물사진 확인':null,photos:[`http://127.0.0.1:45433/storage/v1/object/public/offer-${index}.jpg`],created_at:`2026-11-0${index+1}T00:00:00Z`,sellers:{id:`offer-seller-${index}`,nickname:`판매자 ${index+1}`,ship_fees:{normal:4000,half:2000},store_chains:['gs']},...row}));
  if (['seller_trade_suspended','order_trade_suspended'].includes(table)) data = false;
  if (['seller_reviews','seller_completed_count'].includes(table)) {
    let raw=''; for await (const chunk of request) raw+=chunk;
    if (JSON.parse(raw||'{}').p_seller_id === 'test-trust') data = table === 'seller_completed_count' ? 7 : [{rating:5,body:'좋은 거래',nickname:'구매자'},{rating:4,body:null,nickname:'다른 구매자'}];
  }
  if (table === 'my_phone_verified') data = true;
  if (table === 'my_trade_eligibility') data = { identity_verified: true, bank_verified: true };
  if (table === 'is_admin') data = true;
  if (table === 'search_listing_feed') {
    let body='';for await(const chunk of request)body+=chunk;
    const {p_query='',p_order='newest'}=JSON.parse(body||'{}');
    if(p_query.startsWith('오류복구-') && !searchFailures.has(p_query)){
      searchFailures.add(p_query);response.statusCode=500;response.end(JSON.stringify({message:'fixture query failure'}));return;
    }
    const older=p_query==='오래된 단독 매물';
    data=(older?[['older-match',1000,'2025-01-01T00:00:00Z','오래된 단독 매물']]:[
      ['home-new',20000,'2026-11-02T03:00:00Z','다른 장르 새 매물'],
      ['home-interest',5000,'2026-11-01T03:00:00Z','관심 장르 매물'],
      ['home-wish',10000,'2026-10-30T03:00:00Z','위시 상품 매물'],
    ]).map(([id,price,created_at,title])=>({id,price,created_at,title,seller_id:id,franchise_name:'테스트',goods_type:'plush',status:'active',quantity:1,photos:[],set_franchises:[],set_characters:[],products:null,body_grade:'A',box_grade:'none',sealed:true,ship_methods:['normal'],ship_fees:{},is_set:false}));
    if(!older && !p_query.startsWith('오류복구-'))data=data.filter(l=>p_query.split(/\s+/).every(word=>l.title.includes(word)));
    data.sort((a,b)=>(p_order==='price-asc'?a.price-b.price:p_order==='price-desc'?b.price-a.price:0)||b.created_at.localeCompare(a.created_at)||a.id.localeCompare(b.id));
  }
  if (table === 'search_catalog') {
    let body='';for await(const chunk of request)body+=chunk;
    const {p_query=''}=JSON.parse(body||'{}');
    data=p_query==='TEST-001'?[{...products[0],listing_count:3,min_price:9000}]:[];
  }
  if (table === 'product_recent_trades' && failNextTrade) { failNextTrade = false; response.statusCode = 500; response.end(JSON.stringify({code:'TEST',message:'history unavailable'})); return; }
  if (table === 'product_recent_trades') {
    let body = ''; for await (const chunk of request) body += chunk;
    const { p_ids = [] } = JSON.parse(body || '{}');
    data = [{product_id:'test-p3',price:10000,completed_at:'2026-10-27T23:30:00Z'},
      {product_id:'test-p1',price:7000,completed_at:'2026-10-27T23:30:00Z'}].filter(t=>p_ids.includes(t.product_id));
  }
  if (table === 'product_wish_counts') {
    let body = ''; for await (const chunk of request) body += chunk;
    const { p_ids = [] } = JSON.parse(body || '{}');
    data = p_ids.includes('test-p1') ? [{ product_id: 'test-p1', n: 7 }] : [];
  }
  if (table === 'admin_claims') data = [{
    order_id: '00000000-0000-0000-0000-000000000100', reason: 'damaged',
    detail: '테스트 파손 내용', photos: [], status: 'disputed', created_at: '2026-11-01T00:00:00Z',
    order_total: 12000, item_title: '테스트 주문 상품', refund_amount: null, return_tracking: null,
  }];
  if (table === 'resolve_claim') data = null;
  if (table === 'products' && url.searchParams.get('status') === 'eq.approved' && url.searchParams.get('order') === 'id.asc') data = catalogProducts;
  if (table === 'franchises') data = [{id:'chiikawa',name:'치이카와',aliases:[]},{id:'vocaloid',name:'보컬로이드',aliases:[]},{id:'catalog-check',name:'카탈로그검증',aliases:[]},{id:'test-grid',name:'카탈로그격자',aliases:[]}];
  if (table === 'listings' && (url.searchParams.get('select') === '*' || url.searchParams.has('title'))) {
    data = catalogRows.filter(row => !url.searchParams.has('title') || (`eq.${row.title}` === url.searchParams.get('title') && row.product_id === null && `eq.${row.franchise_name}` === url.searchParams.get('franchise_name')));
    if (url.searchParams.has('goods_type')) data = data.filter(row => `eq.${row.goods_type}` === url.searchParams.get('goods_type'));
    if (url.searchParams.has('character')) data = data.filter(row => `eq.${row.character}` === url.searchParams.get('character'));
    if (url.searchParams.has('or')) data = data.filter(row => row.character === null || row.character === '');
  }
  if (marketplace) data = catalogRows.map(row => ({...row, products: catalogProducts.find(product => product.id === row.product_id) ?? null}));
  if (Array.isArray(data) && request.method === 'GET' && url.searchParams.has('offset')) {
    const start = Number(url.searchParams.get('offset')); const limit = Number(url.searchParams.get('limit') ?? 500);
    data = data.slice(start, start + limit);
  }
  response.end(JSON.stringify(data));
}).listen(45433, '127.0.0.1');
