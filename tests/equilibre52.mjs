// Banc isolé après Cordes du destin, Ambroise lié au troisième personnage.
export async function test({mj,root,players,campaign,session,scalar,run,assert,uuid}){
 const {hero,c}=players[2];
 const book=()=>scalar(c,'dawn_book($1,$2)',campaign,session);
 const {fight}=await book();
 assert(fight);
 for(const n of [59,60,65,70,80,89,90,100])
   assert.equal(await scalar(root,'dc_register.endurance_hp($1)',n),Math.max(0,Math.floor(n/10)-5));
 await run('delete from character_equipment where character_id=$1',hero);
 await run("update character_skills set value=95 where character_id=$1 and skill_key in ('dodge','unarmed_combat')",hero);
 const enemy=uuid(),second=uuid();
 for(const id of [enemy,second])await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes) values($1,$2,$3,'Cible',500,500,100,'1D6',12,true,'')",id,campaign,fight);
 const attack=(client,action,data)=>scalar(client,'attack_action($1,$2,$3,$4)',session,uuid(),action,{fight,...data});
 const strike=async(mode)=>attack(c,'strike',{enemy,weapon:hero,mode,token:(await book()).token});
 const shooter=players[1];
 await run("update character_skills set value=80 where character_id=$1 and skill_key='armed_combat'",shooter.hero);
 await run("select sync_character_talents($1)",shooter.hero);
 await run('insert into combat_weapon(hero,weapon) values($1,$2) on conflict(hero) do update set weapon=excluded.weapon',shooter.hero,shooter.weapon);
 await run('update combats set auto_dodge=true where id=$1',fight);
 await run("update combat_enemies set evasion=50,reduction=0 where id=$1",second);
 const mode=await scalar(root,"(select id from talent_catalog where name='Triple touche')");
 await shooter.c.query('select setseed(0.4)');
 await attack(shooter.c,'strike',{enemy:second,weapon:shooter.weapon,mode});
 const hits=(await run("select a.id,a.version,a.status,t.dodge,t.roll,t.applied from attacks a join attack_targets t on t.attack=a.id where a.enemy=$1 order by a.effects->>'rank'",second)).rows;
 assert.deepEqual(hits.map(t=>t.dodge),['failed','passed','failed']);
 assert.deepEqual(hits.map(t=>t.status),['pending','resolved','pending']);
 assert.equal(hits[1].applied,0);
 for(const [i,t] of hits.entries()){
   assert.equal(await scalar(root,"(select count(*)::int from session_events where session_id=$1 and kind='deferred_notice' and payload->>'label'=$2 and (payload#>>'{draw,total}')::int=$3)",session,'Cible · Esquive · Touche '+(i+1)+'/3',t.roll.die),1);
 }
 const before=await book();
 const credits=()=>scalar(root,"(select usage_count from character_skills where character_id=$1 and skill_key='unarmed_combat')",hero);
 const start=await credits();
 await strike('focus');
 assert.equal(await credits(),(start+1)%10);
 assert.equal((await book()).mp,before.mp-1);
 const rows=(await run("select dice,t.proposed from attacks a join attack_targets t on t.attack=a.id where a.effects->>'dawn'='focus'")).rows;
 assert.equal(rows.length,4);
 assert.equal(rows.reduce((n,r)=>n+Number(r.proposed),0),Math.max(0,rows.reduce((n,r)=>n+(r.dice?.total||0),0)-12));
 for(;;){
   const [pending]=(await run("select id,version from attacks where effects->>'dawn'='focus' and status='pending' order by id desc limit 1")).rows;
   if(!pending)break;
   await attack(mj,'validate',pending);
 }
 assert.equal(await scalar(root,'(select hp from combat_enemies where id=$1)',enemy),500-rows.reduce((n,r)=>n+Number(r.proposed),0));
 await run("update character_skills set value=95 where character_id=$1 and skill_key='elemental_magic'",hero);
 await run("select sync_character_talents($1)",hero);
 const talent=await scalar(root,"(select id from talent_catalog where skill_key='elemental_magic' and threshold=95 and family='magic_damage')");
 const tokenEnemy=await scalar(root,'(select token from spell_roster($1,false) where real_id=$2)',session,enemy);
 await scalar(c,"magic_action($1,$2,'cast',$3)",session,uuid(),{talent,school:'elemental_magic',targets:[tokenEnemy]});
 const power=await scalar(root,"(select power from magic_orders where hero=$1 and talent=$2 limit 1)",hero,talent);
 assert(power>=3&&power<=24);
 const roll=()=>scalar(c,"table_action($1,$2,'roll',null,'dodge')",session,uuid());
 assert.equal((await roll()).threshold,95);
 assert.equal((await roll()).threshold,90);
 await run('update dc_register.evades52 set failed=true where hero=$1',hero);
 assert.equal((await roll()).threshold,95);
 await assert.rejects(c.query('select * from dc_register.evades52'));
 const bag=(client,cmd='read',args={})=>scalar(client,'inventory_action($1,$2,$3)',hero,cmd,args);
 const id=uuid(), target=await scalar(mj,'md5($1::text||$1::text)',hero);
 await run("insert into character_inventory(id,character_id,name,category,quantity,healing_formula,source) values($1,$2,'Soin','potion',3,'1D4','custom')",id,hero);
 const drink=async()=>bag(c,'consume',{id,target,revision:(await bag(c)).revision});
 await drink();
 await assert.rejects(drink(),/Potion déjà/);
 const token=(await bag(mj)).drank;
 assert(token);
 await assert.rejects(bag(c,'nextPotion',{token}));
 await bag(mj,'nextPotion',{token});
 await drink();
 await assert.rejects(bag(mj,'nextPotion',{token}));
 await run('update combats set ended_at=now() where id=$1',fight);
 assert.equal((await bag(c)).drank,null);
 assert.equal(await scalar(root,'dc_register.fatigue52($1)',hero),0);
}
