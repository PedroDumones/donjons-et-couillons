// Le même sac privé depuis la fiche permanente et depuis la table.
window.Inventory = (() => {
  const categories={misc:'Objet narratif',weapon:'Arme',armor:'Armure',shield:'Bouclier',accessory:'Accessoire',potion:'Consommable'};
  const groups={weapon:'Armes',armor:'Armures',shield:'Boucliers',accessory:'Accessoires',potion:'Consommables',misc:'Objets narratifs'};
  const positions={weapon:['right_hand','left_hand'],armor:['armor'],shield:['left_hand'],
    accessory:['helmet','boots','necklace','right_ring','left_ring']};
  const node=(tag,text)=>dcNode(tag,'',text);
  function button(label,fn){
    const b=node('button',label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function select(options,label){
    const s=node('select');
    s.setAttribute('aria-label',label);
    for(const [id,title] of options)s.add(new Option(title,id));
    return s;
  }
  async function rpc(hero,action,args){
    const {data:result,error}=await db.rpc('inventory_action',{
      p_hero:hero.id,p_action:action,p_data:args
    }).abortSignal(AbortSignal.timeout(15000));
    if(error)throw error;
    return result;
  }
  function summary(item){
    const {effects}=CharacterSheet.stats([],[],[]);
    return [item.name+' × '+item.quantity,categories[item.category],
      item.category==='weapon' && (item.is_bow?'Arc · ':'')+item.hands+' main(s)',effects(item),Trade.bonuses(item)].filter(Boolean).join(' · ');
  }
  function editor(content,item,proposal,request,draw,direct=false){
    const form=node('form'), fields={};
    const category=select(Object.entries(categories),'Catégorie');
    category.value=item.category||'misc';
    category.disabled=!!(proposal?.item||item.id);
    category.hidden=!item.id && !proposal && item.category==='misc';
    form.append(node('h3',proposal?'Décision du MJ':item.id?'Modifier un objet':category.hidden?'Objet narratif':'Nouvel objet'),category);
    function field(key,title,value,type='text'){
      const label=node('label',title),input=node('input');
      input.type=type;
      if(type==='number')input.min=key==='quantity'||key==='hands'?1:0;
      if(key==='hands')input.max=2;
      if(type==='checkbox')input.checked=!!value;
      else input.value=value??'';
      input.required=type==='number'||key==='name'||key==='damage_formula';
      label.append(input);
      form.append(label);
      fields[key]=input;
    }
    field('name','Nom',item.name);
    field('description','Description ou effet narratif',item.description);
    field('quantity','Quantité totale',item.quantity??1,'number');
    field('hands','Mains',item.hands||1,'number');
    field('is_bow','Arc',item.is_bow,'checkbox');
    field('damage_formula','Dégâts (ex. 1D6+2)',item.damage_formula);
    field('damage_reduction','Réduction physique',item.damage_reduction??0,'number');
    field('dodge_bonus','Bonus d’esquive (%)',item.dodge_bonus??0,'number');
    field('healing_formula','Restauration en '+Trade.resource(item)+' (vide pour un effet manuel)',item.healing_formula);
    const submit=node('button');
    submit.type='submit';
    const hint=node('small');
    category.onchange=()=>{
      const cat=category.value;
      for(const [key,input] of Object.entries(fields)){
        const hide=['hands','is_bow','damage_formula'].includes(key)?cat!=='weapon':
          key==='healing_formula'?cat!=='potion':['damage_reduction','dodge_bonus'].includes(key)&&!positions[cat];
        input.disabled=input.parentNode.hidden=hide;
      }
      submit.textContent=direct?'Attribuer':proposal?'Accepter ces valeurs':cat==='misc'?'Enregistrer':'Soumettre au MJ';
      hint.textContent=category.hidden?'Sans effet mécanique. Ajout immédiat sans validation du MJ.':item.id && cat==='weapon'?'Changer le nombre de mains déséquipe l’arme.':'';
    };
    category.onchange();
    form.onsubmit=e=>{
      e.preventDefault();
      const spec={category:category.value};
      for(const [key,input] of Object.entries(fields))if(!input.disabled)
        spec[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value;
      request(direct?'custom':proposal?'accept':'save',{spec,id:item.id,request:proposal?.id});
    };
    form.append(hint,submit,button('Retour',draw));
    content.replaceChildren(form);
    if(proposal)content.prepend(node('p','Avant · '+(proposal.previous?summary(proposal.previous):'Nouvel objet')),
      node('p','Proposition · '+summary(item)));
    const pane=content.closest('dialog,.battle-list');
    if(pane?.matches('dialog'))pane.scrollTop=0;
    else if(pane)pane.scrollTop+=content.parentNode.getBoundingClientRect().top-pane.getBoundingClientRect().top;
  }
  function reviewRow(q,master,edit,request){
    const row=node('article');
    row.append(node('small','Avant · '+(q.previous?summary(q.previous):'Nouvel objet')),
      node('strong','Après · '+summary(q.proposal)));
    if(master)row.append(button('Examiner',()=>edit(q.proposal,q)));
    row.append(button(master?'Refuser':'Retirer la demande',()=>request(master?'reject':'withdraw',{request:q.id})));
    return row;
  }

  // Les décisions restent individuelles. Une demande inchangée conserve ses champs et le focus.
  function approvals(panel,count,refresh){
    const note=node('div'), list=node('div'), rows=new Map();
    note.setAttribute('role','status');
    list.className='inventory-dialog';
    panel.append(note,list);
    let heroes=[],epoch=0,reading=false,saving=false,stopped=false;
    async function decide(entry,action,args){
      if(stopped||saving)return;
      saving=true;
      ++epoch;
      list.inert=true;
      try{
        const result=await rpc(entry.hero,action,{...args,revision:entry.revision});
        if(stopped)return;
        note.textContent=result.message;
        refresh?.();
      }catch(e){note.textContent=e.message||'Décision à vérifier.';}
      finally{
        list.inert=saving=false;
        poll();
      }
    }
    const groups=new Map();
    function add(hero,q,group){
      const box=node('div'), body=node('div');
      box.dataset.author=hero.id;
      const entry={hero,box};
      const submit=(a,args)=>decide(entry,a,args);
      const edit=()=>editor(body,q.proposal,q,submit,draw);
      const draw=()=>body.replaceChildren(reviewRow(q,true,edit,submit));
      const kind=!q.previous?'Création':q.proposal.quantity>q.previous.quantity?'Augmentation':'Amélioration';
      box.append(node('strong',kind),body);
      draw();
      group.append(box);
      rows.set(q.id,entry);
      return entry;
    }
    async function poll(){
      if(stopped||saving||reading||document.hidden||!heroes.length)return;
      const ticket=++epoch;
      reading=true;
      try{
        const {data,error}=await db.rpc('pending_bags',{p_heroes:heroes.map(h=>h.id)})
          .abortSignal(AbortSignal.timeout(10000));
        if(error)throw error;
        const results=heroes.filter(h=>data[h.id]).map(h=>[h,data[h.id]]);
        if(stopped||ticket!==epoch)return;
        const seen=new Set();
        for(const [hero,doc] of results){
          if(!doc.master||!doc.requests.length)continue;
          let group=groups.get(hero.id);
          if(!group){
            group=node('section');
            group.append(node('h3'));
            list.append(group);
            groups.set(hero.id,group);
          }
          tintHero(group,hero.journal_rank);
          group.firstChild.textContent=[hero.first_name,hero.last_name].filter(Boolean).join(' ')+' · '+doc.requests.length;
          // inventory_action trie par created. Restaurer cet ordre sans recréer les formulaires.
          let index=1;
          for(const q of doc.requests){
            seen.add(q.id);
            const entry=rows.get(q.id)||add(hero,q,group);
            if(group.children[index]!==entry.box)group.insertBefore(entry.box,group.children[index]||null);
            index++;
            entry.revision=doc.revision;
          }
        }
        for(const [id,entry] of rows)if(!seen.has(id)){
          entry.box.remove();
          rows.delete(id);
        }
        for(const [id,group] of groups)if(group.children.length===1){
          group.remove();
          groups.delete(id);
        }
        panel.dataset.empty=String(!seen.size);
        count(seen.size);
        if(note.dataset.failed){note.textContent='';delete note.dataset.failed;}
      }catch{
        if(ticket===epoch){
          note.dataset.failed='1';
          note.textContent='Lecture des demandes interrompue. Nouvelle tentative automatique.';
        }
      }finally{
        reading=false;
        if(ticket!==epoch)poll();
      }
    }
    let alternate=false;
    const timer=setInterval(()=>{
      alternate=!alternate;
      if(!alternate || panel.getClientRects().length)poll();
    },6000);
    document.addEventListener('visibilitychange',poll);
    return {
      reload:poll,
      update(next){
        if(next.map(h=>h.id).join()===heroes.map(h=>h.id).join())return;
        heroes=next;
        ++epoch;
        if(!heroes.length){rows.clear();groups.clear();list.replaceChildren();panel.dataset.empty='true';count(0);}
        else poll();
      },
      stop(){stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',poll);}
    };
  }
  function equipmentHint(cell,item){
    if(!item)return;
    const signed=n=>Number(n)>0?'+'+n:n;
    const art=ItemArt(item);
    if(art){
      if(cell.firstElementChild?.tagName==='SPAN')cell.firstElementChild.replaceWith(art);
      else cell.prepend(art);
    }
    const lines=[item.name,
      item.damage_formula && 'Dégâts · '+item.damage_formula,
      Number(item.damage_reduction) && 'Réduction · '+signed(item.damage_reduction),
      Number(item.dodge_bonus) && 'Esquive · '+signed(item.dodge_bonus)+' %',
      item.healing_formula && item.healing_formula+' '+Trade.resource(item),
      item.description].filter(Boolean);
    const tip=document.createElement('div');
    tip.className='gear-hint';
    tip.popover='auto';
    tip.textContent=lines.join('\n');
    const bonus=Trade.bonuses(item);
    if(bonus){
      const extra=node('div',bonus);
      extra.className='gear-delta';
      tip.append(extra);
    }
    cell.tabIndex=0;
    cell.setAttribute('aria-label',cell.textContent+' '+lines.slice(1).join(', '));
    cell.append(tip);
    function show(){
      if(!tip.matches(':popover-open'))tip.showPopover();
      const r=cell.getBoundingClientRect();
      tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left+(r.width-tip.offsetWidth)/2))+'px';
      tip.style.top=Math.max(6,r.top>tip.offsetHeight+12?r.top-tip.offsetHeight-6:Math.min(innerHeight-tip.offsetHeight-6,r.bottom+6))+'px';
    }
    cell.onpointerenter=e=>{if(e.pointerType==='mouse')show();};
    cell.onpointerleave=e=>{if(e.pointerType==='mouse')tip.hidePopover();};
    cell.onclick=show;
    cell.onfocus=show;
    cell.onblur=()=>tip.hidePopover();
  }
  function equipment(worn,data){
    const {slots}=CharacterSheet.stats([],[],[]);
    worn.className='worn-layout';
        worn.replaceChildren();
        for(const [slot,label] of Object.entries(slots)){
          const id=data.gear.find(g=>g.slot===slot)?.inventory_id;
          const item=data.items.find(i=>i.id===id);
          const cell=node('div');
          cell.className='merchant-slot'+(item?' occupied':'');
          cell.dataset.slot=slot;
          cell.append(node('small',slot==='helmet'?'Tête':label),node('strong',item?.name||'Vide'));
          equipmentHint(cell,item);
          worn.append(cell);
        }
  }
  function open(host,hero,refresh,sessionView=false,campaign=null,signal=null){
    const dialog=node('dialog'), header=node('header'), content=node('section'), note=node('p');
    dialog.className='inventory-dialog';
    dialog.setAttribute('aria-label','Inventaire');
    note.setAttribute('role','status');
    const {slots}=CharacterSheet.stats([],[],[]);
    const close=button('Fermer',()=>dialog.close());
    const reload=button('Actualiser',()=>request());
    header.append(node('strong','Inventaire · '+hero.first_name),reload,close);
    if(campaign)header.append(button('Transférer',()=>Economy.open(dialog,campaign,()=>request(),'item')));
    dialog.append(header,note,content);
    const worn=node('div');
    if(sessionView){
      worn.className='worn-layout';
      const nav=node('nav');
      const equipment=button('Équipement porté',()=>showEquipment(true));
      const manage=button('Gestion',()=>showEquipment(false));
      function showEquipment(show){
        worn.hidden=!show;
        content.hidden=show;
        equipment.setAttribute('aria-pressed',show);
        manage.setAttribute('aria-pressed',!show);
      }
      nav.append(equipment,manage);
      content.before(nav,worn);
      showEquipment(true);
    }
    if(!sessionView)content.before(worn);
    host.append(dialog);
    dialog.showModal();
    let data,busy=false,dirty=false,lastUse=-Infinity;
    dialog.oncancel=e=>{if(busy)e.preventDefault();};
    const cid=campaign||hero.campaign_id;
    const channel=cid&&db.channel?.('bags-'+cid).on('broadcast',{event:'changed'},()=>{
      if(!dialog.isConnected||busy)return;
      if(content.querySelector('form')||content.contains(document.activeElement))note.textContent='Inventaire modifié · actualiser avant de valider';
      else request();
    }).subscribe();
    dialog.onclose=()=>{if(channel)db.removeChannel(channel);dialog.remove();if(dirty && host.isConnected)refresh();};
    async function request(action='read',args={}){
      if(busy)return;
      // Un double clic peut atteindre le nouveau bouton après une réponse très rapide.
      if(action==='consume'){
        if(performance.now()-lastUse<500)return;
        lastUse=performance.now();
      }
      busy=true;
      close.disabled=reload.disabled=content.inert=true;
      note.textContent='Chargement…';
      try{
        let message='';
        if(action!=='read'){
          dirty=true;
          const result=await rpc(hero,action,{...args,revision:data.revision});
          message=result.message;
          if(result.draw){
            const pending='Restauration en cours…';
            let revealed=false;
            Dice2D.local(result.draw,result.message.endsWith(' PM')?'Mana':'Soin',()=>{
              revealed=true;
              if(note.textContent===pending)note.textContent=result.message;
            });
            message=()=>revealed?result.message:pending;
          }
          channel?.send({type:'broadcast',event:'changed',payload:{}});
          signal?.();
        }
        const next=await rpc(hero,'read',{});
        if(data && data.revision!==next.revision)dirty=true;
        if(data?.alternate&&!next.alternate){
          dialog.close();open(host,hero,refresh,sessionView,campaign);return;
        }
        data=next;
        if(!dialog.isConnected)return;
        draw();
        note.textContent=typeof message==='function'?message():message||data.notice||'';
      }catch(e){
        note.textContent=(e.message||'Réponse incertaine')+' · Actualisez avant de réessayer.';
      }finally{
        busy=false;
        close.disabled=reload.disabled=content.inert=false;
      }
    }
    function edit(item={},proposal){
      editor(content,item,proposal,request,draw,data.master&&!proposal);
    }
    function draw(){
      if(data.alternate){
        header.querySelectorAll('button').forEach(b=>{if(b!==close&&b!==reload)b.hidden=true;});
        dialog.querySelector('nav')?.remove();
        worn.hidden=true;
        content.hidden=false;
        Personal.equipment(content,data.items,data.skin);
        return;
      }
      equipment(worn,data);

      if(data.master)for(const item of data.items){
        const position=data.gear.find(g=>g.inventory_id===item.id);
        if(!position)continue;
        const cell=[...worn.children].find(x=>x.dataset.slot===position.slot);
        const remove=button('Déséquiper',e=>{e.stopPropagation();request('unwear',{id:item.id});});
        remove.setAttribute('aria-label','Déséquiper '+item.name);
        cell?.append(remove);
      }
      content.replaceChildren();
      if(data.drank){
        const info=document.createElement('p');
        info.textContent='Potion déjà consommée ce tour. ';
        if(data.master)info.append(button('Nouveau tour · autoriser une potion',()=>request('nextPotion',{token:data.drank})));
        content.append(info);
      }
      if(data.master){
        const list=select(data.catalog.map(x=>[x.id,x.name]),'Catalogue');
        content.append(list,button('Ajouter du catalogue',()=>request('give',{catalog:list.value})),
          button('＋ Objet personnalisé',()=>edit()));
      }else content.append(button('＋ Objet narratif',()=>edit({category:'misc'})),
        button('＋ Nouvel objet',()=>edit()));
      if(data.requests.length && !(data.master && host.classList.contains('game-room'))){
        content.append(node('h3','En attente du MJ'));
        for(const q of data.requests)content.append(reviewRow(q,data.master,edit,request));
      }
      content.append(node('h3','Sac et équipement'));
      if(!data.items.length)content.append(node('p','Sac vide.'));
      for(const [category,label] of Object.entries(groups)){
        const items=data.items.filter(i=>(Object.hasOwn(groups,i.category)?i.category:'misc')===category).sort((a,b)=>a.name.localeCompare(b.name,'fr'));
        if(!items.length)continue;
        content.append(node('h4',label));
        for(const item of items)drawItem(item);
      }
      function drawItem(item){
        const id=item.id, row=node('article'), equipped=data.gear.filter(g=>g.inventory_id===id);
        row.append(node('strong',summary(item)));
        if(equipped.length)row.append(node('small',equipped.map(g=>slots[g.slot]).join(' + ')));
        const entry=node('details');
        const title=node('summary',item.name);
        const art=ItemArt(item);
        if(art)title.prepend(art);
        entry.append(title,row);
        content.append(entry);
        if(data.master){
          if(equipped.length)row.append(button('Déséquiper',()=>request('unwear',{id})));
          const qty=node('input');qty.type='number';qty.min=1;qty.value=item.quantity;qty.required=true;
          qty.setAttribute('aria-label','Quantité de '+item.name);
          row.append(button('Modifier cet exemplaire',()=>Trade.workshop(cid,{instance:id},()=>request())),qty,button('Fixer la quantité',()=>{
            if(qty.reportValidity())request('quantity',{id,quantity:qty.valueAsNumber});
          }),button('Supprimer',()=>{
            if(confirm('Retirer tous les exemplaires de '+item.name+' ?'))request('quantity',{id,quantity:0});
          }));
          return;
        }
        if(positions[item.category]){
          const slot=select(positions[item.category].filter(k=>!item.relic?.fit||k===item.relic.fit||k.endsWith("_"+item.relic.fit)).map(k=>[k,slots[k]]),'Emplacement');
          if(equipped.length)row.append(button('Déséquiper',()=>request('unequip',{id})));
          else row.append(slot,button('Équiper',()=>request('equip',{id,slot:slot.value})));
        }
        if(item.category==='potion'){
          const target=select(data.targets.map(t=>[t.id,t.name]),'Bénéficiaire');
          row.append(target,button('Utiliser × 1',()=>request('consume',{id,target:target.value})));
        }
        row.append(button('Modifier / augmenter',()=>edit(item)));
        const amount=node('input');
        amount.type='number';amount.min=1;amount.max=item.quantity;amount.value=1;amount.required=true;
        amount.setAttribute('aria-label','Quantité à retirer');
        const remove=button('Retirer',()=>{
          if(!amount.reportValidity())return;
          remove.hidden=true;
          const confirm=node('span');
          const qty=amount.valueAsNumber;
          confirm.append(button('Confirmer −'+qty,()=>request('discard',{id,amount:qty})),
            button('Annuler',()=>{remove.hidden=false;confirm.remove();}));
          row.append(confirm);
        });
        row.append(amount,remove);
      }
    }
    request();
  }
  return {open,approvals,equipment,equipmentHint};
})();
