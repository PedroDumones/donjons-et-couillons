// Deux rafales de quatre actions, MJ et quatre joueurs. Horloge virtuelle,
// sans compter le transport, les lectures conditionnelles ou les écritures.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../table.js',import.meta.url),'utf8');
let now=0,id=0;
const timers=new Map(),reads={},events=[];
for(let i=0;i<5;i++){
  const hit=k=>{(reads[k]??=[]).push(now)};
  const signal={
    on(_,opts,fn){if(opts.event==='power')events.push(fn);return this},
    subscribe(){return this}
  };
  const env={
    window:{addEventListener(){}},navigator:{onLine:true},document:{hidden:false},
    side:{isConnected:true},performance:{now:()=>now},db:{channel:()=>signal},session:{},
    log:{sync(){hit('journal')}},bags:{refreshCombat(){hit('combat')}},
    setTimeout(fn,delay){timers.set(++id,{fn,at:now+delay});return id},
    clearTimeout(k){timers.delete(k)}
  };
  vm.runInNewContext(src.slice(src.indexOf('function tableClock('),src.indexOf('function companions('))+
    'session.clock=tableClock();'+src.slice(src.indexOf('let lastRefresh='),src.indexOf('session.clock.connect(signal)')),env);
  for(const key of i?['vitals','party','magic']:['vitals','magic']){
    env.session.clock.watch(key,async()=>hit(key),3000,6000);
  }
}
async function advance(t){
  while(true){
    const a=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
    if(!a||a[1].at>t)break;
    now=a[1].at;
    timers.delete(a[0]);
    a[1].fn();
    await new Promise(setImmediate);
  }
  now=t;
}
for(const t of [0,10,20,30,300,310,320,330]){
  await advance(t);
  events.forEach(f=>f());
}
await advance(1200);
for(const key of ['combat','journal','vitals','party','magic']){
  const clients=key==='party'?4:5;
  assert.equal(reads[key].length,2*clients);
  assert.equal(reads[key].filter(t=>t>=330).length,clients);
}
assert(reads.vitals.at(-1)<=450);
console.log('PASS',Object.values(reads).flat().length,'lectures',reads.vitals.at(-1),'ms');
