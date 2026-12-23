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

db.exec("UPDATE accounts SET role='owner' WHERE id='staff'");
const valid={name:'Fixture Shopper',phone:'0500001111',city:'الرياض',address:'حي النرجس، شارع الأمير فيصل، مبنى ١٢٣٤',address_mode:'single-v1',items:[{sku:'KSA4156',name:'Fixture',qty:1,price:119}]};
for(const patch of [{address:'test testtttt'},{address:'https://example.invalid/'},{address:'1111111111111111'},{address:''},{city:''},{national_code:'BAD1'}])assert.equal((await ask('/api/order','POST','',{...valid,...patch})).status,400);
const purchase=await ask('/api/order','POST','',{...valid,national_code:'abcd-١٢٣٤'});
assert.equal(purchase.status,201);assert.equal(purchase.body.address_status,'pending');
const id=purchase.body.code,admin='/api/admin/orders/'+id;
assert.equal(db.prepare('SELECT national_code FROM orders WHERE id=?').get(id).national_code,'ABCD1234');
for(const patch of [{status:'confirmed'},{status:'shipped'},{status:'delivered'},{ksa_order_id:'1'}])assert.equal((await ask(admin,'PATCH',staff,patch)).status,409);
assert.equal((await ask(admin,'PATCH','',{confirm_address:true})).status,401);
assert.equal((await ask(admin,'PATCH',staff,{confirm_address:true,confirmed_address:'شارع الأمير فيصل، الرياض',confirmed_national_code:''})).status,400);
assert.equal((await ask(admin,'PATCH',staff,{confirm_address:true,confirmed_address:'شارع الأمير فيصل، الرياض',confirmed_national_code:'ABCD1234'})).status,200);
assert.equal((await ask(admin,'PATCH',staff,{status:'confirmed'})).status,200);
assert.equal(db.prepare('SELECT address_status FROM orders WHERE id=?').get(id).address_status,'manual_verified');
assert.equal(db.prepare('SELECT address FROM orders WHERE id=?').get(id).address,valid.address);
const legacy={...valid};delete legacy.address_mode;const old=await ask('/api/order','POST','',legacy);assert.equal(old.status,201);assert.equal(old.body.address_status,'pending'); assert.equal((await ask('/api/admin/orders/'+old.body.code,'PATCH',staff,{status:'shipped'})).status,409);
const optional=await ask('/api/order','POST','',valid);assert.equal(optional.status,201);assert.equal(optional.body.address_status,'pending');
console.log('PASS: address spam/format, optional code, Arabic digits, server-side manual shipping block, expected staff authorization, original and confirmed address distinct, legacy compatibility, offline only');
