// Banc éphémère à quatre joueurs après registre.sql, esquive.sql et synchronisation.sql. Ne jamais utiliser des données réelles.
export async function test({session:game,campaign,players,root,users,mj,connect,assert,scalar,uuid,run}){
 const [{hero,c,weapon},sakoa,monk,other]=players;
 const call=(who,cmd,d,id=uuid())=>scalar(who,'register_action($1,$2,$3)',cmd,id,{game,...d});
 const bag=async (action='read',args={},who=mj)=>scalar(who,'inventory_action($1,$2,$3)',hero,action,args);
 const change=async(action,args)=>bag(action,{revision:(await bag()).revision,...args});
 let inv=await bag();
 const gift={catalog:inv.catalog[0].id,revision:inv.revision};
 await assert.rejects(bag('give',gift,c));
 await bag('give',gift);await assert.rejects(bag('give',gift));
 await change('custom',{spec:{name:'Cape',category:'armor',quantity:1,damage_reduction:7,dodge_bonus:4}});
 inv=await bag();
 const id=inv.items.find(x=>x.name==='Cape').id;
 await bag('equip',{revision:inv.revision,id,slot:'armor'},c);
 const rd=()=>scalar(root,'physical_defence($1)',hero);
 const before=await rd();
 await change('quantity',{id,quantity:3});await change('quantity',{id,quantity:1});
 assert.equal((await bag()).items.find(x=>x.id===id).damage_reduction,7);
 await change('quantity',{id,quantity:0});
 assert.equal(await rd(),before-7);
 assert(!(await bag()).gear.some(x=>x.inventory_id===id));
 console.log('PASS inventaire, garde de révision, quantité, déséquipement');
 const edit=(field,delta,who=mj,req=uuid())=>call(who,'skill',{hero,key:'endurance',field,delta},req);
 await assert.rejects(edit('value',-1,c));
 const active=()=>scalar(root,"(select active from character_talents where character_id=$1 and talent_id='endurance_95_7')",hero);
 const token=uuid();await edit('value',-1,mj,token);await edit('value',-1,mj,token);
 assert.equal(await active(),false);
 await run("update character_skills set usage_count=9 where character_id=$1 and skill_key='endurance'",hero);
 assert.deepEqual(await edit('usage',1),{value:95,usage_count:0});assert(await active());
 assert.equal((await edit('usage',-1)).value,95);
 const twin=await connect(users[0]);
 await Promise.all([edit('value',1),edit('value',1,twin)]);
 assert.equal((await edit('usage',1)).value,97);
 await run("update character_skills set value=100,usage_count=9 where character_id=$1 and skill_key='endurance'",hero);
 assert.deepEqual(await edit('usage',1),{value:100,usage_count:0});
 await run("update character_skills set value=0 where character_id=$1 and skill_key='endurance'",hero);
 assert.equal((await edit('value',-1)).value,0);
 await run("update character_skills set value=94 where character_id=$1 and skill_key='endurance'",hero);await edit('value',1);
 const usage=h=>scalar(root,"(select usage_count from character_skills where character_id=$1 and skill_key='dodge')",h);
 for(const who of [c,mj]){
   for(const sides of [4,6,8,12,20,100]){
     const key=uuid(),r=await call(who,'die',{sides},key);
     assert(r.free&&!('success'in r)&&!('die'in r));
     const v=Number(r.text.split(': ')[1]);assert(v>=1&&v<=sides);
     assert.deepEqual(await call(who,'die',{sides},key),r);
   }
   await assert.rejects(call(who,'die',{sides:10}));
 }
 assert.equal(await usage(hero),0);
 console.log('PASS seuils, talents, concurrence, plafonds, dés libres');
 const read=()=>scalar(mj,'combat_read($1)',game);
 const {fight,automatic}=await read();assert(automatic);
 const light=key=>scalar(mj,'combat_read($1,$2)',game,'fight:'+key);
 const initial=await light('');
 assert(!('models' in initial || 'history' in initial));
 assert.equal(await light(initial.sync_key),null);
 assert('models' in await read());
 const player=await scalar(c,'combat_read($1,$2)',game,'fight:');
 assert(!('models' in player || 'attacks' in player));
 const enemy=uuid();
 await run("insert into combat_enemies(id,campaign_id,fight,name,maximum,hp,attack,formula,reduction,visible,notes,evasion) values($1,$2,$3,'Guet',500,500,100,'1D6',3,true,'',100)",enemy,campaign,fight);
 const attack=(who,act,d,req=uuid())=>scalar(who,'attack_action($1,$2,$3,$4)',game,req,act,{fight,...d});
 const monster=async(d={})=>{
   for(let i=0;i<10;i++){
     await attack(mj,'monster',{enemy,targets:[hero,other.hero],...d});
     const a=(await read()).attacks[0];if(['pending','resolved'].includes(a.status))return a;
   }assert.fail();
 };
 await run("update character_skills set value=0 where character_id=$1 and skill_key='dodge'",other.hero);
 await run("update characters set hp_current=0 where id=$1",sakoa.hero);
 const a=await monster({targets:[hero,other.hero,sakoa.hero]});
 assert((await light(initial.sync_key)).attacks.some(x=>x.id===a.id));
 const t=a.targets.find(x=>x.target===hero);
 assert.equal(t.roll.threshold,100);
 assert.equal(a.targets.find(x=>x.target===other.hero).dodge,'failed');
 assert.equal(a.targets.find(x=>x.target===sakoa.hero).roll,null);
 assert.equal(await usage(hero),1);assert.equal(await usage(other.hero),1);
 await assert.rejects(attack(mj,'ask',{target:hero,id:a.id,version:a.version}));
 await attack(mj,'retry',{target:hero,id:a.id,version:a.version});
 assert.equal(await usage(hero),1);
 const toggle=enabled=>call(mj,'auto',{fight,enabled});
 await assert.rejects(call(c,'auto',{fight,enabled:false}));
 await toggle(false);assert.equal((await scalar(twin,'combat_read($1)',game)).automatic,false);
 const manual=await monster();await toggle(true);
 assert(manual.targets.every(x=>x.dodge==='none'));
 await attack(mj,'ask',{target:hero,id:manual.id,version:manual.version});
 await attack(c,'dodge',{target:hero,id:manual.id});
 assert.equal(await usage(hero),2);
 // Esquive intégrale puis partielle, sans seconde annonce à la validation.
 await toggle(false);
 const lookup=async id=>(await read()).attacks.find(x=>x.id===id);
 const decide=async(id,action,target=hero)=>attack(mj,action,{id,target,version:(await lookup(id)).version});
 const all=await monster({targets:[hero]});
 await decide(all.id,'ask');await decide(all.id,'avoid');
 assert.equal((await lookup(all.id)).status,'resolved');
 await assert.rejects(decide(all.id,'validate'));
 const mixed=await monster();
 await decide(mixed.id,'ask');await decide(mixed.id,'avoid');
 assert.equal((await lookup(mixed.id)).status,'pending');
 const logs=()=>scalar(root,"(select count(*) from session_events where session_id=$1 and hero=$2 and kind in ('damage','vital_detail'))",game,hero);
 const logCount=await logs();
 await attack(mj,'validate',{id:mixed.id,version:(await lookup(mixed.id)).version,values:{[other.hero]:0,[hero]:12}});
 assert.equal(await logs(),logCount);
 assert.equal((await lookup(mixed.id)).targets.find(x=>x.target===hero).applied,0);
 await toggle(true);
 console.log('PASS esquive totale, partielle, absence de double validation et de double journal');
 assert((await monster({unavoidable:true})).targets.every(x=>x.dodge==='waived'));
 await call(mj,'exception',{hero,fight});
 await attack(c,'strike',{enemy,weapon});
 assert.equal((await read()).attacks[0].defence_mode,'never');
 await run('insert into combat_weapon values($1,$2) on conflict(hero) do update set weapon=excluded.weapon',hero,weapon);
 const mode=(await scalar(c,'combat_read($1)',game)).weapons.find(w=>w.id===weapon).modes.find(m=>m.hits===4).id;
 await attack(c,'strike',{enemy,weapon,mode});
 const hits=(await read()).attacks.slice(0,4).filter(x=>x.status!=='miss');
 assert(hits.length&&hits.every(x=>x.targets[0].roll));
 assert(hits.every(x=>x.status===(x.targets[0].dodge==='passed'?'resolved':'pending')));
 await toggle(false); await attack(c,'strike',{enemy,weapon});await toggle(true);
 await assert.rejects(change('quantity',{id:weapon,quantity:0}));
 console.log('PASS physique, relance, manuelle, exception, séries et protection de l’arme');
 const version=async id=>scalar(root,'(select version from magic_orders where id=$1)',id);
 const cast=async(skip=false)=>{
   const id=uuid();
   await run("insert into magic_orders(id,game,hero,school,description,battle,phase,shape,targets) values($1,$2,$3,'elemental_magic','Foudre',$4,'base','burst',$5)",id,game,other.hero,fight,[enemy,hero]);
   const data={id,amount:8,unavoidable:skip,version:await version(id)};
   const base=()=>scalar(mj,"magic_action($1,$2,'base',$3)",game,uuid(),data);
   await base();await assert.rejects(base());
   return (await run('select * from spell_effects where spell=$1',id)).rows;
 };
 const effects=await cast();assert.equal(effects.length,2);
 assert(effects.every(x=>x.dodge==='passed'?x.applied===0:x.applied===null));
 assert.equal(await scalar(root,'(select phase from magic_orders where id=$1)',effects[0].spell),effects.every(x=>x.dodge==='passed')?'done':'effects');
 assert(effects.every(x=>x.roll));assert.equal(await usage(hero),3);
 assert((await cast(true)).every(x=>x.dodge==='waived'&&!x.roll));
 assert.equal(await usage(hero),3);
 const board=()=>scalar(mj,'board_read($1,$2)',campaign,game);
 assert((await board()).grey.length);
 await run('update characters set hp_current=12 where id=$1',sakoa.hero);
 assert.equal((await board()).grey.length,0);
 await run("delete from character_equipment where character_id=$1",monk.hero);
 await run("update character_skills set value=65 where skill_key='dodge' and character_id=$1",monk.hero);
 const dawn=()=>scalar(monk.c,'dawn_book($1,$2)',campaign,game);
 await scalar(mj,"dawn_book($1,$2,'vow',$3)",campaign,game,{token:(await dawn()).token,fight});
 const seed=async(client,limit)=>{
   for(let j=0;j<100;j++){
     await scalar(client,'setseed($1)',j/100);
     if((await scalar(client,'random()'))<limit&&(await scalar(client,'random()'))<limit&&(await scalar(client,'random()'))<limit){
       await scalar(client,'setseed($1)',j/100);return;
     }
   }
 };
 const nature=async(cmd='read',d={})=>scalar(sakoa.c,'nature_action($1,$2,$3,$4)',campaign,cmd,d,game);
 await nature('choose',{token:(await nature()).token,model:1});
 await seed(sakoa.c,.8);
 await nature('cast',{power:22,model:1,token:(await nature()).token});
 assert.equal((await nature()).active,1);
 const current=await scalar(c,'personal_form($1)',hero);
 await run('update characters set hp_current=1 where id=$1',hero);
 await scalar(c,"personal_form($1,'activate',$2)",hero,{game,token:current.token});
 const first=await monster({targets:[monk.hero,hero,sakoa.hero]});
 const threshold=h=>first.targets.find(t=>t.target===h).roll.threshold;
 assert.equal(threshold(hero),10);assert.equal(threshold(monk.hero),85);
 const form=(await scalar(sakoa.c,'vital_state($1)',campaign))[0].form;
 assert.equal(threshold(sakoa.hero),Math.min(100,form.values.dexterity+(form.bonus.dodge||0)));
 assert.equal(await usage(hero),3);assert.equal(await usage(sakoa.hero),0);
 for(let i=0;i<15&&!(await dawn()).counter.length;i++){
   const again=await monster({targets:[monk.hero]});
   assert.equal(again.targets[0].roll.threshold,75);
 }
 assert((await dawn()).counter.includes(enemy));
 assert(await scalar(root,"exists(select from session_events where payload->>'style'='dodge' and payload->>'avoided'='true')"));
 console.log('PASS Serment, riposte, Rage, Nature, PV effectifs et pion');
 await run('update combat_enemies set hp=0 where id=$1',enemy);
 assert(!(await scalar(c,'combat_read($1)',game)).enemies.some(x=>x.id===enemy));
 await run('update combat_enemies set hp=5 where id=$1',enemy);
 assert(!(await read()).enemies.find(x=>x.id===enemy).visible);
 await run('update combat_enemies set visible=true where id=$1',enemy);
 assert((await read()).enemies.find(x=>x.id===enemy).visible);
 console.log('PASS zone magique et masquage persistant');
 if(await scalar(root,"to_regprocedure('dc_register.draw_notice(uuid,uuid,text,jsonb)') is not null")){
   const seen=who=>scalar(who,"exists(select from session_events where payload->>'label'='Guet · Esquive')");
   assert(await seen(mj));
   for(const p of players)assert(!(await seen(p.c)));
   console.log('PASS esquive adverse privée y compris pour le joueur attaquant')
 }
}
