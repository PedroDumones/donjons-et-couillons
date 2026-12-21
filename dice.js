// Les seules données de jeu consommées sont les valeurs reçues. Le défilement est déterministe.
window.Dice2D=(()=>{
 const shapes={
  4:['50,4 97,89 3,89','50,22 82,81 18,81'],
  6:['50,3 96,19 96,79 50,97 4,79 4,19','19,22 81,22 81,84 19,84'],
  8:['50,2 94,28 94,72 50,98 6,72 6,28','50,13 88,71 12,71'],
  10:['50,2 93,31 86,74 50,98 14,74 7,31','50,10 80,58 50,82 20,58'],
  12:['50,2 79,11 97,35 96,65 79,89 50,98 21,89 4,65 3,35 21,11','50,16 86,42 72,82 28,82 14,42'],
  20:['50,2 93,26 93,74 50,98 7,74 7,26','50,16 84,73 16,73']
 };
 const facets={
  4:'M50 4V22M3 89L18 81M97 89L82 81',
  6:'M4 19L19 22M96 19L81 22M4 79L19 84M96 79L81 84M50 3L19 22M50 97L81 84',
  8:'M50 2V13M6 28L50 13L94 28L88 71L50 98L12 71L6 28',
  10:'M50 2V10M7 31L50 10L93 31L80 58L86 74L50 82L14 74L20 58L7 31M50 82V98',
  12:'M50 2V16M3 35L14 42M97 35L86 42M21 89L28 82M79 89L72 82',
  20:'M7 26L50 16L93 26L84 73L50 98L16 73L7 26M7 26L50 2L93 26M7 74L28 51L7 26M93 74L72 51L93 26M28 51L50 2L72 51'
 };
 const el=(cls,text='')=>{const s=document.createElement('span');s.className=cls;s.textContent=text;return s};
 let uid=0;
 function icon(s){
   if(s===100){const pair=el('dd-pair');pair.append(icon(10),icon(10));return pair}
   const [outline,face]=shapes[s]||['50,3 83,17 97,50 83,83 50,97 17,83 3,50 17,17','50,11 77,23 89,50 77,77 50,89 23,77 11,50 23,23'],id='bronze'+(++uid);
   const item=el('dd-icon');
   item.innerHTML='<svg aria-hidden="true" viewBox="0 0 100 100"><defs><linearGradient id="'+id+'" x2=".42" y2="1"><stop stop-color="#b88750"/><stop offset=".31" stop-color="#523222"/><stop offset=".67" stop-color="#21130f"/><stop offset="1" stop-color="#754926"/></linearGradient></defs><g stroke="#d6a559" stroke-width="1.5" stroke-linejoin="round" fill="url(#'+id+')"><polygon stroke-width="3" points="'+outline+'"/><path d="'+(facets[s]||'')+'"/><polygon points="'+face+'" stroke="#ffe29a"/><polygon transform="translate(4 4) scale(.92)" points="'+face+'" fill="#170c0888" stroke="#997143" stroke-width=".8"/></g></svg>';
   return item;
 }
 function parse(p){
   if(!Array.isArray(p?.dice)||!p.dice.length)return;
   const sides=[];
   for(const [,n,s] of String(p.formula).matchAll(/(\d*)d(\d+)/gi)){
     if(+(n||1)>p.dice.length)return;
     for(let i=0;i<+(n||1);i++)sides.push(+s);
   }
   if(sides.length!==p.dice.length)return;
   const pieces=[];
   for(const [i,v] of p.dice.entries()){
     const s=sides[i];
     if(!Number.isInteger(v)||v<1||v>s)return;
     if(s===100)pieces.push([10,String(Math.floor(v%100/10)*10).padStart(2,'0'),'Dizaines'],[10,String(v%10),'Unités']);
     else pieces.push([s,String(v),'D'+s]);
   }
   return pieces;
 }
 function show(host,p,label,done){
   const parts=parse(p);
   if(!parts){done();return ()=>{}}
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const step=reduced?0:Math.min(95,470/Math.max(1,parts.length-1));
   const card=el('dd-card'),grid=el('dd-grid');
   card.append(el('dd-title',label),grid);
   const block=parts.length>12;
   if(parts.length>6)grid.classList.add('dd-many');
   const start=performance.now();
   const cells=parts.slice(0,12).map(([s,v,l],i)=>{
     const unit=el('dd-unit'),die=icon(s),number=el('dd-face');
     if(v.length>2)number.style.fontSize='20%';
     die.append(number);unit.append(die,el('dd-label',l));
     const delay=step*i;
     die.style.setProperty('--delay',delay+'ms');
     die.style.setProperty('--spin',(i%2?-1:1)*(360+60*(i%4))+'deg');
     if(!block||i<12)grid.append(unit);
     return {s,v,l,number,delay};
   });
   host.replaceChildren(card);
   let raf;
   function frame(now){
     const t=now-start;
     for(const [i,c] of cells.entries()){
       const age=t-c.delay;
       if(age<0)continue;
       if(reduced||age>=950){
         if(!c.number.classList.contains('dd-final')){
           c.number.textContent=c.v;c.number.classList.add('dd-final');
           if(reduced||age>=1450)c.number.style.animation='none';
         }
       }else{
         const k=(Math.floor(age/73)*7+i*3+1)%c.s;
         const fake=String(c.l==='Dizaines'?k*10:c.l==='Unités'?k:k+1);
         c.number.textContent=c.l==='Dizaines'?fake.padStart(2,'0'):fake;
       }
     }
     if(!reduced&&t<1450+step*(Math.min(12,parts.length)-1)){raf=requestAnimationFrame(frame);return}
     if(block)grid.replaceChildren(el('dd-values',p.formula+' · ['+p.dice.join(', ')+']'));
     const extra=String(p.formula).replace(/\d*d\d+/ig,'').trim();
     const fixed=extra.match(/[+-]\s*\d+/g);
     if(fixed && !/[×*]/.test(extra))card.append(el('dd-mod',fixed.join('  ')));
     else if(extra.replace(/[+ ()]/g,''))card.append(el('dd-mod',p.formula));
     else if(!p.result && !block && parts.length>1 && !p.bonus)card.append(el('dd-mod',p.formula));
     else if(p.bonus)card.append(el('dd-mod',(p.bonus>0?'+':'')+p.bonus));
     card.append(el('dd-total',p.result||'Total · '+p.total));
     done();
   }
   raf=requestAnimationFrame(frame);
   return ()=>{cancelAnimationFrame(raf);card.remove()};
 }
 let player,afterRead;
 function bind(fn,read){
   player=fn;afterRead=read;
   return ()=>{if(player===fn)player=afterRead=null};
 }
 function later(callback){if(afterRead)afterRead(callback);else callback()}
 function local(draw,label,done){
   if(player)return player(draw,label,done);
   const host=el('roll-notice');
   (document.querySelector('dialog[open]')||document.body).append(host);
   show(host,draw,label,()=>{done?.();setTimeout(()=>host.remove(),1250)});
 }
 return {parse,show,icon,bind,local,later};
})();
