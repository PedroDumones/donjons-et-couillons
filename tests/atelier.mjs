// Base éphémère avec deux campagnes et une session ouverte.
export async function test({mj,root,players,campaign,scalar,run,assert,uuid}){
 const {c,hero}=players[1];
 const book=who=>scalar(who,'equipment_book($1)',campaign);
 const all=await book(mj), initial=await book(c);
 assert.equal(all.length,208);
 assert(initial.every(x=>!('score' in x)&&!('shown' in x)&&x.tile<208));
 const edit=(who,t,id=null,doc=null,v=null)=>scalar(who,'gm_article($1,$2,$3,$4,$5)',campaign,t,id,doc,v);
 await assert.rejects(edit(c,215),/MJ/);
 const {article,version}=await edit(mj,215);
 const updated={...article,score:19,price:70000};
 await edit(mj,215,null,updated,version);
 await assert.rejects(edit(mj,215,null,updated,version),/modifiée/);
 assert.equal((await edit(mj,215)).article.price,70000);
 assert(!(await book(c)).some(x=>x.tile===215));
 for(const item of all)await run('select dc_trade.check_article(article) from dc_trade.templates where tile=$1',item.tile);
 const crit=await scalar(root,"damage_dice('14D10+10',true,1)");
 assert.equal(crit.bonus,10);
 assert.equal(crit.dice.length,28);
 assert.equal(crit.total,crit.dice.reduce((a,b)=>a+b,10));
 assert.equal((await scalar(root,'talent_damage($1,$2)',crit,{fixed:3,factor:2})).total,(crit.total+3)*2);
 console.log("PASS models");
 const id=(await run("insert into character_inventory(character_id,name,category,quantity,hands,damage_formula,source) values($1,'Essai','weapon',2,2,'1D6','custom') returning id",hero)).rows[0].id;
 const hp=()=>scalar(root,"(select hp_max from characters where id=$1)",hero);
 await run("delete from character_equipment where character_id=$1",hero);
 const before=await hp();
 const vitals=()=>scalar(root,"(select jsonb_build_array(hp_current,mp_current,mp_max) from characters where id=$1)",hero);
 const snapshot=await vitals();
 async function modify(amount){
  const {article,version}=await edit(mj,null,id);
  article.spec.magic={hp:amount,mp:3};
  delete article.spec.requires;delete article.spec.threshold;
  await edit(mj,null,id,{...article,score:7},version);
 }
 await modify(4);
 const limited=await edit(mj,null,id);
 limited.article.spec.requires='endurance';
 limited.article.spec.threshold=100;
 await edit(mj,null,id,{...limited.article,score:7},limited.version);
 await assert.rejects(run("insert into character_equipment values($1,'right_hand',$2)",hero,id),/insuffisante/);
 await modify(4);
 await run("insert into character_equipment values($1,'left_hand',$2),($1,'right_hand',$2)",hero,id);
 assert.equal(await hp(),before+4);
 await modify(6);
 assert.equal(await hp(),before+6);
 await run('delete from character_equipment where inventory_id=$1',id);
 assert.equal(await hp(),before);
 assert.deepEqual(await vitals(),snapshot);
 assert.equal(await scalar(root,"(select count(*) from character_inventory where character_id=$1 and name='Essai' and quantity=1)",hero),'2');
 const key=h=>scalar(root,'md5($1::text||$2::text)',campaign,h);
 const ledger=(await scalar(c,'economy_action($1)',campaign)).version;
 const revision=(await scalar(c,'inventory_action($1)',hero)).revision;
 await scalar(c,"economy_action($1,'item',$2)",campaign,{request:uuid(),item:id,source:await key(hero),
   target:await key(players[2].hero),amount:1,version:ledger,revision});
 const moved=(await scalar(players[2].c,'inventory_action($1)',players[2].hero)).items.find(i=>i.id===id);
 assert.equal(moved.relic.effects.hp,6);
 assert(!JSON.stringify(moved).includes('score'));
 assert.equal(await scalar(root,"(select count(distinct rating) from dc_trade.ratings where campaign=$1 and ref like 'npc:%')",campaign),'20');
 console.log('PASS critiques, multiplicateurs, équipement, lots, transfert, paliers PNJ');
}
