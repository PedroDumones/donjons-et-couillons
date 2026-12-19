// Banc PostgreSQL isolé uniquement. Quatre joueurs assis, un MJ et des connexions indépendantes.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
export async function test({session,campaign,players,root,users,mj,connect,assert,scalar,uuid,run}){
const [a,b,c,z]=players.map(p=>p.c)
let shop
const rpc=(client,act,d={})=>scalar(client,"trade_action($1,$2,$3,$4)",campaign,act,{shop,request:uuid(),...d},session)
const beat=()=>Promise.all(players.map(p=>scalar(p.c,'table_heartbeat($1,$2)',session,uuid())))
await beat()
await run('update characters set gold=100')
await run('insert into campaign_funds values($1,200)',campaign)
const spec={name:'Lance',category:'weapon',hands:2,damage_formula:'1D8',healing_formula:null,description:'Lance',damage_reduction:0,dodge_bonus:0,is_bow:false}
const doc={name:'Marchand',items:[{price:15,back:6,stock:1,spec},{price:30,back:15,stock:null,spec:{...spec,name:'Arc',is_bow:true}}]}
const window={}
runInNewContext(readFileSync(new URL('../wares.js',import.meta.url),'utf8'),{window})
const goods=window.Wares
assert.equal(goods.length,102)
await rpc(mj,'save',{doc:{name:'Royal',items:goods}})
const [royal]=await rpc(mj,'library')
await rpc(mj,'open',royal)
shop=(await rpc(a,'pulse')).shop
await run("update characters set gold=100000 where id=$1",players[2].hero)
for(const [sku,goodsRow] of goods.entries()){
 const prior=(await rpc(c,'pulse')).gold
 await rpc(c,'buy',{sku,qty:1})
 assert.equal((await rpc(c,'pulse')).gold,prior-goodsRow.price)
}
assert.equal((await rpc(c,'view')).bag.length,goods.length)
await rpc(mj,'close')
await rpc(mj,'remove',royal)
console.log('PASS 102 articles')
await rpc(mj,'save',{doc})
const [draft]=await rpc(mj,'library')
await rpc(mj,'save',{...draft,doc:{...doc,name:'Nouveau marchand'}})
await assert.rejects(rpc(mj,'save',draft))
const [m]=await rpc(mj,'library')
assert.equal(m.doc.name,'Nouveau marchand')
const open=async()=>{await rpc(mj,'open',m);shop=(await rpc(a,'pulse')).shop}
await open()
const buy={qty:1,sku:0}
await Promise.all([rpc(a,'buy',buy),rpc(b,'buy',buy)])
assert.equal(await scalar(root,"(select count(*) from character_inventory where name='Lance' and character_id in ($1,$2))",players[0].hero,players[1].hero),'1')
let owner=(await rpc(a,'view')).bag.length?a:b
const x=(await rpc(owner,'view')).bag[0]
assert.equal(x.price,6)
await rpc(owner,'sell',{item:x.id,qty:1,unit:6})
await rpc(a,'fund',{sku:1,qty:2})
let vote=(await rpc(b,'view')).votes[0].id
await rpc(c,'yes',{vote})
await assert.rejects(rpc(c,'yes',{vote}))
await rpc(b,'no',{vote})
await rpc(a,'fund',{sku:1,qty:2})
vote=(await rpc(c,'view')).votes[0].id
await Promise.all([rpc(c,'yes',{vote}),rpc(b,'yes',{vote}),rpc(z,'yes',{vote})])
assert.equal((await rpc(a,'pulse')).balance,140)
console.log('PASS trade')
assert.equal((await rpc(a,'view')).votes.length,0)
await assert.rejects(rpc(a,'buy',{sku:1,qty:20}))
await assert.rejects(rpc(a,'open',m))
await assert.rejects(rpc(a,'audit'))
await assert.rejects(rpc(a,'library'))
await assert.rejects(a.query('select * from dc_trade.audit'))
await rpc(a,'fund',{sku:1,qty:1})
await scalar(z,'leave_game_session($1)',session)
assert.equal((await rpc(a,'view')).votes.length,0)
await assert.rejects(rpc(z,'pulse'))
await scalar(z,'join_game_session($1)',session)
await beat()
await rpc(a,'fund',{sku:1,qty:1})
await rpc(mj,'close')
await open()
const fresh=await rpc(a,'view')
assert.equal(fresh.votes.length,0)
assert.equal(fresh.doc.items[0].stock,1)
const once=uuid()
await rpc(a,'buy',{...buy,request:once})
await rpc(a,'buy',{...buy,request:once})
assert.equal((await rpc(a,'view')).doc.items[0].stock,0)
const hero=players[0].hero
await run("insert into character_inventory(character_id,name,category,quantity,source) values($1,'Lettre','misc',1,'custom')",hero)
const item=(await rpc(a,'view')).bag.find(i=>i.spec.name==='Lettre').id
await rpc(a,'ask',{item})
assert.equal((await rpc(b,'view')).offers.length,0)
await rpc(mj,'quote',{item,price:8})
await assert.rejects(rpc(a,'sell',{item,unit:99,qty:1}))
await rpc(a,'sell',{item,unit:8,qty:1})
console.log('PASS cancellation, quotes, idempotency, reset')
const rest=()=>scalar(mj,"vital_action($1,$2,'group')",campaign,uuid())
const usage=()=>scalar(root,"(select usage_count from character_skills where character_id=$1 and skill_key='pickpocketing')",hero)
const target=await scalar(root,'md5($1::text||$2::text)',session,players[1].hero)
await assert.rejects(rpc(a,'steal',{target:await scalar(root,'md5($1::text||$2::text)',session,hero)}))
await assert.rejects(rpc(mj,'steal',{target}))
const before=await usage()
const twin=await connect(users[1])
const race=await Promise.allSettled([rpc(a,'steal',{target}),rpc(twin,'steal',{target:'chest'})])
assert.equal(race.filter(x=>x.status==='fulfilled').length,1)
assert.equal(await usage(),(before+1)%10)
await scalar(a,"vital_action($1,$2,'request',$3)",campaign,uuid(),hero)
const req=await scalar(root,"(select id from rest_requests where hero=$1 and status='pending')",hero)
await scalar(mj,"vital_action($1,$2,'accept',$3,null,$4)",campaign,uuid(),hero,req)
await assert.rejects(rpc(twin,'steal',{target}))
const eid=await scalar(root,"(select max(id) from session_events where kind='theft')")
await assert.rejects(scalar(mj,"table_action($1,$2,'reroll',p_original=>$3)",session,uuid(),eid))
// Reproduire les bornes sans remplacer le D100 de l’application.
const seed=async die=>{
 for(let j=0;j<2000;j++){
   const k=j/2000
   await scalar(a,'setseed($1)',k)
   if(await scalar(a,'1+floor(random()*100)')===die){await scalar(a,'setseed($1)',k);return}
 }
 assert.fail('Graine absente')
}
const count=(client,kind)=>scalar(client,'(select count(*)::int from session_events where kind=$1)',kind)
for(const [v,die,formula,success] of [[39,5,'2D6',true],[40,6,'1D10',true],[59,59,'1D10',false],[60,5,'4D10',true],[79,96,'2D10',false],[80,9,'3D10',true],[89,100,'3D10',false],[90,1,'10D10',true],[1,1,'1D6',false]]){
 await rest()
 await run("update character_skills set value=$1 where character_id=$2 and skill_key='pickpocketing'",v,hero)
 await run('update characters set gold=1 where id=$1',players[1].hero)
 const prev=await count(b,'commerce'),prior=await count(mj,'theft')
 const history=await scalar(b,'economy_action($1)',campaign)
 await seed(die)
 const t=await rpc(a,'steal',{target})
 assert.equal(t.die,die)
 assert.equal(t.formula,formula)
 assert.equal(t.success,success)
 assert.equal(t.amount,success?1:0)
 assert.equal((await rpc(b,'pulse')).gold,success?0:1)
 assert.equal(await count(b,'commerce'),prev+(success?0:1))
 assert.equal(await count(mj,'theft'),prior+1)
 assert.equal(await count(b,'theft'),0)
 assert.equal(await count(c,'theft'),0)
 assert.deepEqual((await scalar(b,'economy_action($1)',campaign)).history,history.history)
 await assert.rejects(rpc(a,'steal',{target:'chest'}))
}
await rest()
await run("update character_skills set value=95 where character_id=$1 and skill_key='pickpocketing'",hero)
const chest=await rpc(a,'pulse')
await seed(2)
const t=await rpc(a,'steal',{target:'chest'})
assert.equal(t.dice.length,10)
assert.equal((await rpc(b,'pulse')).balance,chest.balance-t.amount)
assert.equal((await rpc(mj,'audit')).length,11)
await rpc(a,'fund',{sku:1,qty:1})
await scalar(mj,'end_game_session($1)',session)
assert.equal(await scalar(root,'(select count(*)::int from dc_trade.ballots)'),0)
console.log('PASS presence, privacy, dice, contention, group rest and session close')
}
