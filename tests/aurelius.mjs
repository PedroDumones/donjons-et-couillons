// Base locale après la migration privée 43.
export async function test({mj,players,campaign,board,assert,scalar,run,uuid,sql}){
 const library=(user,action='list',data={})=>scalar(user,'npc_library($1,$2,$3)',campaign,action,{...data,board});
 const before=await library(mj);
 await run(sql);
 const after=await library(mj);
 assert.equal(after.items.length,before.items.length+1);
 const e=after.items.find(x=>x.portrait==='assets/pnj/49.webp');
 assert(e && !e.details.ally && e.maximum===e.hp);
 await run('select damage_dice($1,true,1)',e.formula);
 await assert.rejects(library(players[1].c));
 await library(mj,'place',{id:e.id,stamp:e.stamp,x:0,y:0});
 await run("update combat_enemies set notes='Personnalisé' where id=$1",e.id);
 await run(sql);
 const rows=(await library(mj)).items.filter(i=>i.portrait===e.portrait);
 assert.equal(rows.length,2);
 assert(rows.some(t=>t.stage===board&&t.id!==e.id));
 assert(rows.some(t=>t.id===e.id&&t.notes==='Personnalisé'));
 const fresh=uuid();
 await run("insert into campaigns(id,name,owner_id,invite_code) select $1,'Test',owner_id,'ABCDEFGHIJKN' from campaigns where id=$2",fresh,campaign);
 const score=await scalar(mj,"gm_balance($1,'npc')",fresh);
 assert.equal(Object.keys(score).length,49);
 console.log('PASS Aurelius');
}
