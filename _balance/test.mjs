// Exécuter uniquement sur le jeu de données jetable (migration appliquée).
export async function test({mj,root,players,campaign,session,scalar,run,uuid,assert}){
 const {c,hero}=players[1];
 const level=(db,k,ref=null,value=null)=>scalar(db,'gm_balance($1,$2,$3,$4)',campaign,k,ref,value);
 await assert.rejects(level(c,'gear'),/MJ/);
 await assert.rejects(level(c,'npc','1',5),/MJ/);
 await assert.rejects(c.query('select * from dc_trade.ratings'),/permission/);
 const {items,scores}=await level(mj,'gear');
 assert.equal(items.length,192);
 assert.equal(new Set(items.map(x=>x.tile)).size,192);
 assert(items.every(x=>scores[x.tile]>=1&&scores[x.tile]<=20));
 assert.equal(await level(mj,'gear','118',19),19);
 assert.equal((await level(mj,'gear')).scores[118],19);
 // Le classement reste extérieur au document commercial.
 assert.deepEqual((await level(mj,'gear')).items,items);
 const npc=await level(mj,'npc');
 assert(Object.values(npc).includes(20));

 await level(mj,'npc',Object.keys(npc)[0],10);
 await assert.rejects(level(mj,'gear','118',21),/invalide/);
 const action=(db,act,d={})=>scalar(db,'trade_action($1,$2,$3,$4)',campaign,act,{request:uuid(),...d},session);
 await action(mj,'save',{doc:{name:'Test',items}});
 const [merchant]=await action(mj,'library');
 await action(mj,'open',merchant);
 await scalar(c,'table_heartbeat($1,$2)',session,uuid());
 const {shop}=await action(c,'pulse');
 const view=await action(c,'view',{shop});
 assert.doesNotMatch(JSON.stringify(view),/"(rating|scores?|power)"/);
 await run('update characters set gold=500000 where id=$1',hero);
 const bag=(act='read',d={})=>scalar(c,'inventory_action($1,$2,$3)',hero,act,d);
 const stats=()=>scalar(root,'(select jsonb_build_array(hp_max,hp_current,mp_max,mp_current) from characters where id=$1)',hero);
 const initial=await stats();
 const equip=async(tile,slot,act='equip')=>{
  const {revision,items}=await bag();
  return bag(act,{id:items.find(i=>i.relic?.tile===tile).id,revision,slot});
 };
 for(const tile of [118,149,141,202,120])await action(c,'buy',{shop,sku:items.findIndex(i=>i.tile===tile),qty:1});
 await assert.rejects(equip(149,'helmet'),/incompatible/);
 await equip(149,'right_ring');
 const [hp,a,mp,b]=initial;
 assert.deepEqual(await stats(),[hp+50,a,mp+15,b]);
 await equip(149,'right_ring','unequip');
 assert.deepEqual(await stats(),initial);
 await equip(118,'necklace');
 await equip(120,'boots');
 assert.equal(await scalar(root,"dc_trade.bonus($1,'steps')",hero),2);
 assert.equal(await scalar(root,"dc_trade.bonus($1,'tracking')",hero),15);
 const base=await scalar(root,"(select value from character_skills where character_id=$1 and skill_key='tracking')",hero);
 const rolled=await scalar(root,"deferred_roll($1,$2,'tracking',false,'test')",session,hero);
 assert.equal(rolled.threshold,Math.min(100,base+15));
 assert.equal(await scalar(root,"(select value from character_skills where character_id=$1 and skill_key='tracking')",hero),base);
 await equip(141,'right_ring');
 await equip(202,'right_hand');
 const resale=await action(c,'view',{shop});
 assert(resale.bag.some(i=>i.spec.relic?.tile===149 && i.price>0));
 const standard=await scalar(c,"table_action($1,$2,'roll',null,'tracking')",session,uuid());
 assert.equal(standard.threshold,Math.min(100,base+15));
 assert.equal(await scalar(root,"(select formula from physical_options(null,$1) where label like 'Aube%')",hero),'6D10+6');
 for(const f of ['6D10+5','12D10+5']){
  const hit=await scalar(root,'damage_dice($1,true,1)',f);
  assert.equal(hit.dice.length,parseInt(f)*2);
  assert.equal(hit.total,hit.dice.reduce((a,b)=>a+b,5));
  assert.equal((await scalar(root,"talent_damage($1,$2)",hit,{fixed:2,factor:3})).total,(hit.total+2)*3);
 }
 console.log('PASS droits, notes, vente, équipement, caps, dégâts et critiques');
}
