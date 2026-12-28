// Base jetable après menestrels.mjs, quatre joueurs présents.
export async function test({mj,root,players,campaign,session,scalar,run,assert,uuid}){
 const {hero,c}=players[1],other=players[2];
 const act=(cmd='read',d={},p=players[1])=>scalar(p.c,'bard_action($1,$2,$3,$4)',p.hero,session,cmd,d);
 const send=async(cmd,d={})=>act(cmd,{version:(await act()).version,...d});
 const rest=()=>scalar(mj,"vital_action($1,$2,'group')",campaign,uuid());
 const bag=(client,cmd='read',args={})=>scalar(client,'inventory_action($1,$2,$3)',hero,cmd,args);
 const values=()=>scalar(root,'(select jsonb_build_array(hp_current,hp_max,mp_current,mp_max) from characters where id=$1)',hero);
 const bonus=k=>scalar(root,'dc_trade.bonus($1,$2)',hero,k);
 assert.equal(await scalar(root,"(select count(*)::int from dc_trade.templates where article#>'{spec,magic}' ? 'leadership')"),0);
 assert.ok((await act()).friends.some(x=>x.present&&x.id===other.hero));
 const prior=await act();
 const double=await Promise.allSettled([1,2].map(()=>act('give',{target:other.hero,n:1,version:prior.version})));
 assert.equal(double.filter(x=>x.status==='fulfilled').length,1);
 assert.equal((await act('read',{},other)).gifts,1);
 await rest();
 await assert.rejects(send('use',{n:2}));
 await assert.rejects(send('inspire',{n:32,target:hero}));
 // Échec puis réussite extraordinaire déterministes, uniquement dans cette base locale.
 const original=await scalar(root,"pg_get_functiondef('public.deferred_roll'::regproc)");
 try{
 for(const [n,die] of [[32,100],[38,1]]){
   await run("select pg_get_functiondef('public.deferred_roll'::regproc) src").then(({rows})=>
     run(rows[0].src.replace(/die:=[^;]+;/,'die:='+die+';')));
   const before=await act();
   const res=await send('inspire',{n,target:other.hero});
   assert.equal(res.roll.die,die);
   assert.equal((await act()).mp,before.mp-(n===32?1:2));
   assert.equal((await act()).reserve,before.reserve);
   await assert.rejects(send('inspire',{n,target:other.hero}));
   for(const p of players.filter(x=>x.hero!==hero))assert.equal((await act('read',{},p)).gifts,n===32?0:1);
 }
 }finally{await run(original)}
 await rest();
 assert.deepEqual((await act()).spent,[]);
 await run('delete from character_equipment where character_id=$1',hero);
 const base=await values();
 const id=uuid();
 const oldModel=await scalar(root,'(select article from dc_trade.templates where tile=240)');
 oldModel.spec.magic={charisma:5,spell:4,heal:2,charm:-3};
 await run('select dc_trade.check_article($1)',oldModel);
 await run("insert into character_inventory(id,character_id,name,category,quantity,hands,damage_formula,source,relic) values($1,$2,'Essai','weapon',1,2,'1D6','custom',$3)",id,hero,{effects:{hp:4,mp:3,pi:2,charisma:5,charm:2,damage:2}});
 assert.equal(await bonus('charm'),5);
 const wear=()=>run("insert into character_equipment values($1,'left_hand',$2),($1,'right_hand',$2)",hero,id);
 const ring=uuid();
 await run("insert into character_inventory(id,character_id,name,category,quantity,hands,source,relic) values($1,$2,'Bague','accessory',1,0,'custom',$3)",ring,hero,{effects:{charm:3,bluff:-2}});
 await run("insert into character_equipment values($1,'left_ring',$2)",hero,ring);
 await wear();
 assert.equal(await bonus('charm'),15);
 await run("update character_skills set value=60 where character_id=$1 and skill_key='charm'",hero);
 const profile=(await scalar(mj,'company_profiles($1)',campaign)).find(x=>x.id===hero);
 const charm=profile.skills.find(x=>x.skill_key==='charm');
 assert.equal(charm.base,60);
 assert.equal(charm.value,75);
 const check=await scalar(root,"deferred_roll($1,$2,'charm',false,'Contrôle')",session,hero);
 assert.equal(check.threshold,75);
 const standard=await scalar(c,"table_action($1,$2,'roll',null,'charm')",session,uuid());
 assert.equal(standard.threshold,75);
 assert.equal(await bonus('bluff'),8);
 await run('delete from character_equipment where inventory_id=$1',ring);
 assert.equal(await bonus('charm'),12);
 assert.equal(await bonus('leadership'),5);
 assert.equal(await scalar(root,"dc_trade.weapon($1,'1D6')",hero),'1D6+2');
 assert.deepEqual(await values(),[base[0],base[1]+4,base[2],base[3]+3]);
 assert.equal((await act()).reserve,5);
 await rest();
 assert.equal((await act()).reserve,7);
 const gift=await act('read',{},other);
 await act('give',{target:hero,n:1,version:gift.version},other);
 if(!await scalar(root,'exists(select from combats where session_id=$1 and ended_at is null)',session))
   await scalar(mj,"combat_action($1,'start','start','{}')",session);
 assert.ok(await scalar(root,'exists(select from combats where session_id=$1 and ended_at is null)',session));
 const args={id,revision:(await bag(mj)).revision};
 await assert.rejects(bag(c,'unwear',args));
 await assert.rejects(bag(other.c,'unwear',args));
 await bag(mj,'unwear',args);
 await assert.rejects(bag(mj,'unwear',args));
 assert.equal((await bag(c)).gear.length,0);
 assert.ok((await bag(c)).items.some(i=>i.id===id));
 assert.equal((await act()).reserve,5);
 assert.equal((await act()).gifts,1);
 await wear();
 assert.equal((await act()).reserve,5);
 assert.deepEqual(await values(),[base[1],base[1]+4,base[3],base[3]+3]);
 await run("update character_skills set value=49 where character_id=$1 and skill_key='leadership'",hero);
 assert.equal((await act()).rank,0);
 assert.equal((await act()).gifts,1);
 await assert.rejects(send('give',{n:1,target:other.hero}));
 await send('use',{n:1});
 assert.equal((await act()).pi,0);
}
