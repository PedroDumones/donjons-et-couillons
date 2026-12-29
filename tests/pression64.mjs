import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const load=name=>fs.readFileSync(new URL('../'+name+'.js',import.meta.url),'utf8');
let sent=0,active=0,peak=0,status=200,now=0;
const timers=new Map();
const env=vm.createContext({window:{},location:{href:'https://test.local'},Headers,Request,AbortController,AbortSignal,URL,
 performance:{now:()=>now},setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout(fn){timers.delete(fn)},
 async fetch(url,{signal}){
    sent++;peak=Math.max(peak,++active);
    await new Promise(setImmediate);active--;
    signal?.throwIfAborted();
    return new Response('{"ok":true}',{status});
 }});
vm.runInContext(load('session-network'),env);
const network=env.window.SessionNetwork;
const call=(name,data={},signal,auth='a')=>network.fetch('/rest/v1/rpc/'+name,{
 method:'POST',body:JSON.stringify(data),headers:{Authorization:auth},signal});
const end=network.start();
const ctrl=new AbortController();
const one=call('combat_read',{},ctrl.signal),two=call('combat_read'),three=call('combat_read');
ctrl.abort();
await assert.rejects(one);
assert.deepEqual(await Promise.all([two,three].map(async r=>(await (await r).json()).ok)),[true,true]);
assert.equal(sent,1);
await Promise.all([call('combat_read'),call('combat_read',{},undefined,'b')]);
assert.equal(sent,3);
await Promise.all([call('combat_read'),call('attack_action'),call('combat_read')]);
assert.equal(sent,6);
for(const clients of [1,2,6]){
 peak=0;
 const jobs=[];
 for(let i=0;i<clients;i++){
   const ctx=vm.createContext({...env,window:{}});
   vm.runInContext(load('session-network'),ctx);
   ctx.window.SessionNetwork.start();
   for(const name of ['board_read','combat_read','vital_state','magic_read','table_companions'])
     jobs.push(ctx.window.SessionNetwork.fetch('/rest/v1/rpc/'+name,{method:'POST',body:'{}'}));
 }
 await Promise.all(jobs);
 assert.equal(peak,3*clients);
 console.log({clients,peak});
}
for(const [rpc,params] of [['inventory_action',{p_action:'read'}],['book_action',{p_action:'index'}],['table_updates',{p_known:{vitals:null}}]]){
 const initial=sent;
 await Promise.all([call(rpc,params),call(rpc,params)]);
 assert.equal(sent,initial+1);
}
const writes=sent;
await Promise.all([call('inventory_action',{p_action:'give'}),call('inventory_action',{p_action:'give'})]);
assert.equal(sent,writes+2);
status=500;
const start=sent;
await call('rogue_book',{cmd:'ask'});
assert.equal(sent,start+1);
await call("vital_state");
for(let i=0;i<6;i++){
 const waiting=call('vital_state');
 assert.equal(timers.size,1);
 const [[fn,delay]]=timers;
 assert(delay>=1700*2**Math.min(i,4)-.01&&delay<=30000.01);
 timers.clear();now+=delay;fn();
 await waiting;
}
status=200;
const pending=call('vital_state');
await call('combat_read');
end();
await assert.rejects(pending);
assert.equal(timers.size,0);
const stopTable=network.start();
await call('vital_state');
env.campaignUser={id:'a'};
vm.runInContext(load('portrait'),env);
let signs=0;
const client={storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:++signs}})})}};
const sign=()=>env.window.CharacterPortrait.signed(client,'campaign','path');
await Promise.all([sign(),sign()]);
assert.equal(signs,1);
env.campaignUser.id='b';await sign();assert.equal(signs,2);
console.log('PASS déduplication, annulation, isolation, reprise, mutations et portraits');

// Même transport, portée du portail distincte de celle d’une table live.
stopTable();
network.portal();
const fetchSummary=()=>call('portal_summary65',{cid:'a'});
const base=sent;
await Promise.all([fetchSummary(),fetchSummary(),call('approval_total',{cid:'a'}),call('approval_total',{cid:'a'})]);
assert.equal(sent-base,2);
const previous=fetchSummary();
network.closePortal();
await assert.rejects(previous);
network.portal();
await fetchSummary();
network.closePortal();
console.log('PASS portée et lectures du portail');
