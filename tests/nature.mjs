// PostgreSQL local isolé, campagne de test déjà en session et combat.
export async function test({session,campaign,players,root,mj,assert,scalar,uuid,run,connect,users}){
 const {hero,c}=players[1],other=players[0].c;
 const rpc=(client=c,act='read',d={})=>scalar(client,'nature_action($1,$2,$3,$4)',campaign,act,d,session);
 const act=async(a,d)=>rpc(c,a,{token:(await rpc()).token,...d});
 const cast=async(power,model=1,success=true,data={})=>{
   for(let i=0;i<1000;i++){
     await scalar(c,'setseed($1)',i/1000);
     if((await scalar(c,'random()')<0.95)===success){await scalar(c,'setseed($1)',i/1000);break}
   }
   const result=await act('cast',{power,model,...data});
   assert.equal(result.roll.success,success)
 };
 const requests=async()=> (await scalar(mj,'hero_reviews($1)',campaign)).find(x=>x.id===hero).pending.filter(x=>x.kind==='nature');
 const approve=async()=>{
   const [q]=await requests(); assert(q);
   const payload={id:q.id,profile:q.profile};
   await rpc(mj,'accept',payload);
   await assert.rejects(rpc(mj,'accept',payload));
 };
 const rest=()=>scalar(mj,"vital_action($1,$2,'group')",campaign,uuid());
 assert.equal((await rpc(other)).powers.length,21);
 assert.equal((await rpc(other)).token,undefined);
 await assert.rejects(rpc(other,'choose',{token:(await rpc()).token,model:1}));
 await assert.rejects(other.query('select * from dc_nature.druid'));
 for(const lvl of [49,60,65,75,80,90,95]){
   await run("update character_skills set value=$1 where character_id=$2 and skill_key='tracking'",lvl,hero);
   const state=await rpc();
   assert.equal(state.slots,[65,80,95].filter(v=>v<=lvl).length);
   assert.equal(state.limit,[60,75,90].filter(v=>v<=lvl).length);
 }
 const t=(await rpc()).token;
 const second=await connect(users[2]);
 const parallel=await Promise.allSettled([c,second].map(client=>rpc(client,'choose',{token:t,model:1})));
 assert.equal(parallel.filter(x=>x.status==='fulfilled').length,1);
 await assert.rejects(rpc(c,'choose',{model:2,token:t}));
 await assert.rejects(act('choose',{model:1}));
 for(const model of [2,7])await act('choose',{model});
 await assert.rejects(act('choose',{model:4}));
 await cast(22,1,false);
 assert.equal((await rpc()).mp,7);
 await cast(22);
 assert.equal((await rpc(await connect(users[2]))).active,1);
 assert.equal(await scalar(root,'physical_defence($1)',hero),3);
 const vit=await scalar(c,'vital_state($1)',campaign);
 assert.equal(vit[0].form.values.strength,90);
 const hit=await scalar(c,"table_action($1,$2,'roll',null,'unarmed_combat')",session,uuid());
 assert.equal(hit.threshold,100);
 assert.equal(await scalar(root,"(select usage_count from character_skills where character_id=$1 and skill_key='unarmed_combat')",hero),0);
 assert.equal((await scalar(c,'combat_read($1)',session)).weapons[0].formula,'2D8');
 await assert.rejects(act('cast',{power:8}));
 assert.equal(await scalar(root,"(select skill_name from character_skills where character_id=$1 and skill_key='tracking')",hero),'Nature');
 await act('return');
 assert.equal(await scalar(root,'(select hp_current from characters where id=$1)',hero),12);
 await cast(22,2);
 await scalar(root,'dc_forms.set_hp($1,0)',hero);
 assert.equal((await rpc()).active,null);
 assert.equal(await scalar(root,'(select hp_current from characters where id=$1)',hero),0);
 await assert.rejects(act('cast',{power:22,model:1}));
 await rest(); assert.equal((await rpc()).used,0);
 console.log('PASS seuils, droits, formes, reconnexion, PV et repos');
 for(let i=0;i<3;i++){await cast(6);await approve()}
 await assert.rejects(act('cast',{power:6,model:1}));
 const pet=(await rpc()).pets[0];
 await act('deploy',{id:pet.id});
 const board=await scalar(c,'board_read($1,$2)',campaign,session);
 const pawn=board.enemies.find(p=>p.pet);
 const fid=(await rpc()).combat;
 const enemy=await scalar(root,'(select gen_random_uuid())');
 await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes) values($1,$2,$3,'Cible',100,100,60,'1D6',12,true,'')",enemy,campaign,fid);
 const count=()=>scalar(root,"(select usage_count from character_skills where character_id=$1 and skill_key='unarmed_combat')",hero);
 const before=await count();
 await act('attack',{id:pet.id,enemy});
 assert.equal(await count(),before);
 const attack=(await run('select * from attacks where enemy=$1',enemy)).rows[0];
 assert(attack);
 if(attack.status==='pending')await scalar(mj,"attack_action($1,$2,'validate',$3)",session,uuid(),{fight:fid,id:attack.id,version:attack.version,values:{}});
 await rest();
 await cast(12,1,true,{targets:[enemy]});
 const amount=(await requests())[0].amount;
 const health=()=>scalar(root,'(select hp from combat_enemies where id=$1)',enemy);
 const e0=await health();
 await approve();assert.equal(await health(),e0-amount);
 await cast(16,1,true,{targets:[enemy]});await approve();
 const z=(await rpc(mj)).roots[0];await rpc(mj,"release",z);await assert.rejects(rpc(mj,"release",z));
 await cast(14,1,true,{targets:[hero]});await approve();
 assert.equal(await scalar(root,'physical_defence($1)',hero),3);
 await rpc(mj,'turn',{id:hero,turns:3});
 await cast(18,1,true,{targets:[hero]});await approve();
 const mal=await scalar(other,'personal_form($1)',players[0].hero);
 assert.equal(mal.title,'Rage de Malphite');
 console.log('PASS attaque compagnon, dégâts sans RD, protection, soin et accès Rage');
 assert(pawn);
 await assert.rejects(scalar(other,"board_edit($1,'pet_move',$2,$3,$4,$5)",campaign,board.id,board.revision,{...pawn,x:250,y:150},session));
 assert.equal((await scalar(other,'board_read($1,$2)',campaign,session)).enemies.find(p=>p.pet).stamp,null);
 await scalar(c,"board_edit($1,'pet_move',$2,$3,$4,$5)",campaign,board.id,board.revision,{...pawn,x:250,y:150},session);
 await rest();
 await cast(8);await approve();
 await rest();
 await cast(17);await approve();
 const guardian=(await rpc()).pets.find(p=>p.guardian);
 assert.equal(guardian.attack,75);
 await rpc(mj,'edit',{...guardian,profile:{hp:0}});
 assert.equal((await rpc()).pets.length,3);
 await cast(17);await approve();
 assert.equal((await rpc()).pets.length,4);
 await rest();
 await cast(22,7);
 const j=await scalar(c,"table_action($1,$2,'roll',null,'acrobatics',null,'Sauter')",session,uuid());
 assert.equal(j.threshold,95);assert.equal(j.skill,'Sauter');
 const perm=await scalar(c,'personal_form($1)',hero);
 assert.equal(perm.steps,12);
 const shared=await scalar(mj,'company_profiles($1)',campaign);
 assert.equal(shared.find(x=>x.id===hero).steps,12);
 const reread=await scalar(c,'board_read($1,$2)',campaign,session);
 assert(Object.values(reread.skins).some(x=>x.w===120));
 const r0=await scalar(other,'personal_form($1)',players[0].hero);
 await run('update characters set hp_current=1 where id=$1',players[0].hero);
 await scalar(other,"personal_form($1,'activate',$2)",players[0].hero,{token:r0.token,game:session});
 assert.equal((await scalar(other,'personal_form($1)',players[0].hero)).active,true);
 await run('update combats set ended_at=now() where session_id=$1',session);
 assert.equal((await rpc()).pets.length,3);
 assert.equal((await rpc()).active,7);assert.equal((await scalar(other,"personal_form($1)",players[0].hero)).active,false);
 console.log('PASS approbations, limites, déploiement, mouvement, remède, gardien');
}
