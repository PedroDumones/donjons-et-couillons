// Banc isolé après Nature et avant Aurore. SQL déjà lié au personnage fictif.
export async function installation(run,sql,assert){
 const source=(await run("select pg_get_functiondef('public.attack_action(uuid,uuid,text,jsonb)'::regprocedure) as src")).rows[0].src;
 const anchor='a.weapon:=w.label;';
 assert(source.includes(anchor));
 for(const fragment of ['a.weapon:=trim(w.label);',anchor+' '+anchor]){
   await run(source.replace(anchor,fragment));
   await assert.rejects(run(sql),/Version incompatible : attack_action.*a.weapon/);
   await run('rollback');
   assert.equal((await run("select to_regnamespace('dc_dawn') as schema")).rows[0].schema,null);
 }
 await run(source.replace(anchor,'a.weapon := w.label ;').replaceAll('\n','\r\n'));
 await run(sql);
 console.log('PASS installation, CRLF, espaces, refus des fragments absents ou ambigus et rollback');
}
