// Exécuter avec node movement.mjs
import assert from 'node:assert/strict';
globalThis.window = {};
await import('./movement.js');
const { distance, allowance, description } = window.Movement;
assert.equal(distance(600,0),'9 m · 6 cases');
assert.equal(distance(0,-100),'1,5 m · 1 case');
assert.equal(distance(-300,400),'7,5 m · 5 cases');
assert.equal(distance(100,100),'2,1 m · 1,4 case');
assert.equal(distance(50,0),"0,8 m · 0,5 case");
const t = {name:'Marathonien',description:'+1 déplacement.'};
assert.equal(allowance([]),6);
assert.equal(allowance([{talent_catalog:t,active:false}]),6);
assert.equal(allowance([{talent_catalog:t}]),10);
assert.equal(allowance([t]),10);
assert.equal(description(t),'+4 cases de déplacement par tour.');
assert.equal(description({...t,name:'Infatigable'}),t.description);
assert.deepEqual([-101,-100,-1,0,99,100].map(window.Movement.cellCenter),[-150,-50,-50,50,50,150]);
