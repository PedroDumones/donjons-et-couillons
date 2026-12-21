// PostgreSQL local, quatre joueurs actifs et un MJ.
export async function test({mj,players,campaign,scalar,assert,uuid,root,run}){
 const colors=(c,n=null,cid=campaign)=>scalar(c,'campaign_colors($1,$2)',cid,n);
 const [a,b]=players.map(p=>p.c);
 await run('delete from dc_colors.choices where hero=$1',players[3].hero);
 await run('update characters set status=status where id=$1',players[3].hero);
 const initial=await colors(mj);
 assert.deepEqual(initial.map(r=>r.shade),[1,2,3,4]);
 assert(initial.every(r=>!r.mine));
 await assert.rejects(colors(mj,5));
 await assert.rejects(colors(a,6,uuid()));
 await assert.rejects(colors(a,11));
 await assert.rejects(a.query('select * from dc_colors.choices'));
 const results=await Promise.allSettled([colors(a,8),colors(b,8)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const first=results[0].status==='fulfilled'?a:b;
 assert.equal((await colors(first)).find(r=>r.mine).shade,8);
 assert.equal((await colors(mj)).filter(r=>r.shade===8).length,1);
 await colors(first,10);
 await colors(first===a?b:a,8);
 const after=await colors(mj);
 assert.equal(new Set(after.map(r=>r.shade)).size,4);
 for(const {c} of players)assert.deepEqual((await colors(c)).map(r=>r.shade),after.map(r=>r.shade));
 console.log('PASS rôles, isolation, concurrence, réattribution, cohérence MJ + 4 joueurs');
}
