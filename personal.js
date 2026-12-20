// Les options et les libellés privés viennent exclusivement du serveur.
window.Personal=(()=>{
  const el=(tag,text,cls)=>dcNode(tag,cls||'',text);
  async function rpc(h,cmd='read',args={}){
    const {data,error}=await db.rpc('personal_form',{h,cmd,args});
    if(error)throw error;
    return data;
  }
  function button(label,fn,notice){
    const b=el('button',label);
    b.type='button';
    b.onclick=async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{await fn();}catch(e){notice.textContent=e.message;}finally{b.disabled=false;}
    };
    return b;
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=200;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#102621';ctx.fillRect(0,0,200,200);
  function facet(color,...points){
    ctx.fillStyle=color;ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();ctx.fill();ctx.strokeStyle='#142122';ctx.stroke();
  }
  for(const sign of [-1,1]){
    ctx.setTransform(sign,0,0,1,100,0);
    facet('#4c6360',0,188,30,110,70,108,98,133,98,196);
    facet('#91a695',40,141,56,107,82,121,96,158);
    facet('#35413e',0,160,52,119,38,172,0,200);
    facet('#859489',0,14,39,24,57,54,52,92,0,74);
    facet('#b6baa0',0,14,39,24,24,44,0,50);
    facet('#455655',0,50,24,44,58,56,12,78,0,99);
    facet('#79ffbb',10,83,42,74,30,88,16,92);
    facet('#687973',49,80,54,106,28,139,25,109);
    facet('#8b9b8a',0,102,25,109,25,135,0,153);
    facet('#435952',0,77,13,105,0,110);
  }
  const stone=canvas.toDataURL();
  const face=src=>/^assets\/nature\/a(10|[1-9])\.webp$/.test(src)||src?.startsWith('data:image/webp;base64,')?src:stone;
  function portrait(host,src){
    const img=el('img',null,'alternate-face');
    img.src=face(src);img.alt='Forme temporaire';host.replaceChildren(img);
  }
  function equipment(host,items,skin){
    const body=el('section',null,'stone-body');
    portrait(body,skin);
    for(const i of items)body.append(el('strong','✊ '+i.label+' · '+i.formula));
    host.replaceChildren(body);
  }
  function proposal(host,id,state,review,refresh){
    const key=el('select'),value=el('input'),note=el('small');
    key.setAttribute('aria-label','Paramètre');
    for(const [k,v] of Object.entries(state.params))key.add(new Option((state.labels?.[k]||k)+' · '+v,k));
    value.type='number';value.required=true;value.setAttribute('aria-label','Nouvelle valeur');
    key.onchange=()=>{value.min=state.params[key.value]+1;value.value=value.min;};
    if(review)key.value=state.key;
    key.onchange();
    if(review)value.value=state.value;
    async function send(cmd){
      if(cmd!=='deny'&&!value.reportValidity())return;
      await rpc(id,cmd,{token:state.token,key:key.value,value:value.valueAsNumber});
      await refresh();
    }
    host.append(key,value,button(review?'Accepter':'Demander une amélioration',()=>send(review?'approve':'ask'),note));
    if(review)host.append(button('Refuser',()=>send('deny'),note));
    host.append(note);
  }
  async function panel(header,id,initial){
    const box=el('details',null,'personal-panel');
    async function load(){
      const s=initial||await rpc(id);initial=null;
      if(!s||!header.isConnected)return;
      box.replaceChildren(el('summary',s.title),el('p','Niveau '+s.level+' · '+s.xp+' XP · Crédits '+s.credits),el('p',s.rule));
      for(const [k,v] of Object.entries(s.params))box.append(el('div',s.labels[k]+v));
      const photo=el('div'),note=el('p');
      portrait(photo,s.portrait);
      box.append(photo);
      if(!s.master&&!s.active){
        const upload=el('input');
        upload.type='file';upload.accept='image/jpeg,image/png,image/webp';
        upload.onchange=async()=>{
          if(!upload.files.length)return;
          upload.disabled=true;
          try{
            const image=await BoardArt.compress(upload.files[0],220);
            await rpc(id,'portrait',{image,token:s.token});
            await load();
          }catch(e){note.textContent=e.message;upload.disabled=false;}
        };
        box.append(el('div','Portrait alternatif'),upload,note);
      }
      if(s.proposal)box.append(el('p','En attente · '+s.proposal.key+' → '+s.proposal.value));
      else if(s.credits&&!s.master)proposal(box,id,s,false,load);
      header.after(box);
    }
    await load().catch(()=>{});
  }
  return {rpc,face,portrait,equipment,proposal,panel};
})();
