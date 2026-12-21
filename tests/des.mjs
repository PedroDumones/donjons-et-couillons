// Exécution locale : node tests/des.mjs
import assert from 'node:assert/strict';
globalThis.window={};
await import('../dice.js');
const {parse}=window.Dice2D;
for(const s of [4,6,8,10,12,20]){
 assert.deepEqual(parse({formula:'1D'+s,dice:[s]}),[[s,String(s),'D'+s]]);
}
for(const [v,a,b] of [[1,'00','1'],[10,'10','0'],[100,'00','0'],[99,'90','9']]){
 assert.deepEqual(parse({formula:'1D100',dice:[v]}),[[10,a,'Dizaines'],[10,b,'Unités']]);
}
assert.deepEqual(parse({formula:'2D10',dice:[10,4]}).map(d=>d[1]),['10','4']);
assert.equal(parse({formula:'6D8',dice:[1,5,7,8,3,1]}).length,6);
assert.deepEqual(parse({formula:'(2D6+3 + 2) × 2 + 1D8',dice:[3,5,7]}).map(d=>d[0]),[6,6,8]);
assert.equal(parse({formula:'2D6',total:7}),undefined);
assert.equal(parse({formula:'2D6',dice:[3]}),undefined);
assert.equal(parse({formula:'1D4',dice:[5]}),undefined);
console.log('OK · formats et valeurs individuelles');
