// Fixture PostgreSQL du bestiaire, combat en cours.
export async function test({session,campaign,players,mj,assert,scalar,run}){
 const [,other,,owner]=players,holder=owner.hero;
 const call=(c,act='read',d={})=>scalar(c,'nature_action($1,$2,$3,$4)',campaign,act,{holder,...d},session);
 const fight=(await scalar(mj,'combat_read($1)',session)).fight;
 await run('update dc_nature.druid set called=true where hero=$1',holder);
 const {id}=(await run(`insert into dc_nature.pet(hero,fight,wild_game,info)
  select $1,$2,$3,info||'{"hp":3}'::jsonb from dc_nature.models where i=2 returning id`,holder,fight,session)).rows[0];
 const recall=(c,s)=>scalar(c,'recall_wild_pet($1,$2,$3,$4,$5,$6)',campaign,session,holder,id,s.pets.find(a=>a.id===id).stamp,s.token);
 const act=async(c,action)=>{const s=await call(c);return call(c,action,{token:s.token,id,stamp:s.pets.find(a=>a.id===id).stamp})};
 const check=async count=>{
  for(const c of [mj,owner.c,other.c]){
   const board=await scalar(c,'board_read($1,$2)',campaign,session);
   assert.equal(board.enemies.filter(a=>a.id===id).length,count);
  }
  const combat=await scalar(owner.c,'combat_read($1)',session);
  assert.equal(combat.animals.filter(a=>a.id===id&&a.wild).length,count);
  const s=await call(owner.c);
  assert(s.called);
  assert.equal(s.pets.find(a=>a.id===id&&a.wild).hp,3);
 };
 await act(owner.c,'deploy');
 const s=await call(owner.c);
 await assert.rejects(recall(other.c,s));
 await check(1);
 for(const actor of [mj,owner.c]){
  const before=await call(actor);
  await recall(actor,before);
  await assert.rejects(recall(actor,before));
  await check(0);
  await act(owner.c,'deploy');
  await check(1);
 }
 console.log('PASS faune, MJ, propriétaire, tiers, PV, compteur, pion et combat');
}
