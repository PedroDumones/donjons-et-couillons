// Exécuter sur le banc PostgreSQL éphémère, après tests/registre.mjs.
export async function test({mj,players,session,campaign,root,assert,scalar}){
 const [other,,,{hero,c}]=players;
 const updates=(who,known)=>scalar(who,'table_updates($1,$2,$3)',session,campaign,known);
 const watch={vitals:null,magic:null,party:null};
 for(const who of [mj,c,other.c]){
   const snapshot=await updates(who,watch);
   assert.deepEqual(snapshot.magic.data,await scalar(who,'magic_read($1)',session));
   assert.deepEqual(snapshot.vitals.data,await scalar(who,'vital_state($1)',campaign));
   assert.deepEqual(snapshot.party.data,await scalar(who,"(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from table_companions($1) t)",session));
   const known=Object.fromEntries(Object.entries(snapshot).map(([k,v])=>[k,v.stamp]));
   assert.deepEqual(await updates(who,known),{});
   assert.deepEqual(await updates(who,{...known,magic:null}),{magic:snapshot.magic});
 }
 const bag=(action,args={})=>scalar(c,'inventory_action($1,$2,$3)',hero,action,args);
 const requests=who=>scalar(who,'pending_bags($1)',[hero]);
 await bag('save',{revision:(await bag('read')).revision,spec:{name:'Cape test',category:'armor',quantity:1,damage_reduction:1}});
 const original=await bag('read');
 assert(original.requests.length);
 assert.deepEqual((await requests(mj))[hero],{master:true,revision:original.revision,requests:original.requests});
 for(const p of players)assert.deepEqual(await requests(p.c),{});
 assert.equal(await scalar(root,"has_function_privilege('anon','public.table_updates(uuid,uuid,jsonb)','execute')"),false);
 console.log('PASS projections, différences, demandes du MJ et isolation des quatre joueurs');
}
