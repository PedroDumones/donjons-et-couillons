// Un seul registre MJ pour le tableau de bord, les pions et le combat.
window.NpcLibrary = (() => {
  function node(tag, text='', cls='') {
    const n=document.createElement(tag);
    n.className=cls;
    n.textContent=text;
    return n;
  }
  async function rpc(campaign,action,values) {
    const {data,error}=await db.rpc('npc_library',{p_campaign:campaign,p_action:action,p_data:values});
    if(error) throw error;
    return data;
  }
  // Garde la même clé lors d'une réponse perdue, y compris après actualisation.
  const unconfirmed=new Map();
  async function place(campaign,values){
    const key=['dc.place',campaign,values.board,values.id].join('.');
    let command=unconfirmed.get(key);
    try{command ||= sessionStorage.getItem(key);}catch{}
    command ||= crypto.randomUUID();
    unconfirmed.set(key,command);
    try{sessionStorage.setItem(key,command);}catch{}
    const result=await db.rpc('npc_place_once',{
      p_campaign:campaign,p_command:command,p_data:values
    }).abortSignal(AbortSignal.timeout(15000));
    if(!result.error||result.error.code&&result.status>=400&&result.status<500){
      unconfirmed.delete(key);
      try{sessionStorage.removeItem(key);}catch{}
    }
    if(result.error)throw result.error;
    return result.data;
  }
  function open(campaign,{view,session,changed,spawn,instance,boardPending,host=document.body}={}) {
    const dialog=node('dialog','','npc-book');
    const header=node('header'), status=node('div','','npc-status'), body=node('section');
    let power,state, busy=false, query='', filter='', placed=false, scroll=0;
    let board=view?.()?.board;
    function boardPhase(){
      if(boardPending?.()||board||!view?.()?.board||!dialog.open)return;
      board=view().board;
      if(state&&body.querySelector('.npc-cards'))task(()=>update('list'),'board');
    }
    if(boardPending)host.addEventListener('dc-board-phase',boardPhase);
    const key=e=>({id:e.id,stamp:e.stamp});
    status.setAttribute('role','status');
    const pending=[],keys=new Set(),portraits=new Map();
    let placedDirty=false;
    async function task(fn,key) {
      if(busy&&(!key||keys.has(key)))return;
      if(key)keys.add(key);
      pending.push({fn,key});
      if(busy)return;
      busy=true;
      dialog.setAttribute('aria-busy','true');
      try{
        while(pending.length&&dialog.open){
          const job=pending.shift();
          status.textContent=job.key?'Enregistrement…':'Chargement…';
          await job.fn();
          keys.delete(job.key);
          if(status.textContent==='Chargement…')status.textContent='';
        }
      }catch(error){
        status.textContent=error.message+(pending.length?' · Commandes suivantes annulées.':'');
      }finally{
        pending.length=0;keys.clear();busy=false;
        if(placedDirty){placedDirty=false;changed?.('place');}
        dialog.removeAttribute('aria-busy');
      }
    }
    function button(text,fn,key) {
      const b=node('button',text);
      b.type='button';
      b.onclick=async()=>{
        if(key){
          if(keys.has(key))return;
          b.setAttribute('aria-busy','true');
        }
        try{await task(fn,key);}finally{b.removeAttribute('aria-busy');}
      };
      return b;
    }
    header.append(node('h2','♞ Bibliothèque de personnages'),button('Fermer',()=>dialog.close()));
    dialog.append(header,status,body);
    const nearby=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(!isIntersecting||!target.isConnected)continue;
        nearby.unobserve(target);
        target.loadPortrait();
      }
    },{rootMargin:'240px'});
    dialog.onclose=()=>{
      nearby.disconnect();
      portraits.clear();
      host.removeEventListener('dc-board-phase',boardPhase);
      dialog.remove();
    };
    host.append(dialog);
    dialog.showModal();
    async function update(action,values={},msg='Enregistré') {
      const payload={...values,board};
      state=action==='place'?await place(campaign,payload):await rpc(campaign,action,payload);
      if(action==='list'&&payload.board!==board)return update('list');
      if(action!=='list'){
        if(action==='place')placedDirty=true;
        else changed?.(action);
        status.textContent=msg;
      }
      if(!power||!['place','join','category','uncategorize','remove'].includes(action))power=await GmPower(campaign,'npc');
      if(instance && action==='save')return dialog.close();
      list();
    }
    function categories(all=false){
      const select=node('select');
      select.setAttribute('aria-label','Catégorie');
      if(all)select.add(new Option('Toutes les catégories',''));
      select.add(new Option('Sans catégorie',all?'none':''));
      for(const c of state.categories)select.add(new Option(c.name,c.id));
      return select;
    }
    function list(){
      const tools=node('div','','npc-tools'), cards=node('div','','npc-cards');
      const search=node('input'), select=categories(true);
      search.type='search'; search.placeholder='Rechercher un nom…'; search.value=query;
      select.value=filter;
      const ranked=power.controls(tools,draw);
      function draw(){
        nearby.disconnect();
        cards.replaceChildren();
        const category=state.categories.find(c=>c.id===filter);
        rename.disabled=remove.disabled=!category;
        for(const e of ranked(state.items)){
          if(!!e.stage!==placed || (filter && (e.category||'none')!==filter) ||
             !e.name.toLowerCase().includes(query.toLowerCase().trim()))continue;
          const card=node('article'), id=node('div','','npc-id'), actions=node('div','','npc-tools');
          const picture=e.portrait?node('img'):node('span',e.details.symbol||'♞');
          if(e.details.asset && !e.portrait){
            picture.loadPortrait=()=>portrait(e).then(src=>{
              if(!picture.isConnected)return;
              const img=node('img');img.alt='';img.src=src;picture.replaceWith(img);
            }).catch(()=>{picture.title='Portrait indisponible';});
            nearby.observe(picture);
          }
          if(e.portrait){picture.src=e.portrait;picture.alt='';picture.loading='lazy';}
          if(e.details.color)card.style.borderLeftColor=e.details.color;
          const label=node('div');
          label.append(node('strong',e.name),node('small',state.categories.find(c=>c.id===e.category)?.name||'Sans catégorie'));
          id.append(picture,label);
          card.append(id,power.gauge(e));
          if(!e.details.blank?.includes('maximum'))card.append(node('small',
            (placed?e.hp+' / ':'')+e.maximum+' PV · '+e.attack+' % · '+e.formula+' · RD '+e.reduction));
          if(e.details.description)card.append(node('p',e.details.description));
          const ready=!e.details.blank?.some(k=>['maximum','attack','formula'].includes(k));
          if(board && !placed)actions.append(button('Placer au centre',async()=>{
            const pos=view();
            if(pos?.board!==board)throw Error('Tableau modifié, rouvrez la bibliothèque.');
            const image=await portrait(e);
            if(!dialog.isConnected||!dialog.open||view()?.board!==board)throw Error('Tableau modifié.');
            await update('place',{...key(e),...pos,portrait:image},'Placement confirmé');
          },'place:'+e.id));
          if(state.active && ready){
            if(placed && session)for(const ally of [true,false])actions.append(button(ally?'Rejoindre · Allié':'Rejoindre · Ennemi',
              ()=>update('join',{...key(e),session,ally},'Personnage intégré au combat')));
            if(!placed && spawn)for(const reveal of [false,true])actions.append(button(reveal?'Ajouter révélé':'Ajouter caché',async()=>{
              if(reveal&&(boardPending?.()||board!==view?.()?.board))
                throw Error('Tableau en chargement ou modifié. Rouvrez la bibliothèque.');
              const image=await portrait(e);
              if(!dialog.isConnected||!dialog.open||reveal&&view?.()?.board!==board)throw Error('Tableau modifié.');
              status.textContent=await spawn({id:e.id,portrait:image},reveal);
            },'spawn:'+e.id));
          }
          actions.append(button('Modifier',()=>edit(e)));
          if(!placed)actions.append(button('Dupliquer',()=>edit(e,true)));
          actions.append(button(placed?'Retirer':'Supprimer',()=>{
            if(confirm((placed?'Retirer ce pion':'Supprimer ce modèle sans retirer ses pions')+' · '+e.name+' ?'))
              return update('remove',key(e),'Supprimé');
          }));
          card.append(actions);cards.append(card);
        }
        if(!cards.childElementCount)cards.append(node('p',placed?'Aucun pion correspondant.':'Aucune fiche correspondante.'));
      }
      const changeCategory=c=>{
        const name=prompt('Nom de la catégorie',c?.name||'')?.trim();
        if(name)return update('category',{id:c?.id,name});
      };
      const rename=button('Renommer',()=>changeCategory(state.categories.find(c=>c.id===filter)));
      const remove=button('Supprimer la catégorie',()=>{
        if(!confirm('Conserver les fiches sans catégorie et supprimer cette catégorie ?'))return;
        const id=filter;filter='';
        return update('uncategorize',{id},'Catégorie supprimée');
      });
      tools.append(search,select,button('＋ Catégorie',()=>changeCategory()),rename,remove);
      const nav=node('div','','npc-tools');
      nav.append(button('＋ Créer une fiche',()=>edit({details:{},category:filter==='none'?'':filter})));
      if(board)nav.append(button(placed?'Voir les modèles':'Pions sur ce tableau',()=>{placed=!placed;scroll=0;list();}));
      nav.append(button('Actualiser',()=>update('list')));
      search.oninput=()=>{query=search.value;draw();};
      select.onchange=()=>{filter=select.value;draw();};
      body.replaceChildren(nav,tools,cards);
      draw();body.scrollTop=scroll;
      body.onscroll=()=>{scroll=body.scrollTop;};
    }
    function portrait(e){
      if(e.portrait||!e.details.asset)return Promise.resolve(e.portrait);
      const id=e.details.asset;
      if(!portraits.has(id))portraits.set(id,loadPortrait(e).catch(err=>{
        portraits.delete(id);throw err;
      }));
      return portraits.get(id);
    }
    async function loadPortrait(e){
      if(e.portrait || !e.details.asset)return e.portrait;
      const {data,error}=await db.from('board_assets').select('image').eq('campaign_id',campaign).eq('id',e.details.asset).single();
      if(error)throw error;
      const image=await BoardArt.decode(data.image);
      const canvas=document.createElement('canvas'), scale=Math.min(1,160/Math.max(image.width,image.height));
      canvas.width=Math.max(1,image.width*scale);canvas.height=Math.max(1,image.height*scale);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/webp',.94);
    }
    async function edit(e,copy=false){
      let photo=await portrait(e);
      const form=node('form'), fields={}, instanceMode=e.stage||e.fight;
      function field(k,title,input=node('input'),value=e[k]??e.details[k]){
        const label=node('label',title);
        if(value!=null && !e.details.blank?.includes(k))input.value=value;
        label.append(input);form.append(label);fields[k]=input;
        return input;
      }
      const name=field('name','Nom',node('input'),copy?e.name.slice(0,110)+' (copie)':e.name);
      name.required=true;name.maxLength=120;
      field('category','Catégorie',categories());
      const size=node('select');
      for(const [v,t] of [[50,'Petit'],[100,'Normal'],[150,'Grand'],[200,'Immense']])size.add(new Option(t,v));
      field('pawn_size','Taille du pion',size,e.pawn_size||100);
      const color=field('color','Bordure',node('input'),e.details.color||'#c5a260');
      color.type='color';
      const auto=field('auto','Couleur automatique');auto.type='checkbox';auto.checked=!e.details.color;
      color.oninput=()=>auto.checked=false;
      const ally=field('ally','Allié en combat');ally.type='checkbox';ally.checked=!!e.details.ally;
      for(const [k,t] of Object.entries({maximum:'PV maximum',...(instanceMode?{hp:'PV actuels'}:{}),mp:'PM maximum',
        attack:'Attaque (%)',formula:'Dégâts',evasion:'Esquive (%)',reduction:'RD',steps:'Déplacement (cases)'})){
        const input=field(k,t);
        if(k==='formula')input.placeholder='Ex. 2D6+1';
        else{input.type='number';input.min=k==='maximum'?1:0;input.max=['attack','evasion'].includes(k)?100:2147483647;}
        if(e.fight && ['maximum','formula','attack'].includes(k))input.required=true;
      }
      field('description','Description',node('textarea')).maxLength=8000;
      field('notes','Notes privées du MJ',node('textarea')).maxLength=4000;
      const file=node('input'), image=node('img'), label=node('label','Portrait du pion');
      file.type='file';file.accept='image/png,image/jpeg,image/webp';
      function show(){image.hidden=!photo;if(photo)image.src=photo;}
      file.onchange=()=>task(async()=>{if(file.files[0]){photo=await BoardArt.compress(file.files[0],160);show();}});
      show();
      label.append(file,image,button('Retirer le portrait',()=>{photo=null;file.value='';show();}));
      form.append(label);
      const controls=node('div','','npc-tools');
      controls.append(node('button','Enregistrer'),button('Annuler',()=>instance?dialog.close():list()));
      form.append(controls);
      form.onsubmit=event=>{
        event.preventDefault();
        task(async()=>{
          const values={...(!copy?key(e):{}),portrait:photo,symbol:e.details.symbol};
          for(const [k,input] of Object.entries(fields))
            values[k]=input.type==='checkbox'?input.checked:input.value.trim()||null;
          if(values.auto)values.color=null;
          if(!values.name)throw Error('Nom requis');
          if(!instanceMode){placed=false;if(filter && filter!==(values.category||'none'))filter='';}
          await update('save',values);
        });
      };
      body.onscroll=null;body.replaceChildren(form);body.scrollTop=0;name.focus();
    }
    task(async()=>{await update('list');if(instance)await edit(instance);});
  }
  return {open,rpc};
})();
