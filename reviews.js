// Un flux privé par table ou fiche. Aucun état de personnage dans le stockage du navigateur.
window.HeroReviews=(()=>{
  const names={attribute:'Caractéristique',weekly:'Talents hebdomadaires',fear:'Nouveau tirage de phobie',rest:'Repos individuel',deck:'Réinitialisation du paquet'};
  const n=(tag,text,cls)=>dcNode(tag,cls,text);
  function button(text,fn){
    const b=n('button',text);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  const date=t=>new Date(t).toLocaleString('fr-FR');
  function mount(host,campaign,mj,refresh,panel,count,bookPanel,onReviews,onRogueDecision,onNatureDecision){
    const attributes=CharacterSheet.stats([],[],[]).attributes;
    let heroes=[],busy=false,reading=false,epoch=0,stopped=false,signature,dialog;
    const note=n('p');
    note.setAttribute('role','status');
    const status=n('p',undefined,'battle-status');
    const list=n('div');
    panel?.append(status,list);
    const buttons=new Map();
    async function rpc(action,data={}){
      const res=await db.rpc('hero_reviews',{p_campaign:campaign,p_action:action,p_data:data});
      if(res.error)throw res.error;
      return res.data;
    }
    function report(text){(dialog?.open?note:status).textContent=text;}
    async function send(action,h,args){
      if(busy)return;
      busy=true;
      ++epoch;
      report('Enregistrement…');
      try{
        await rpc(action,{hero:h.id,command:crypto.randomUUID(),...args});
        if(stopped)return;
        report(action==='ask'?'Demande envoyée.':'Décision enregistrée.');
        if(dialog?.open)dialog.close();
        if(action!=='ask')refresh();
      }catch(e){report(e.message);}
      finally{busy=false;sync(true);}
    }
    function pending(h,parent,review){
      for(const q of h.pending){
        const card=n('div',undefined,'review-card');
        card.dataset.author=h.id;
        if(q.kind==='rogue'){
          Rogue.review(card,campaign,q,review,async()=>{onRogueDecision?.(q.game);await sync(true);if(!onRogueDecision)refresh();});
          parent.append(card);
          continue;
        }
        if(q.kind==='nature'){
          Nature.review(card,campaign,q,review,async()=>{onNatureDecision?.();await sync(true);if(!onNatureDecision)refresh();});
          parent.append(card);
          continue;
        }
        if(q.kind==='personal'){
          card.append(n('small',date(q.submitted)),n('strong',q.title+' · '+q.key+' → '+q.value));
          if(review)Personal.proposal(card,h.id,q,true,async()=>{await sync(true);refresh();});
          parent.append(card);
          continue;
        }
        card.append(n('small',date(q.submitted)),n('strong',q.stat?
          attributes[q.stat][1]+' · '+q.initial+' → '+(q.initial+q.points):names[q.kind]));
        if(review){
          const args={id:q.id,base:h.attrs[q.stat]};
          let points;
          if(q.stat)points=amount(card,h.attrs[q.stat],q.points,q.id);
          const accept=button('Accepter',()=>{
            if(points && !points.reportValidity())return;
            send('accept',h,{...args,points:points?.valueAsNumber});
          });
          card.append(accept,button('Refuser',()=>send('deny',h,args)));
        }
        parent.append(card);
      }
    }
    function amount(parent,base,value,key){
      const input=n('input'),out=n('span');
      Object.assign(input,{type:'number',min:1,max:100-base,step:1,value,required:true});
      input.setAttribute('aria-label','Points supplémentaires');
      input.dataset.petition=key;
      input.oninput=()=>out.textContent=base+' → '+(input.validity.valid?base+input.valueAsNumber:'—');
      input.oninput();
      parent.append(n('span','Points supplémentaires'),input,out);
      return input;
    }
    function render(){
      const drafts=new Map([...list.querySelectorAll('input')].map(i=>[i.dataset.petition,i.value]));
      const focus=document.activeElement?.dataset.petition;
      const scroll=panel.scrollTop;
      list.replaceChildren();
      for(const h of heroes){
        const group=n('section');
        tintHero(group,h.rank);
        group.append(n('h3',h.name+' · '+h.pending.length),button('Intervenir / historique',()=>open(h.id)));
        pending(h,group,true);
        list.append(group);
      }
      for(const i of list.querySelectorAll('input')){
        const key=i.dataset.petition;
        if(key&&drafts.has(key)){i.value=drafts.get(key);i.oninput?.();}
        if(key&&key===focus)i.focus({preventScroll:true});
      }
      panel.scrollTop=scroll;
      count(heroes.reduce((s,h)=>s+h.pending.length,0));
    }
    function updateButton(id,b){
      const unread=!mj && heroes.find(h=>h.id===id)?.unread;
      b.textContent='Demandes et historique'+(unread?' · ✉ '+unread:'');
    }
    let queued=false;
    function invalidate(){
      if(reading){queued=true;return}
      return sync(true);
    }
    async function sync(force=false){
      if(stopped)return;
      if(!host.isConnected)return stop();
      if(!force && (reading||busy||document.hidden))return;
      const ticket=++epoch;
      reading=true;
      try{
        let data;
        if(bookPanel){
          const res=await db.rpc('book_action',{p_campaign:campaign,p_action:'reviews'});
          if(res.error)throw res.error;
          if(ticket!==epoch||stopped)return;
          bookPanel(res.data.requests);
          data=res.data.heroes;
          onReviews?.(data,res.data.spells||[]);
        }else data=await rpc('read');
        if(ticket!==epoch||stopped||!Array.isArray(data))return;
        const sig=JSON.stringify(data);
        if(signature===sig)return;
        const changed=heroes.some(old=>data.some(h=>h.id===old.id && h.last!==old.last));
        heroes=data;
        signature=sig;
        buttons.forEach((b,id)=>updateButton(id,b));
        if(panel)render();
        if(changed && !mj){
          if(dialog?.open)dialog.addEventListener('close',refresh,{once:true});
          else refresh();
        }
      }catch(e){report(e.message);}
      finally{
        if(ticket===epoch){
          reading=false;
          if(queued){queued=false;invalidate();}
        }
      }
    }
    function formFor(h){
      const form=n('form'),type=n('select'),fields=n('article'),stat=n('select');
      for(const [k,v] of Object.entries(names)){
        if(mj||!['rest','deck'].includes(k))type.add(new Option(v,k));
      }
      type.setAttribute('aria-label','Type de demande');
      stat.setAttribute('aria-label','Caractéristique');
      for(const [k,[,name]] of Object.entries(attributes))stat.add(new Option(name,k));
      let input;
      function choose(){
        fields.replaceChildren();
        const attr=type.value==='attribute';
        fields.hidden=!attr;
        if(attr){
          fields.append(stat);
          input=amount(fields,h.attrs[stat.value],1,'new');
        }
      }
      stat.onchange=type.onchange=choose;
      choose();
      // La prévisualisation intégrée peut interdire la soumission native.
      form.append(type,fields,button(mj?'Appliquer directement':'Demander au MJ',submit));
      form.onsubmit=e=>{e.preventDefault();submit();};
      function submit(){
        if(!form.reportValidity())return;
        const kind=type.value, args={kind,last:h.last};
        if(kind==='attribute')Object.assign(args,{stat:stat.value,points:input.valueAsNumber});
        if(mj){
          const confirm=n('article');
          confirm.append(n('strong',h.name+' · '+(args.stat?attributes[args.stat][1]+' +'+args.points:names[kind])),
            button('Confirmer',()=>send('direct',h,args)),button('Annuler',()=>confirm.replaceWith(form)));
          form.replaceWith(confirm);
        }else send('ask',h,args);
      }
      return form;
    }
    async function open(id){
      if(dialog?.open)return;
      const d=n('dialog',undefined,'inventory-dialog hero-reviews');
      dialog=d;
      const header=n('header'),title=n('strong','Demandes et historique');
      header.append(title,button('Fermer',()=>d.close()));
      note.textContent='Chargement…';
      d.append(header,note);
      host.append(d);
      d.onclose=()=>d.remove();
      d.oncancel=e=>{if(busy)e.preventDefault();};
      d.showModal();
      try{
        await sync(true);
        const h=heroes.find(x=>x.id===id);
        if(!h)throw Error('Fiche indisponible.');
        if(!d.open)return;
        title.textContent=h.name+' · '+(mj?'Intervenir':'Demandes');
        d.append(formFor(h));
        if(!panel){
          d.append(n('h3','En attente · '+h.pending.length));
          pending(h,d,mj);
        }
        const history=await rpc('history',{hero:id});
        if(!d.open)return;
        note.textContent='';
        d.append(n('h3','Historique des décisions'));
        for(const row of history){
          const item=n('article');
          item.append(n('small',(row.submitted?'Demande du '+date(row.submitted)+' · ':'')+date(row.decided)),
            n('span',(!mj&&!row.seen?'✉ ':'')+row.detail));
          d.append(item);
        }
        const ids=history.filter(r=>!r.seen).map(r=>r.id);
        if(!mj && ids.length){await rpc('seen',{hero:id,ids});sync(true);}
      }catch(e){if(d.open)report(e.message);}
    }
    function control(id){
      const b=button('',()=>open(id));
      buttons.set(id,b);
      updateButton(id,b);
      return b;
    }
    // Hors consultation, maintenir le compteur sans relire tout le registre aussi souvent.
    let alternate=false;
    const timer=setInterval(()=>{
      alternate=!alternate;
      if(bookPanel && alternate && !panel?.getClientRects().length)return;
      sync();
    },6000);
    function stop(){stopped=true;clearInterval(timer);dialog?.remove();}
    sync();
    return {control,stop,invalidate,reload:()=>sync(true)};
  }
  return {mount};
})();
