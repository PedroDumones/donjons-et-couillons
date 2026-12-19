// Exécuter avec node appearance.mjs. Aucune connexion au jeu.
import assert from 'node:assert/strict';
globalThis.window={};
await import('./spell-zones.js');
const {covers}=window.SpellZones;
for(const half of [Math.PI, Math.PI/4]){
  const area={x:0,y:0,dir:0,radius:100,half};
  const normal={x:150,y:0,w:80};
  const large={...normal,w:120};
  assert(!covers(area,normal));
  assert(covers(area,large));
  assert(!covers(area,large,()=>false));
  assert(!covers(area,{...large,x:161}));
}
