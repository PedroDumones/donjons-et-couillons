// Base isolée après plateau59.sql, quatre PJ présents avec leur pion sur le tableau actif.
export async function test({mj,players,campaign,board,session,assert,scalar,uuid}){
  const read=c=>scalar(c,'board_read($1,$2)',campaign,session);
  const old=await read(mj);
  const send=(c,d)=>scalar(c,'board_gesture($1,$2,$3,$4,$5)',campaign,session,board,old.revision,d);
  const draw={stroke:{type:'pen',id:uuid(),x:1,y:2,w:3,h:4,points:[[0,0],[1,1]]},tiles:{},pixels:old.pixels};
  const moves=await Promise.all(players.map(async({c},i)=>{
    const a=(await read(c)).scene.items.find(o=>o.mine);
    return {id:a.id,x:350+100*i,y:50,fromX:a.x,fromY:a.y};
  }));
  await Promise.all([send(mj,draw),...players.map(({c},i)=>send(c,moves[i]))]);
  const after=await read(mj);
  assert.equal(after.revision,old.revision+1+moves.length);
  assert.equal(after.scene.items.filter(o=>o.id===draw.stroke.id).length,1);
  for(const move of moves){
    const token=after.scene.items.find(o=>o.id===move.id);
    assert.deepEqual([token.x,token.y],[move.x,move.y]);
  }
  const live=(c,known)=>scalar(c,'board_live_read($1,$2,$3,null,null,$4)',campaign,session,board,known);
  const full=await live(mj,{});
  assert.ok(full.decor);
  const delta=await live(mj,{decor:full.decor});
  assert.equal(delta.scene.items,undefined);
  assert.equal(delta.heroes.length,after.scene.items.filter(o=>o.type==='hero').length);
  const pj=players[0].c;
  const filtered=await live(pj,{decor:full.decor});
  assert.equal(filtered.decor,undefined);
  assert.equal(filtered.heroes,undefined);
  assert.ok(await scalar(pj,"board_live_member($1)",'dc-board:'+session));
  assert.equal(await scalar(pj,"board_live_member($1)",'dc-board:'+uuid()),false);
  assert.equal((await send(mj,draw)).replay,true);
  assert.equal((await send(pj,moves[0])).replay,true);
  await assert.rejects(send(pj,moves[1]),/inaccessible/);
  await assert.rejects(send(pj,{...moves[0],x:15}),/déjà déplacé/);
  await assert.rejects(send(pj,draw),/interdit/);
  assert.equal((await read(mj)).revision,after.revision);
  assert.equal((await read(pj)).scene.items.some(o=>o.id===draw.stroke.id),false);
  console.log('PASS gestes simultanés, relecture, confidentialité et conflits');
}
