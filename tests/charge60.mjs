// Horloge virtuelle de la table. Aucune connexion externe ni écriture réelle.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync(process.argv[2]||'table.js','utf8');
const five=process.argv.includes('--five');
const idle=five||process.argv.includes('--idle');
const samples=idle?[[1,100],[2,100],[6,100]]:[[2,25],[4,100],[6,200],[10,500]];
for(const [clients,rtt] of samples){
 let pulses=0,now=0,id=0,calls=0,peak=0,active=0;
 const timers=new Map(),clientsState=[];
 function later(fn,ms){timers.set(++id,{at:now+ms,fn});return id;}
 const env={window:{addEventListener(){},removeEventListener(){}},navigator:{onLine:true},document:{hidden:false},
   setTimeout:later,clearTimeout:i=>timers.delete(i),performance:{now:()=>now},Math:{...Math,random:()=>0.5,max:Math.max,min:Math.min}};
 if(five){
   const interval=Number(src.match(/setInterval\(keepAlive,(\d+)\)/)[1]);
   pulses=clients*Math.ceil(300000/interval);
 }
 const create=vm.runInNewContext(src.slice(src.indexOf('function tableClock('),src.indexOf('function companions('))+'tableClock',env);
 for(let i=0;i<clients;i++){
   const clock=create('test','test'),running=new Set();
   clock.connect({state:'joined'});
   clientsState.push(clock);
   for(const [key,backup] of Object.entries({...(five?{journal:3500}:{}),board:five?6000:4300,vitals:5500,combat:5200,magic:8500,...(i?{party:6000}:{})})){
     clock.watch(key,async()=>{
       assert(!running.has(key));running.add(key);
       calls++;peak=Math.max(peak,++active);
       await new Promise(resolve=>later(resolve,rtt));
       running.delete(key);active--;
     },five&&key==='board'?2200:3000,backup);
   }
 }
 for(let minute=0;!idle && minute<60;minute++){
   const start=minute*60000;
   if(minute%2)for(let k=0;k<15;k++)later(()=>clientsState.forEach(c=>c.wake('board')),start+k*15);
   if(minute%10===5){
     later(()=>env.navigator.onLine=false,start+3000);
     later(()=>{env.navigator.onLine=true;clientsState.forEach(c=>c.resume())},start+12000);
     later(()=>env.document.hidden=true,start+18000);
     later(()=>{env.document.hidden=false;clientsState.forEach(c=>c.resume())},start+38000);
   }
 }
 while(timers.size){
   let best;
   for(const t of timers)if(!best||t[1].at<best[1].at)best=t;
   if(best[1].at>(five?300000:idle?600000:3600000))break;
   now=best[1].at;timers.delete(best[0]);best[1].fn();await Promise.resolve();await Promise.resolve();
 }
 clientsState.forEach(c=>c.stop());
 for(const [,t] of [...timers]){t.fn();await Promise.resolve();await Promise.resolve()}
 assert.equal(active,0);
 // Présence théorique à cadence régulière, hors départ, sans erreur.
 console.log({clients,rtt,calls,peak,...(five?{pulses,perMinute:(calls+pulses)/5}:{})});
}
