import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const window = {};
for (const file of ['board-art.js','spell-zones.js']) {
  runInNewContext(readFileSync(new URL(file,import.meta.url),'utf8'), {window});
}
const {BoardArt, SpellZones} = window;
const original = Object.freeze({type:'hero', id:'a', x:30, y:90, w:80, h:80, portrait:'a.png'});
const state = new Map([['a',{percent:150,portrait:'b.png'}]]);
const pawn = BoardArt.projectPawn(original,state);
assert.deepEqual([pawn.id,pawn.x,pawn.y,pawn.w,pawn.h,pawn.portrait],['a',30,90,120,120,'b.png']);
for (const half of [Math.PI, Math.PI/6]) {
  const edge = {x:-40,y:90,radius:10,dir:0,half};
  assert.equal(SpellZones.covers(edge,original),false);
  assert.equal(SpellZones.covers(edge,pawn),true);
  assert.equal(SpellZones.covers(edge,pawn,()=>false),false);
  assert.equal(SpellZones.covers({...edge,x:-41},pawn),false);
}
assert.equal(BoardArt.projectPawn({...original,id:'b'},state).w,80);
assert.equal(BoardArt.projectPawn({...original,type:'token'},state).w,80);
assert.equal(BoardArt.projectPawn(original,new Map()),original);
