// Exécuter uniquement sur les fixtures locales après Atelier 41.
export async function test({run,campaign,uuid,assert,sql}){
 const snapshot=async()=>JSON.stringify((await run(`
   select (select jsonb_agg(t order by tile) from dc_trade.templates t) as catalogue,
          (select jsonb_agg(i order by id) from public.character_inventory i) as sacs,
          (select jsonb_agg(m order by id) from dc_trade.merchants m) as boutiques,
          (select jsonb_agg(r order by campaign,ref) from dc_trade.ratings r) as notes`)).rows);
 const rows=async id=>(await run("select * from combat_enemies where campaign_id=$1 order by portrait,id",id)).rows;
 const other=(await run("select id from campaigns where id<>$1 limit 1",campaign)).rows[0].id;
 const clone=uuid();
 await run("update combat_enemies set notes='MJ' where campaign_id=$1 and portrait='assets/pnj/09.webp'",other);
 await run("insert into combat_enemies select (jsonb_populate_record(null::combat_enemies,to_jsonb(e)||jsonb_build_object('id',$2::uuid))).* from combat_enemies e where campaign_id=$1 and portrait='assets/pnj/20.webp'",other,clone);
 const prior=await rows(campaign),saved=await snapshot(),custom=await rows(other);
 await run(sql);
 assert.equal(await snapshot(),saved);
 const after=await rows(campaign),modified=await rows(other);
 for(const row of custom.filter(i=>i.id===clone||i.notes==='MJ'))assert.deepEqual(row,modified.find(i=>i.id===row.id));
 assert.equal(after.length,prior.length);
 const stats=i=>[i.formula,i.evasion,i.reduction];
 const changes=after.filter((e,k)=>String(stats(e))!==String(stats(prior[k])));
 assert.equal(changes.length,18);
 for(const item of changes)await run("select damage_dice($1,true,1)",item.formula);
 const fresh=uuid();
 await run("insert into campaigns(id,name,owner_id,invite_code) select $1,'Test',owner_id,'ABCDEFGHIJKN' from campaigns where id=$2",fresh,campaign);
 const gallery=items=>items.filter(i=>i.portrait?.startsWith('assets/pnj/')).map(stats);
 assert.deepEqual(gallery(await rows(fresh)),gallery(after));
 assert.equal((await run('select dc_trade.adjust_gallery($1) n',campaign)).rows[0].n,0);
 console.log('PASS existing, fresh, customization, copies, items, formulas, repeat');
}
