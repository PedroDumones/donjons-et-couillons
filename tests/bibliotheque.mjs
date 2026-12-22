// Fixture PostgreSQL de session, tableau actif et combat ouvert.
export async function test({session,campaign,board,players,mj,assert,scalar,run,uuid}){
 const player=players[0].c;
 const api=(act,data={},client=mj)=>scalar(client,'npc_library($1,$2,$3)',campaign,act,{board,...data});
 const read=()=>scalar(player,'board_read($1,$2)',campaign,session);
 const combat=()=>scalar(mj,'combat_read($1)',session);
 const command=async action=>scalar(mj,'combat_action($1,$2,$3,$4)',session,(await combat()).revision,action,{});
 await assert.rejects(api('list',{},player));
 await assert.rejects(api('save',{name:'Interdit'},player));
 assert.equal((await api('list')).categories.length,5);
 await command('end');
 const cat=(await api('category',{name:'Garde'})).categories.find(c=>c.name==='Garde');
 await api('category',{id:cat.id,name:'Gardes'});
 const model=(await api('save',{name:'Sentinelle',category:cat.id,notes:'confidentiel',maximum:15,attack:100,formula:'2',color:'#abcdef'})).items.find(i=>i.name==='Sentinelle');
 await api('place',{...model,x:80,y:40});
 const copies=(await api('place',{...model,x:180,y:40})).items.filter(i=>i.stage);
 assert.equal(copies.length,2);
 const [a,b]=copies;
 await api('save',{...a,name:'Garde A',hp:12,notes:'confidentiel'});
 const instances=(await api('uncategorize',{id:cat.id})).items;
 assert.equal(instances.find(i=>i.id===model.id).name,'Sentinelle');
 assert.equal(instances.find(i=>i.id===b.id).hp,15);
 assert.equal(instances.find(i=>i.id===b.id).category,null);
 const doc=await read();
 assert(!JSON.stringify(doc).includes('confidentiel'));
 assert.equal(doc.enemies.find(i=>i.id===b.id).color,'#abcdef');
 await run("update boards set scene=jsonb_set(scene,'{fog}','true') where id=$1",board);
 assert(!(await read()).enemies.some(i=>i.id===b.id));
 await run("update boards set scene=jsonb_set(scene,'{fog}','false') where id=$1",board);
 await command('start');
 for(const i of instances.filter(i=>i.stage))await api('join',{...i,session,ally:i.id===a.id});
 const fight=(await combat()).fight;
 const act=(action,data)=>scalar(mj,'attack_action($1,$2,$3,$4)',session,uuid(),action,{fight,...data});
 let hit;
 for(let i=0;i<10&&!hit;i++){
  await act('monster',{enemy:a.id,targets:[b.id],unavoidable:true});
  hit=(await combat()).attacks.find(t=>t.status==='pending');
 }
 assert(hit);
 await act('validate',{id:hit.id,version:hit.version,values:{[b.id]:2}});
 assert.equal((await combat()).enemies.find(i=>i.id===b.id).hp,13);
 assert.equal((await read()).enemies.filter(i=>i.id===a.id).length,1);
 await assert.rejects(api('remove',model));
 const raw=await scalar(player,'combat_read($1)',session);
 assert(!JSON.stringify(raw).includes('confidentiel'));
 assert(raw.enemies.find(i=>i.id===a.id).ally);
 await scalar(mj,"combat_action($1,$2,'spawn',$3)",session,(await combat()).revision,{id:model.id});
 const reinforcement=(await combat()).enemies.find(v=>v.id!==a.id && v.id!==b.id);
 assert.equal(reinforcement.details.color,'#abcdef');
 assert(!reinforcement.visible);
 await api('remove',instances.find(i=>i.id===model.id));
 assert.equal((await combat()).enemies.length,3);
 console.log('PASS bibliothèque');
}
