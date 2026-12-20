// Banc PostgreSQL jetable, après modules-mj et filou (empreinte du premier joueur).
export async function test({session,campaign,players,root,users,mj,connect,assert,scalar,uuid,run}){
 const {hero,c,weapon}=players[0],other=players[1].c,twin=await connect(users[1]);
 const book=(who=c,cmd='read',d={})=>scalar(who,'rogue_book($1,$2,$3,$4)',campaign,session,cmd,d);
 const {fight}=await book();
 assert(fight);assert((await book(mj)).master);assert.equal(await book(other),null);
 await assert.rejects(other.query('select * from dc_rogue.requests'));
 const level=n=>run("update character_skills set value=$1 where character_id=$2 and skill_key='pickpocketing'",n,hero);
 for(const n of [49,50,55,60,65,70,75,80,85,90,95,100]){
   await level(n);
   const s=await book();
   assert.equal(s.level,n);
   assert.equal(s.sneak,n>=95?'6D8':n>=90?'5D8':n>=80?'4D8':n>=70?'3D6':n>=60?'2D6':n>=50?'1D6':null);
   assert.equal(s.pierce,n>=85?2:0);assert.equal(s.loot,n>=85?'1D10':n>=60?'1D4':null);
   assert.equal(s.stealth,n>=90?15:n>=55?5:0);assert.equal(s.steps,n>=80?2:n>=65?1:0);assert.equal(s.dodge,n>=95?10:n>=70?5:0);
 }
 await level(95);
 const item=uuid();
 await run("insert into character_inventory(id,character_id,name,category,hands) values($1,$2,'Habit','armor',0)",item,hero);
 await run("insert into character_equipment(character_id,slot,inventory_id) values($1,'armor',$2)",hero,item);
 await assert.rejects(book(c,'armor',{item,heavy:true}));
 await book(mj,'armor',{item,heavy:true});
 const armored=await book();assert.deepEqual([armored.steps,armored.dodge,armored.stealth,armored.sneak],[0,0,0,'6D8']);
 await book(mj,'armor',{item,heavy:false});
 const enemy=uuid();
 await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes) values($1,$2,$3,'Guet',500,500,90,'1D6',3,true,'')",enemy,campaign,fight);
 const ask=async(technique,mode)=>{
   const id=uuid();await book(c,'ask',{id,technique,detail:'PNJ',enemy,fight,weapon,mode});return id;
 };
 const grant=id=>book(mj,'grant',{id,detail:'Clé'});
 const attack=(who,permit,mode)=>scalar(who,"attack_action($1,$2,'strike',$3)",session,uuid(),{enemy,weapon,mode,fight,permit});
 await run('insert into combat_weapon values($1,$2) on conflict(hero) do update set weapon=excluded.weapon',hero,weapon);
 const mode=(await book()).weapons.find(w=>w.id===weapon).modes.find(m=>m.hits===4).id;
 const id=await ask('sneak',mode);
 assert(JSON.stringify(await scalar(mj,'hero_reviews($1)',campaign)).includes(id));
 assert(!JSON.stringify(await scalar(other,'hero_reviews($1)',campaign)).includes(id));
 await assert.rejects(attack(c,id,mode));await assert.rejects(book(c,'grant',{id}));await grant(id);
 await assert.rejects(attack(c,id));await assert.rejects(grant(id));
 const seed=async(client,die)=>{
   for(let j=0;j<2000;j++){
     await scalar(client,'setseed($1)',j/2000);
     if(await scalar(client,'1+floor(random()*100)')===die){await scalar(client,'setseed($1)',j/2000);return}
   }
   assert.fail('Graine absente');
 };
 await Promise.all([c,twin].map(x=>seed(x,5)));
 const race=await Promise.allSettled([c,twin].map(x=>attack(x,id,mode)));
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1,race[0].reason?.message);
 const hits=(await run('select a.*,t.reduction from attacks a join attack_targets t on a.id=t.attack where enemy=$1',enemy)).rows;
 assert.equal(hits.length,4);assert.equal(hits.filter(a=>a.effects.sneak).length,1);
 for(const a of hits)assert.equal(a.reduction,a.effects.rank===1?1:3);
 const original=hits.find(a=>a.effects.sneak);
 const replay=(cmd,version)=>scalar(mj,'attack_action($1,$2,$3,$4)',session,uuid(),cmd,{fight,id:original.id,version});
 assert.equal(original.roll.die,5);
 assert.equal(original.dice.dice.length,16);
 await seed(mj,6);
 await replay('retry',original.version);
 const refreshed=async()=> (await run('select * from attacks where id=$1',original.id)).rows[0];
 const retry=await refreshed();
 assert.equal(retry.dice.dice.length,8);
 await replay('restore',retry.version);
 assert.deepEqual((await refreshed()).dice,original.dice);
 const ver=(await refreshed()).version;
 await replay('validate',ver);
 await assert.rejects(replay('validate',ver));
 const child=(await run('select * from attacks where parent_attack=$1',original.id)).rows;
 assert.equal(child.length,1);assert(!child[0].effects.sneak);
 const power=(await book()).weapons.find(w=>w.id===weapon).modes.find(m=>m.power).id;
 const ticket=await ask('sneak',power);await grant(ticket);await seed(c,6);await attack(c,ticket,power);
 const p=(await run("select * from attacks where enemy=$1 and effects ? 'sneak' order by created_at desc limit 1",enemy)).rows[0];
 assert.equal(p.dice.total,(5+p.effects.fixed)*p.effects.factor+p.dice.dice.slice(2).reduce((a,b)=>a+b,0));
 for(const [die,len] of [[5,14],[6,7]]){
   const r=await scalar(root,"dc_rogue.extra(public.damage_dice('1D8+3',true,$1),'6D8',$1)",die);
   assert.equal(r.dice.length,len);assert.equal(r.total,r.dice.reduce((a,b)=>a+b,3));
 }
 for(const k of ['lift','swap','eye','powder','vanish']){
   const id=await ask(k);await grant(id);if(k==='eye')continue;
   await seed(twin,6);
   const r=await book(twin,'play',{id});await assert.rejects(book(c,'play',{id}));
   if(k==='lift')assert.equal(await scalar(root,"(select count(*)::int from character_inventory where character_id=$1 and name='Clé')",hero),1);
   if(k==='vanish')assert.equal(r.threshold,100);
   if(['powder','vanish'].includes(k))await assert.rejects(ask(k));
   assert.equal(await scalar(other,'(select count(*)::int from session_events where id=$1)',r.event),0);
 }
 console.log('PASS seuils, armure, approbations privées, concurrence, série, RD, critiques, ruses');
 const target=await scalar(root,'md5($1::text||$2::text)',session,players[1].hero);
 const steal=()=>scalar(c,"trade_action($1,'steal',$2,$3)",campaign,{target,request:uuid()},session);
 await Promise.all(players.map(p=>scalar(p.c,'table_heartbeat($1,$2)',session,uuid())));
 const prior=await scalar(other,"(select count(*)::int from session_events where kind='commerce')");
 for(const die of [5,99]){
   await run('delete from dc_trade.used where hero=$1',hero);
   await seed(c,die);
   const t=await steal();assert.equal(t.die,die);assert.equal(t.amount,die===5?1:0);
   if(t.success)assert.equal(t.dice.length,12);
   await assert.rejects(steal());
   assert.equal(await scalar(other,"(select count(*)::int from session_events where kind='theft')"),0);
   assert.equal(await scalar(other,"(select count(*)::int from session_events where kind='commerce')"),prior+(die===5?0:1));
 }
 await run('delete from dc_trade.used where hero=$1',hero);
 const token=(await scalar(c,'personal_form($1)',hero)).token;
 await scalar(c,"personal_form($1,'activate',$2)",hero,{game:session,token});
 const rage=await book();assert(rage.raging);assert(!rage.sneak&&!rage.loot&&!rage.dodge&&!rage.steps&&!rage.stealth);
 await assert.rejects(steal());await assert.rejects(ask('eye'));
 await scalar(root,'dc_forms.set_hp($1,0)',hero);
 assert.equal((await book()).sneak,'6D8');await assert.rejects(ask('vanish'));
 await run('update dc_forms.state set spent=false where hero=$1',hero);
 await run('update characters set hp_current=1 where id=$1',hero);
 console.log('PASS vol, plafond, confidentialité, échec, Rage et retour');
}
