export async function test({mj,players,campaign,session,run,scalar,uuid,assert}){
 const {hero,c}=players[1];
 const items=(await scalar(mj,"gm_balance($1,'gear')",campaign)).items.filter(i=>i.spec.category==='potion');
 assert.equal(items.length,23);
 assert.equal(items.filter(i=>i.tile>=224).length,15);
 assert(!(await scalar(c,'equipment_book($1)',campaign)).some(i=>i.tile>=224));
 const shopAction=(db,act,d={})=>scalar(db,'trade_action($1,$2,$3,$4)',campaign,act,{request:uuid(),...d},session);
 await shopAction(mj,'save',{doc:{name:'Apothicaire',items}});
 const [merchant]=await shopAction(mj,'library');
 await shopAction(mj,'open',merchant);
 await scalar(c,'table_heartbeat($1,$2)',session,uuid());
 const {shop}=await shopAction(c,'pulse');
 await run('update characters set gold=1000,hp_current=hp_max-1,mp_current=mp_max-1 where id=$1',hero);
 const bag=(action='read',args={})=>scalar(c,'inventory_action($1,$2,$3)',hero,action,args);
 const target=await scalar(mj,'md5($1::text||$1::text)',hero);
 for(const [tile,expected] of [[224,'+1 PV'],[229,'+1 PM'],[238,'MJ']]){
  await scalar(mj,'equipment_book($1,$2,true)',campaign,[tile]);
  const view=await shopAction(c,'view',{shop});
  const sku=view.doc.items.findIndex(i=>i.tile===tile);
  assert(sku>=0);
  await shopAction(c,'buy',{shop,sku,qty:1,edition:view.edition});
  const {revision,items:owned}=await bag();
  const id=owned.find(i=>i.relic?.tile===tile).id;
  const result=await bag('consume',{id,target,revision});
  assert(result.message.includes(expected),result.message);
  assert(!(await bag()).items.some(i=>i.id===id));
 }
 assert(await scalar(mj,'(select hp_current=hp_max and mp_current=mp_max from characters where id=$1)',hero));
 console.log('PASS 23 potions, visibilité, achats, PV et PM plafonnés, effet MJ, consommation');
}
