import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const backend = resolve(process.argv[2] || '.', 'wasalha/_backend');
let outbound=0;
globalThis.fetch=async()=>{outbound++;throw Error('Offline test');};
const { default: worker }=await import(pathToFileURL(resolve(backend,'api-worker.js')));
const sqlite=new DatabaseSync(':memory:');
const fresh=await readFile(resolve(backend,'schema.sql'),'utf8');
const DB={prepare(sql){const st=sqlite.prepare(sql);return{bind(...v){return{
  first:async()=>st.get(...v)??null,all:async()=>({results:st.all(...v)}),run:async()=>({meta:st.run(...v)})
};}};},async batch(rows){sqlite.exec('BEGIN');try{const r=[];for(const s of rows)r.push(await s.run());sqlite.exec('COMMIT');return r;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
sqlite.exec(fresh);
const opts={DB};
const order='/api/order', offer='/api/homepage-offers/order';
const item=(sku,price,qty=1)=>({sku,name:'Fixture',price,qty});
const data=(i,extras={})=>({name:'Synthetic Shopper',phone:'0500001111',address:'Synthetic address for isolated test',city:'الرياض',items:i,...extras});
async function ask(path, payload) {
 const r=await worker.fetch(new Request('http://localhost'+path,{method:payload?'POST':'GET',headers:{'content-type':'application/json'},body:payload?JSON.stringify(payload):undefined}),opts);
 return [r.status,await r.json()];
}
const pay=async(path,payload,total,shipping)=>{
 const [status,b]=await ask(path,payload);assert.equal(status,201,JSON.stringify(b));assert.equal(b.total,total);assert.equal(b.shipping,shipping);
 return b.code;
};
assert.equal((await ask(order,data([item('KSA4156',59)])))[0],409);
assert.equal((await ask(order,data([item('KSA4175',55)])))[0],409);
await pay(order,data([item('KSA4156',119)],{shipping:0,offer_sku:'KSA4156'}),138,19);
await pay(order,data([item('KSA-301',139)]),158,19);
await pay(order,data([item('KSA4175',89)]),108,19);
await pay(order,data([item('KSA-205',109)]),128,19);
await pay(order,data([item('KSA4210',189)]),189,0);
await pay(order,data([item('S-0199',85)]),104,19);
await pay(order,data([item('KSA4156',119),item('KSA4175',89)]),208,0);
await pay(order,data([item('KSA4156',119)],{coupon:'SHIP19'}),119,0);
console.log('PASS existing prices, threshold, site-wide voucher and stale-quote protection');
const truth=(await ask('/api/homepage-offers'))[1].offers;
assert.deepEqual(truth,[{sku:'KSA4156',total:119,shipping:0},{sku:'KSA-301',total:149,shipping:0},{sku:'KSA4149',total:129,shipping:0},{sku:'KSA4151',total:99,shipping:0},{sku:'KSA-205',total:109,shipping:0},{sku:'KSA4135',total:74,shipping:0},{sku:'KSA4210',total:139,shipping:0}]);
for(const [sku,price] of [['KSA4156',119],['KSA-301',149],['KSA4149',129],['KSA4151',99],['KSA-205',109],['KSA4135',74],['KSA4210',139]]) {
 const x={offer_sku:sku};
 const code=await pay(offer,data([item(sku,price)],{...x,shipping:19,source:'other'}),price,0);
 assert.equal(sqlite.prepare('SELECT source FROM orders WHERE id=?').get(code).source,'homepage-offer');
 assert.equal(sqlite.prepare('SELECT vendor FROM order_items WHERE order_id=?').get(code).vendor,'ksadrop');
 for(const payload of [data([item(sku,price,2)],x),data([item(sku,price),item('KSA4175',89)],x),data([item('KSA4175',89)],x),data([item(sku,price)],{...x,coupon:'SHIP19'})]) assert.equal((await ask(offer,payload))[0],400);
 assert.equal((await ask(offer,data([item(sku,price-1)],x)))[0],409);
}
sqlite.prepare("UPDATE catalog SET active=0 WHERE sku='KSA4156'").run();
assert.equal((await ask(offer,data([item('KSA4156',119)],{offer_sku:'KSA4156'})))[0],409);
assert.equal((await ask('/api/homepage-offers'))[1].offers.length,6);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,15);
assert.equal(outbound,0);
console.log('PASS exact promo SKU, prices, quantities, attribution, availability, no coupon stacking, no live service calls');
