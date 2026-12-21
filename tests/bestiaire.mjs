// Base éphémère, quatre joueurs Mal, Sakoa, Ambroise et Pedro. Combat et tableau actifs.
export async function test({session,campaign,players,root,mj,assert,scalar,run,migrate,uuid}){
 const [mal,sakoa,monk,p]=players,holder=p.hero;
 const nature=(c,act='read',d={},g=session)=>scalar(c,'nature_action($1,$2,$3,$4)',campaign,act,d,g);
 const read=(c=mj,id=holder)=>nature(c,'read',{holder:id});
 const doPet=async(c,act,d={},g=session)=>nature(c,act,{holder,token:(await read(c)).token,...d},g);
 for(const [fn,owner] of [['dawn_book',monk],['rogue_book',mal]]){
  const book=(c,d={})=>scalar(c,fn+"($1,null,'read',$2)",campaign,d);
  assert.equal((await book(owner.c)).hero,owner.hero);
  assert.equal((await book(p.c)).hero,holder);
  assert.equal((await book(mj,{holder})).holders.length,2);
  assert.equal(await book(sakoa.c,{holder}),null);
 }
 assert.equal((await nature(sakoa.c)).hero,sakoa.hero);
 assert.equal((await nature(p.c)).lvl,95);
 assert.equal((await read(mal.c))?.hero,undefined);
 assert.equal(await scalar(root,'exists(select from dc_forms.state where hero=$1)',holder),false);
 await doPet(p.c,'choose',{model:1});
 assert.deepEqual((await read()).forms,[1]);
 assert.deepEqual((await nature(sakoa.c)).forms,[]);
 await run('update dc_nature.druid set animal=1,hp=12,cap=12 where hero=$1',holder);
 assert.equal(await scalar(root,'(select lvl from dc_dawn.stats where hero=$1)',holder),0);
 assert.equal(await scalar(root,'(select raging from dc_rogue.stats where hero=$1)',holder),true);
 await doPet(p.c,'return');
 const s=await read();
 assert.equal(s.holders.length,2);
 assert.equal(s.limit,3);
 const skills=await scalar(root,'(select jsonb_object_agg(skill_key,55) from character_skills where character_id=$1)',holder);
 const profile={...s.models[0],hp:14,cap:14,skills:{...skills,dodge:29,unarmed_combat:88}};
 await assert.rejects(doPet(p.c,'assign',{profile}));
 await assert.rejects(doPet(mj,'assign',{profile:{...profile,skills:{...skills,dodge:101}}}));
 await doPet(mj,'assign',{profile},null);
 const [pet]=(await read(p.c)).pets;
 assert.equal(pet.attack,88);assert.equal(pet.values.dexterity+pet.bonus.dodge,29);
 assert.equal((await nature(sakoa.c)).pets,null);
 assert.equal((await read()).models[0].cap,12);
 const id=pet.id;
 await assert.rejects(nature(sakoa.c,'edit',{id,stamp:pet.stamp,profile,token:(await nature(sakoa.c)).token}));
 await doPet(mj,'edit',{id,stamp:pet.stamp,profile:{...profile,name:'Brun'}});
 await doPet(p.c,'deploy',{id});
 const deployed=(await read()).pets[0];
 assert(deployed.deployed);
 const rev=await scalar(root,'(select revision::text from combat_versions where campaign_id=$1)',campaign);
 const board=await scalar(mj,'board_read($1,$2)',campaign,session);
 const pawn=board.enemies.find(a=>a.id===id);
 const move=c=>scalar(c,"board_edit($1,'pet_move',$2,$3,$4,$5)",campaign,board.id,board.revision,{id,stamp:pawn.stamp,x:250,y:150},session);
 await assert.rejects(move(sakoa.c));
 await move(p.c);
 const enemy=await scalar(mj,"combat_reinforcement($1,$2,'enemy',$3)",session,rev,{name:'Cible',maximum:15,attack:50,formula:'1D6',reduction:0,camera:{board:board.id,x:700,y:800}});
 const usage=()=>scalar(root,'(select sum(usage_count) from character_skills where character_id=$1)',holder);
 const before=await usage();
 for(const actor of [mj,p.c]){
  const r=await doPet(actor,'attack',{id,enemy});
  assert.equal(r.roll.threshold,88);
 }
 for(const a of (await run('select * from attacks where enemy=$1',enemy)).rows){
  if(a.status==='pending')await scalar(mj,"attack_action($1,$2,'validate',$3)",session,uuid(),{fight:a.fight,id:a.id,version:a.version,values:{}});
 }
 assert.equal(await usage(),before);
 // Le MJ cible une instance visible, jamais un modèle ou un animal au refuge.
 const projection=c=>scalar(c,'combat_read($1)',session);
 const {fight,companions}=await projection(mj);
 assert.equal(companions.find(x=>x.id===id).skills.dodge,29);
 assert.equal((await projection(sakoa.c)).companions,undefined);
 assert.equal((await projection(p.c)).animals.filter(x=>x.id===id&&x.permanent).length,1);
 await assert.rejects(doPet(p.c,'deploy',{id}));
 const attacker=uuid();
 await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes) values($1,$2,$3,'Guet',100,100,100,'7',0,true,'')",attacker,campaign,fight);
 const act=(cmd,d,req=uuid())=>scalar(mj,'attack_action($1,$2,$3,$4)',session,req,cmd,{fight,...d});
 const strike=async(unavoidable=false)=>{
  for(let i=0;i<12;i++){
   await act('monster',{enemy:attacker,targets:[id],unavoidable});
   const a=(await projection(mj)).attacks[0];
   if(a.status!=='miss')return a;
  }
  assert.fail('Aucun jet réussi');
 };
 const a=await strike();
 assert.equal(a.targets[0].roll.threshold,29);
 assert.equal(a.targets[0].reduction,3);
 if(a.status==='pending')await act('cancel',{id:a.id,version:a.version});
 const hit=await strike(true);
 assert.equal(hit.targets[0].proposed,4);
 const stamp=companions.find(x=>x.id===id).stamp;
 const kill={holder,id,stamp,confirm:id};
 await assert.rejects(nature(mj,'pet_kill',kill),/attaque visant/);
 const decision={id:hit.id,version:hit.version,values:{[id]:5}},requestId=uuid();
 await act('validate',decision,requestId);
 await act('validate',decision,requestId);
 assert.equal((await read()).pets[0].hp,9);
 assert.equal(await usage(),before);
 await assert.rejects(doPet(mj,'recall',{id,stamp:deployed.stamp}));
 await doPet(mj,'recall',{id,stamp:(await read()).pets[0].stamp});
 assert(!(await read()).pets[0].deployed);
 await assert.rejects(act('monster',{enemy:attacker,targets:[id]}));
 await doPet(mj,'deploy',{id});
 assert.equal((await read()).pets[0].hp,9);
 await doPet(p.c,'recall',{id,stamp:(await read()).pets[0].stamp});
 const request=await scalar(root,"(select gen_random_uuid())");
 await run("insert into dc_nature.requests(id,hero,game,info) values($1,$2,$3,$4)",request,holder,session,{power:6,title:'Adoption'});
 await nature(mj,'accept',{id:request,profile},null);
 await doPet(mj,'assign',{profile});
 await assert.rejects(doPet(mj,'assign',{profile}));
 const second=(await read()).pets.find(x=>x.id!==id);
 await doPet(p.c,'deploy',{id:second.id});
 for(let i=0;i<12;i++){
  await act('monster',{enemy:attacker,targets:[second.id],unavoidable:true});
  const fatal=(await projection(mj)).attacks[0];
  if(fatal.status==='miss')continue;
  await act('validate',{id:fatal.id,version:fatal.version,values:{[second.id]:99}});
  break;
 }
 const fallen=(await read()).pets.find(x=>x.id===second.id);
 assert.equal(fallen.hp,0);assert(!fallen.deployed);
 await assert.rejects(doPet(p.c,'deploy',{id:second.id}));
 await scalar(mj,'end_game_session($1)',session);
 const look={id,stamp:(await nature(p.c,'read',{},null)).pets.find(x=>x.id===id).stamp,portrait:pet.portrait,name:'Brume',attack:100};
 await nature(p.c,'appearance',{...look,token:(await nature(p.c,'read',{},null)).token},null);
 const saved=(await nature(p.c,'read',{},null)).pets.find(x=>x.id===id);
 assert.equal(saved.hp,9);assert.equal(saved.attack,88);assert.equal(saved.name,'Brume');
 const next=await scalar(mj,"open_game_session($1,'Retour')",campaign);
 await scalar(p.c,'join_game_session($1)',next);
 await nature(p.c,'deploy',{id,token:(await nature(p.c,'read',{},next)).token},next);
 const outside=await scalar(p.c,'combat_read($1)',next);
 assert(!outside.active);assert.equal(outside.animals.find(x=>x.id===id).hp,9);
 const getPet=async()=> (await scalar(mj,'combat_read($1)',next)).companions.find(x=>x.id===id);
 const change=(c,action,pet,data)=>nature(c,action,{holder,id,stamp:pet.stamp,...data},next);
 const start=await getPet();
 await assert.rejects(change(p.c,'pet_hp',start,{delta:1}));
 await assert.rejects(change(p.c,'pet_kill',start,{confirm:id}));
 await assert.rejects(change(mj,'pet_hp',start,{delta:2}));
 await change(mj,'pet_hp',start,{delta:-1});
 await assert.rejects(change(mj,'pet_hp',start,{delta:-1}));
 const injured=await getPet();assert.equal(injured.hp,8);
 await change(mj,'pet_hp',injured,{delta:1});
 const recovered=await getPet();assert.equal(recovered.hp,9);
 await assert.rejects(change(mj,'pet_kill',recovered,{}));
 await change(mj,'pet_kill',recovered,{confirm:id});
 assert.equal(await getPet(),undefined);
 assert.equal((await nature(p.c,'read',{},next)).pets.length,2);
 assert(!(await scalar(mj,'board_read($1,$2)',campaign,next)).enemies.some(x=>x.id===id));
 await assert.rejects(change(mj,'pet_kill',recovered,{confirm:id}));
 console.log('PASS PV, autorisations, double clic, attaque en attente et suppression');
 await scalar(mj,'end_game_session($1)',next);
 await migrate('revoquer-pedro');
 assert(!(await nature(p.c,'read',{},null))?.owner);
 assert.equal(await scalar(root,"(select count(*)::int from character_skills where character_id=$1 and skill_key in ('tracking','unarmed_combat','pickpocketing') and value=42)",holder),3);
 assert((await nature(sakoa.c,'read',{},null)).owner);
 console.log('PASS arbres privés, attribution, édition, combat, rappel, demande, limite, personnalisation et révocation');
}
