// Exécuter sur le banc PostgreSQL isolé, troisième joueur lié au lieu du personnage réel.
export async function test({session,campaign,players,root,mj,assert,scalar,uuid,run,connect,users}){
 const {hero,c,weapon}=players[2],other=players[3].c;
 const book=(client=c,cmd='read',d={})=>scalar(client,'dawn_book($1,$2,$3,$4)',campaign,session,cmd,d);
 const {fight,token}=await book();
 assert(fight);
 assert.equal(await book(other),null);
 assert.equal(await book(players[1].c),null);
 assert.equal(await scalar(c,'nature_action($1)',campaign),null);
 assert.equal(await scalar(mj,'dawn_book($1)',campaign),null);
 assert((await scalar(c,'dawn_book($1)',campaign)).own);
 assert((await book(mj)).master);
 await assert.rejects(other.query('select * from dc_dawn.monk'));
 assert((await scalar(c,'vital_state($1)',campaign))[0].dawn);
 await book(mj,'metal',{token,item:weapon,metal:true});
 assert.equal((await book()).dodge,0);
 await assert.rejects(book(other,'metal',{token,item:weapon,metal:false}));
 assert.equal((await book()).compatible,false);
 await book(mj,'metal',{token:(await book()).token,item:weapon,metal:false});
 assert.equal((await book()).free,false);
 await run('delete from character_equipment where character_id=$1',hero);
 const stats=async()=> (await run('select die,steps,dodge from dc_dawn.stats where hero=$1',hero)).rows[0];
 for(const [lvl,die,steps,dodge] of [[49,null,0,0],[50,'1D4',1,0],[55,'1D4',1,5],[65,'1D6',1,5],[70,'1D6',2,5],[75,'1D6',2,10],[80,'1D8',2,10],[85,'1D8',4,10],[90,'1D10',4,10],[95,'1D12',4,10]]){
   await run("update character_skills set value=$1 where character_id=$2 and skill_key='unarmed_combat'",lvl,hero);
   assert.deepEqual(await stats(),{die,steps,dodge});
 }
 const enemy=uuid(),second=uuid();
 for(const id of [enemy,second])await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes) values($1,$2,$3,'Cible',500,500,100,'1D6',12,true,'')",id,campaign,fight);
 const attack=(client,action,data)=>scalar(client,'attack_action($1,$2,$3,$4)',session,uuid(),action,{fight,...data});
 const strike=async(mode)=>attack(c,'strike',{enemy,weapon:hero,mode,token:(await book()).token});
 await assert.rejects(strike('counter'));
 await assert.rejects(attack(other,'strike',{enemy,weapon:hero,mode:'quad',token:(await book()).token}));
 const normal=(await scalar(c,'combat_read($1)',session)).weapons.find(w=>w.dawn);
 assert.equal(normal.formula,'1D12');assert(normal.token);
 await attack(c,'strike',{enemy,weapon:hero,token:normal.token});
 const order={enemy,weapon:hero,mode:'quad',token:(await book()).token};
 const replica=await connect(users[3]);
 const attempts=await Promise.allSettled([c,replica].map(x=>attack(x,'strike',order)));
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1,attempts[0].reason?.message);
 assert.equal(attempts.find(x=>x.value).value.rolls.length,4);
 const s=await book(),hit=s.hits[0];assert(hit);
 const solar={...hit,fight,token:s.token};
 await book(c,'sun',solar);await assert.rejects(book(replica,'sun',solar));
 assert.equal((await book()).mp,s.mp-1);
 const latest=async(id)=> (await run("select * from attacks where fight=$1 and ($2::uuid is null or id=$2) order by created_at desc limit 1",fight,id)).rows[0];
 let a=await latest(hit.id);assert(a.effects.solar);
 await attack(mj,'retry',{id:a.id,version:a.version});
 let again=await latest(hit.id);
 await attack(mj,'restore',{id:a.id,version:again.version});
 const prev=a.dice;a=await latest(hit.id);assert.deepEqual(a.dice,prev);
 await run("insert into character_equipment values($1,'right_hand',$2)",hero,weapon);
 await assert.rejects(attack(mj,'validate',{id:a.id,version:a.version}),/incompatible/);
 await run("delete from character_equipment where character_id=$1",hero);
 await attack(mj,'validate',{id:a.id,version:a.version});
 await assert.rejects(attack(mj,'validate',{id:a.id,version:a.version}));
 await strike('wrath');await assert.rejects(strike('wrath'));
 assert.equal((await book()).mp,s.mp-3);
 assert.equal((await latest()).formula,'2D10');
 assert.equal(await scalar(root,'(select reduction from attack_targets where attack=$1)',(await latest()).id),0);
 await scalar(c,"vital_action($1,$2,'request',$3)",campaign,uuid(),hero);
 const req=await scalar(root,"(select id from rest_requests where hero=$1 and status='pending')",hero);
 await scalar(mj,"vital_action($1,$2,'accept',$3,null,$4)",campaign,uuid(),hero,req);
 assert.equal((await book()).wrath,false);
 await strike('wrath');
 await scalar(mj,"vital_action($1,$2,'group')",campaign,uuid());
 assert.equal((await book()).wrath,false);
 await attack(c,'rotate',{weapon:hero,targets:[enemy,second],token:(await book()).token});
 const circle=await latest();
 await attack(mj,'approve',{id:circle.id,version:circle.version});
 assert.equal((await latest()).effects.dawn,'circle');
 for(const mode of ['peace','sweep']){
   for(let i=0;i<20;i++){await strike(mode);if((await latest()).status==='pending')break}
   const x=await latest();assert.equal(x.dice.total,0);
   await attack(mj,'validate',{id:x.id,version:x.version,values:{[enemy]:34}});
   assert.equal(await scalar(root,'(select applied from attack_targets where attack=$1)',x.id),0);
 }
 await run("update character_skills set value=65 where character_id=$1 and skill_key='dodge'",hero);
 await book(mj,'vow',{fight,token:(await book()).token});
 for(let i=0;i<15 && !(await book()).counter.length;i++){
   await attack(mj,'monster',{enemy,targets:[hero]});
   let x=await latest();if(x.status!=='pending')continue;
   await attack(mj,'ask',{id:x.id,version:x.version,target:hero});
   const first=!(await book()).used;
   const d=await attack(c,'dodge',{id:x.id,target:hero});
   assert.equal(d.roll.threshold,first?85:75);
 }
 assert((await book()).counter.includes(enemy));
 assert((await scalar(c,'combat_read($1)',session)).counterReady);
 await strike('counter');
 assert.equal((await scalar(replica,'combat_read($1)',session)).counterReady,false);
 await assert.rejects(strike('counter'));
 const regular=(await scalar(other,'combat_read($1)',session)).weapons[0];
 assert(!regular.dawn);
 assert.equal((await attack(other,'strike',{enemy,weapon:regular.id})).rolls.length,1);
 console.log('PASS Aurore, seuils, équipement, concurrence, soleil, repos, cercle, riposte');
}
