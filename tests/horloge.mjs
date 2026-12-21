// Chronomètre virtuel, sans Supabase. Vérifie le contrat utilisé par la table.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../table.js',import.meta.url),'utf8');
const timers=new Map(), seen=[], emitted=[];
let now=0,id=0,release,fail=false;
const channel={state:'joined',async send(msg){emitted.push(msg)}};
const env={
  navigator:{onLine:true}, document:{hidden:false},window:{addEventListener(){},removeEventListener(){}},
  setTimeout(fn,delay){timers.set(++id,{fn,at:now+delay});return id},
  clearTimeout(key){timers.delete(key)},performance:{now:()=>now},structuredClone,AbortSignal,
  db:{rpc(fn,args){
    assert.equal(fn,'table_updates');
    const keys=Object.keys(args.p_known);
    assert.equal(keys.length,1);
    const key=keys[0];
    seen.push(key);
    return {async abortSignal(){
      if(key==='magic'&&!release)await new Promise(r=>release=r);
      if(fail&&key==='magic')throw Error('offline');
      return {data:args.p_known[key]?{}:{[key]:{data:{key},stamp:'v1'}}};
    }};
  }}
};
const clock=vm.runInNewContext(src.slice(src.indexOf('function tableClock('),src.indexOf('function companions('))+
  'tableClock("game","campaign")',env);
clock.connect(channel);
async function advance(ms){
 const end=now+ms;
 while(true){
   const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next||next[1].at>end)break;
   now=next[1].at;timers.delete(next[0]);next[1].fn();await new Promise(setImmediate);
 }
 now=end;
}
const results=[];
for(const k of ['magic','party','vitals'])clock.watch(k,async delta=>{
 try{results.push((await delta(()=>({data:{key:'direct'}}))).data.key);}
 catch(e){results.push(e.message);}
},3000,8500);
for(let i=0;i<30;i++)clock.wake('magic');
await advance(4000);
assert.deepEqual(results.sort(),['party','vitals']);
assert.equal(seen.filter(x=>x==='magic').length,1);
release();await new Promise(setImmediate);
assert.equal(results.at(-1),'magic');
clock.emit('board');
assert.equal(JSON.stringify(emitted),JSON.stringify([{type:'broadcast',event:'board',payload:{}}]));
fail=true;
clock.wake('magic');await advance(200);
assert.equal(results.at(-1),'offline');
clock.wake('magic');await advance(1000);
assert.equal(results.at(-1),'direct');
env.document.hidden=true;
const count=seen.length;
await advance(15000);
assert.equal(seen.length,count);
env.document.hidden=false;
clock.wake('party');await advance(200);
assert.equal(results.at(-1),'party');
clock.stop();
assert.equal(timers.size,0);
console.log('PASS indépendance, rafale, repli, veille, reprise et fermeture');
