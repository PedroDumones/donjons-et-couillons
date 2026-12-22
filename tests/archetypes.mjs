// Base locale après bibliotheque.sql, avec MJ, joueur, tableau actif et modèles existants.
export async function test({mj,players,campaign,board,session,assert,scalar,migrate}){
 const library=(action='list',data={})=>scalar(mj,'npc_library($1,$2,$3)',campaign,action,{...data,board});
 const before=await library();
 await migrate('archetypes');
 const first=await library();
 const added=first.items.filter(e=>!before.items.some(x=>x.id===e.id));
 assert.equal(added.length,40);
 assert.equal(added.filter(e=>e.details.ally).length,20);
 assert.equal(new Set(added.map(e=>e.category)).size,9);
 assert.equal(new Set(added.map(e=>e.portrait)).size,40);
 for(const e of added){
  assert.match(e.portrait,/^assets\/pnj\/(0[1-9]|[1-3][0-9]|40)\.webp$/);
  assert.equal(e.hp,e.maximum);
  assert.equal(e.details.description.split('.').length,3);
 }
 const rat=added.find(e=>e.name==='Rat géant');
 const key={id:rat.id,stamp:rat.stamp};
 await library('place',{...key,x:0,y:0});
 await library('save',{...rat,...rat.details,name:'Moustache',maximum:7});
 await migrate('archetypes');
 const after=await library();
 assert.equal(after.items.length,before.items.length+41);
 for(const old of before.items)assert.deepEqual(after.items.find(e=>e.id===old.id),old);
 assert.equal(after.items.find(e=>e.id===rat.id).name,'Moustache');
 const token=after.items.find(e=>e.stage===board&&e.portrait===rat.portrait);
 assert.equal(token.hp,3);
 const client=players[0].c;
 await assert.rejects(scalar(client,'seed_npc_gallery($1)',campaign));
 await assert.rejects(scalar(client,'npc_library($1)',campaign));
 const doc=await scalar(client,'board_read($1,$2)',campaign,session);
 const visible=doc.enemies.find(e=>e.id===token.id);
 assert.equal(visible.portrait,rat.portrait);
 for(const field of ['hp','maximum','notes','details','attack','formula','reduction','evasion'])assert(!(field in visible));
 console.log('PASS 40 modèles, réimport, permissions, instances');
}
