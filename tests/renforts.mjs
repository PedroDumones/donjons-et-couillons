// Base éphémère après le scénario registre, avec un combat et un tableau actifs.
export async function test({session,campaign,players,root,mj,assert,scalar}){
 const rev=()=>scalar(root,'(select revision::text from combat_versions where campaign_id=$1)',campaign);
 const board=await scalar(mj,'board_read($1,$2)',campaign,session);
 const data={name:'Renfort',maximum:15,attack:50,formula:'1D6',reduction:0,camera:{board:board.id,x:700,y:800}};
 const add=(c,r,action,d)=>scalar(c,'combat_reinforcement($1,$2,$3,$4)',session,r,action,d);
 const version=await rev();
 await assert.rejects(add(players[0].c,version,'enemy',data));
 const id=await add(mj,version,'enemy',data);
 await assert.rejects(add(mj,version,'enemy',data));
 await assert.rejects(add(mj,await rev(),'enemy',{...data,id}));
 await scalar(mj,"combat_action($1,$2,'model',$3)",session,await rev(),data);
 const model=await scalar(root,"(select id from combat_enemies where campaign_id=$1 and fight is null and name='Renfort')",campaign);
 const ids=[id];
 for(let i=0;i<5;i++){
   const r=await rev(),t=performance.now();
   ids.push(await add(mj,r,'spawn',{id:model,camera:data.camera}));
   console.log('placement ms',Math.round(performance.now()-t));
 }
 assert.equal(new Set(ids).size,6);
 for(const who of [mj,players[0].c]){
   const b=await scalar(who,'board_read($1,$2,$3,$4,$5)',campaign,session,board.id,board.revision,board.pixels);
   assert(b.unchanged);
   for(const key of ids)assert.equal(b.enemies.filter(e=>e.id===key).length,1);
 }
 assert.equal(await scalar(root,"(select count(*)::int from session_events where session_id=$1 and payload->>'text' like 'Renfort% rejoint le combat.')",session),6);
 await root.query("update boards set scene=jsonb_set(scene,'{fog}','true') where id=$1",[board.id]);
 const masked=await scalar(players[0].c,'board_read($1,$2)',campaign,session);
 assert(!masked.enemies.some(e=>ids.includes(e.id)));
 console.log('PASS renforts et brouillard');
}
