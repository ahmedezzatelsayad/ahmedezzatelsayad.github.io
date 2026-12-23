import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import worker from '../../_backend/api-worker.js';
const db=new DatabaseSync(':memory:');
const src=new URL('../../_backend/',import.meta.url);
db.exec(readFileSync(new URL('schema.sql',src),'utf8'));
const migration=new URL('migrations/20261223_recommendations_l1.sql',src);
db.exec(readFileSync(migration,'utf8')); // idempotent on live schema
const DB={prepare(sql){const st=db.prepare(sql);return{bind(...v){return{first:async()=>st.get(...v)??null,all:async()=>({results:st.all(...v)}),run:async()=>({meta:st.run(...v)})};}};},async batch(rows){db.exec('BEGIN');try{const r=[];for(const s of rows)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}};
const TOK1='fixture_customer_one_session', TOK2='fixture_customer_two_session', staff='fixture_staff_session_string', expired='fixture_expired_session_string', disabled='fixture_disabled_account_session';
for(const [id,token,kind,enabled,delta] of [['a',TOK1,'customer','active','+1 day'],['b',TOK2,'customer','active','+1 day'],['staff',staff,'staff','active','+1 day'],['expired',expired,'customer','active','-1 minute'],['disable',disabled,'customer','disabled','+1 day']]){
 db.prepare('INSERT INTO accounts(id,kind,status) VALUES(?,?,?)').run(id,kind,enabled);
 db.prepare("INSERT INTO sessions(token,account_id,kind,expires_at) VALUES(?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now',?))").run(createHash('sha256').update(token).digest('hex'),id,kind,delta);
}
let outbound=0;globalThis.fetch=async()=>{outbound++;throw Error('Offline test');};
const origin='https://ahmedezzatelsayad.github.io', route='/api/recommendations';
const ask=async(path='',method='GET',token='',body,from=origin)=>{
 const r=await worker.fetch(new Request('https://fixture.invalid'+path,{method,headers:{origin:from, ...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB});
 return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};
};
const events=()=>db.prepare('SELECT account_id,sku,action,seen_at FROM recommendation_events ORDER BY seen_at,sku').all();
const preference={enable:true,notice:'recommendations-v1'};
assert.deepEqual((await ask(route)).body,{available:false});
db.prepare("INSERT INTO settings(key,value) VALUES('recommendations_enabled','1')").run();
assert.equal((await ask(route)).cache,'private, no-store');
assert.equal((await ask(route+'/events','POST','',{sku:'KSA4156',action:'view'})).status,401);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4156',action:'view'})).status,403);
for(const t of [staff,expired,disabled])assert.equal((await ask(route+'/consent','POST',t,preference)).status,401);
assert.equal((await ask(route+'/consent','POST',TOK1,{...preference,notice:'different'})).status,400);
assert.equal((await ask(route+'/consent','POST',TOK1,preference)).status,200);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4210',action:'view'})).status,400);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4156',action:'order'})).status,400);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4156',action:'view'},'https://other.invalid')).body.available,false);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4156',action:'view'})).status,200);
assert.equal((await ask(route+'/events','POST',TOK1,{sku:'KSA4156',action:'view'})).status,200);
assert.equal(events().length,1);
assert.deepEqual((await ask(route,'GET',TOK2)).body.history,[]);
assert.deepEqual((await ask(route)).body.history,[]);
assert.equal((await ask(route,'GET',TOK1)).body.history[0].sku,'KSA4156');
const normal={name:'Fixture Shopper',phone:'0500001111',address:'Fixture address only',city:'Fixture city',items:[{sku:'KSA4156',name:'Fixture',qty:1,price:119}]};
assert.equal((await ask('/api/order','POST',TOK1,normal)).status,201);
assert.equal((await ask('/api/order','POST','',normal)).status,201);
assert.equal(events().filter(x=>x.action==='order').length,1);
assert.equal(events().find(x=>x.action==='order').account_id,'a');
assert.deepEqual((await ask(route)).body.best,[]);
for(let i=1;i<=4;i++){
 db.prepare("INSERT INTO orders(id,name,phone,address,status) VALUES(?,?,?,? ,?)").run('fixture-'+i,'Fixture','000','fixture',i===4?'cancelled':'delivered');
 db.prepare("INSERT INTO order_items(order_id,sku,name,qty) VALUES(?,'KSA4156','Fixture',1)").run('fixture-'+i);
}
await new Promise(r=>setTimeout(r,1));
// Advance only the mocked clock to expire the five-minute grouped-results cache.
const realDate=Date.now;Date.now=()=>realDate()+301000;
assert.deepEqual((await ask(route)).body.best,['KSA4156']);
Date.now=realDate;
const days=31*86400;
db.prepare("UPDATE recommendation_events SET seen_at=unixepoch()-? WHERE action='view'").run(days);
assert.deepEqual((await ask(route,'GET',TOK1)).body.history.map(x=>x.action),['order']);
let work;await worker.scheduled({}, {DB},{waitUntil:p=>work=p});await work;
assert.deepEqual(events().map(x=>x.action),['order']);
db.prepare("UPDATE settings SET value='0' WHERE key='recommendations_enabled'").run();
assert.equal((await ask(route+'/consent','DELETE',TOK1)).status,200);
assert.deepEqual(events(),[]);
assert.equal(db.prepare('SELECT count(*) n FROM recommendation_consent').get().n,0);
assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n,6);
assert.equal(outbound,0);
console.log('PASS recommendations flag, optional consent, dedicated account isolation, no guest or sensitive SKU uploads, expiry, sale threshold, withdrawal, no orders changed, no live network');
