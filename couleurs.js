// Les éléments HTML suivent les variables CSS. Le canvas utilise directement le code hexadécimal.
const HeroColors=(()=>{
 const palette=[
  ['Bleu','#78B5F4'],['Vert','#83CF9B'],['Violet','#C39AEF'],['Orange','#E9AC69'],
  ['Rouge','#E57373'],['Turquoise','#55D6C2'],['Rose','#EC91BE'],['Jaune','#E5D66D'],
  ['Indigo','#9295F5'],['Gris argent','#BFC5CE']
 ];
 const overrides=new Map();
 const valid=rank=>Number.isSafeInteger(rank)&&rank>0;
 const fallback=rank=>palette[rank-1]?.[1]||'hsl('+((rank*137.508)%360)+' 82% 76%)';
 const canvas=rank=>valid(rank)?overrides.get(rank)||fallback(rank):null;
 const css=rank=>valid(rank)?'var(--hero-slot-'+rank+', '+fallback(rank)+')':null;
 function apply(rows){
  const style=document.documentElement.style;
  for(const rank of overrides.keys())style.removeProperty('--hero-slot-'+rank);
  overrides.clear();
  for(const {rank,shade} of rows){
   if(!valid(rank))continue;
   const color=palette[shade-1]?.[1]||'hsl('+((rank*137.508)%360)+' 82% 76%)';
   overrides.set(rank,color);
   style.setProperty('--hero-slot-'+rank,color);
  }
  window.dispatchEvent(new Event('hero-colors'));
 }
 let cleanup,rosterChanged;
 function stop(){cleanup?.();cleanup=rosterChanged=null;apply([])}
 function mount(cid,home,mj){
  stop();
  const box=dcNode('section','dashboard-panel color-picker'),preview=dcNode('strong'),choices=dcNode('div','color-choices'),status=dcNode('small');
  status.setAttribute('role','status');
  box.append(dcNode('h3','','Ma couleur'),preview,choices,status);
  box.hidden=true;
  if(!mj&&home)home.querySelector('.dashboard-stats').after(box);
  let rows=[],busy=false,closed=false,epoch=0,queued=false,reading=false;
  function render(pending){
   const me=rows.find(r=>r.mine);
   box.hidden=!me;
   if(!me)return;
   function show(i){
    const option=palette[i-1];
    preview.textContent=me.name+(option?' · '+option[0]:'');
    preview.style.color=option?.[1]||canvas(me.rank);
   }
   show(pending||me.shade);
   choices.replaceChildren(...palette.map(([label,color],index)=>{
    const shade=index+1;
    const taken=rows.some(r=>!r.mine&&r.shade===shade);
    const b=dcButton(shade===me.shade?'✓':taken?'×':'',()=>{if(shade!==me.shade)sync(shade)});
    b.className='color-choice';
    b.style.backgroundColor=color;
    b.title=label+(taken?' · déjà utilisée':'');
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-pressed',String(shade===me.shade));
    b.disabled=taken||busy;
    b.onmouseenter=b.onfocus=()=>{if(!b.disabled)show(shade)};
    b.onmouseleave=b.onblur=()=>show(me.shade);
    return b;
   }));
  }
  async function sync(choice=null){
   if(closed)return;
   if(busy || (reading&&!choice)){queued=true;return}
   reading=!choice;
   const ticket=++epoch;
   if(choice){
    busy=true;status.textContent='Enregistrement…';
    apply(rows.map(r=>r.mine?{...r,shade:choice}:r));
    render(choice);
   }
   try{
    const {data,error}=await db.rpc('campaign_colors',{cid,choice});
    if(error)throw error;
    if(closed||ticket!==epoch)return;
    rows=data;
    apply(rows);
    if(choice)status.textContent='Couleur enregistrée';
    if(choice)announce();
   }catch(e){
    if(closed||ticket!==epoch)return;
    apply(rows);
    status.textContent=e.message;
    if(choice)queued=true;
   }finally{
    if(!closed&&ticket===epoch){busy=reading=false;render();if(queued){queued=false;refresh()}}
   }
  }
  const refresh=()=>sync();
  let disconnected=false;
  const channel=db.channel?.('hero-colors-'+cid).on('broadcast',{event:'changed'},refresh)
   .subscribe(state=>{
     if(state!=='SUBSCRIBED'){disconnected=true;return}
     if(disconnected){disconnected=false;refresh()}
   });
  const announce=()=>channel?.send({type:'broadcast',event:'changed',payload:{}});
  rosterChanged=()=>{refresh();announce()};
  window.addEventListener('focus',refresh);
  refresh();
  cleanup=()=>{closed=true;window.removeEventListener('focus',refresh);if(channel)db.removeChannel(channel)};
 }
 return {mount,stop,canvas,css,rosterChanged:()=>rosterChanged?.()};
})();
const heroColor=HeroColors.css;
