window.TravelJournal=(()=>{
  const el=(tag,cls='',text)=>dcNode(tag,cls,text);
  function button(label,fn){
    const b=el('button','',label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  // Une file par personnage, partagée entre fenêtre de jeu et tableau de bord.
  const stores=new Map();
  function storeFor(hero){
    const owner=campaignUser.id, key='dc.travel.'+owner+'.'+hero;
    if(stores.has(key))return stores.get(key);
    const pending=new Map();
    try {
      for(const row of JSON.parse(sessionStorage.getItem(key)||'[]'))pending.set(row.id,row);
    } catch {}
    const store={pending,notify:()=>{}};
    stores.set(key,store);
    let timer,running;
    // Les brouillons non enregistrés restent isolés par compte et personnage.
    store.detach=()=>{clearTimeout(timer);store.notify=()=>{};store.detached=true};
    function persist(){
      try {
        if(pending.size)sessionStorage.setItem(key,JSON.stringify([...pending.values()]));
        else sessionStorage.removeItem(key);
      } catch {} // Le brouillon reste en mémoire si le navigateur refuse le stockage.
    }
    async function rpc(args){
      if(campaignUser?.id!==owner)throw Error('Compte déconnecté');
      const {data,error}=await db.rpc('travel_journal',{p_hero:hero,...args});
      if(error)throw error;
      return data;
    }
    store.edit=row=>{
      row.modified=new Date().toISOString();
      pending.set(row.id,row);
      persist();
      store.notify();
      clearTimeout(timer);
      timer=setTimeout(store.flush,650);
    };
    store.flush=()=>{
      if(store.detached)return;
      if(running)return running;
      running=(async()=>{
        for(const [id,row] of pending){
          if(row.conflict)continue;
          const {title,body,pinned,revision,deleted}=row;
          try {
            const result=await rpc({p_action:deleted?'delete':'save',p_id:id,p_revision:revision,
              p_title:title,p_body:body,p_pinned:pinned});
            store.error=false;
            if(result.conflict){
              row.conflict=true;
              row.deleted=false;
            }else{
              row.revision=result.revision;
              if(row.title===title && row.body===body && row.pinned===pinned && row.deleted===deleted){
                row.modified=result.modified||row.modified;
                pending.delete(id);
              }else{
                // Une frappe ou une suppression est arrivée pendant la requête.
                pending.delete(id);
                pending.set(id,row);
              }
            }
            persist();
          }catch{
            store.error=true;
            break;
          }
        }
      })().finally(()=>{running=null;store.notify();});
      return running;
    };
    store.list=async()=>{
      await store.flush();
      return rpc({p_action:'list'});
    };
    store.copy=row=>{
      pending.delete(row.id);
      store.edit({...row,id:crypto.randomUUID(),revision:0,conflict:false});
    };
    return store;
  }
  window.addEventListener('online',()=>{for(const s of stores.values())if(s.pending.size)s.flush();});
  window.addEventListener('pagehide',()=>{for(const s of stores.values())if(s.pending.size)s.flush();});

  // Interprétation volontairement limitée. Aucun HTML utilisateur n'est inséré.
  function render(page,text){
    page.replaceChildren();
    let list;
    for(const line of text.split('\n')){
      const bullet=line.startsWith('- ');
      if(!bullet)list=null;
      else if(!list){list=el('ul');page.append(list);}
      const block=el(bullet?'li':'div');
      for(const part of (bullet?line.slice(2):line).split(/(\*\*[^*]+\*\*|_[^_]+_)/g)){
        if(/^\*\*[^*]+\*\*$/.test(part))block.append(el('strong','',part.slice(2,-2)));
        else if(/^_[^_]+_$/.test(part))block.append(el('em','',part.slice(1,-1)));
        else block.append(part);
      }
      if(!block.textContent)block.append(el('br'));
      (list||page).append(block);
    }
  }
  function mount(host,hero){
    const store=storeFor(hero);
    let notes=new Map(),current,loaded=false,loading=false;
    const spread=el('div','travel-spread'), left=el('div','travel-index'),right=el('div','travel-note');
    const list=el('div','travel-list'), search=el('input'), title=el('input'), body=el('textarea');
    const status=el('div','travel-status'), page=el('div','travel-reading'),toolbar=el('div','travel-tools');
    status.setAttribute('role','status');
    for(const [field,label] of [[search,'Rechercher dans le carnet'],[title,'Titre de la note'],[body,'Écrire une note…']]){
      field.placeholder=label;
      field.setAttribute('aria-label',label);
    }
    search.type='search';
    const create=button('＋ Nouvelle note',()=>{
      search.value='';
      const row={id:crypto.randomUUID(),revision:0,title:'',body:'',pinned:false};
      notes.set(row.id,row);
      store.edit(row);
      select(row);
      title.focus();
    });
    const back=button('‹ Notes',()=>spread.classList.remove('editing'));
    back.className='travel-back';
    const pin=button('Épingler',()=>{current.pinned=!current.pinned;store.edit(current);updatePin();});
    function updatePin(){pin.textContent=current.pinned?'★ Détacher':'☆ Épingler';}
    const remove=button('Supprimer',async()=>{
      const row=current;
      if(!await confirmAction('Supprimer définitivement « '+(row.title||'Sans titre')+' » ?'))return;
      row.deleted=true;
      store.edit(row);
      select(null);
      store.flush();
    });
    const read=button('Lire',()=>reading(page.hidden));
    function reading(on){
      page.hidden=!on;
      body.hidden=on;
      read.textContent=on?'Écrire':'Lire';
      if(on)render(page,current.body);
      for(const b of formats)b.hidden=on;
    }
    function format(mark){
      const start=body.selectionStart,end=body.selectionEnd;
      const selected=body.value.slice(start,end);
      const bullet=mark==='- ';
      const prefix=bullet && start && body.value[start-1]!=='\n'?'\n':'';
      const text=bullet?selected.replaceAll('\n','\n- '):selected;
      body.setRangeText(prefix+mark+text+(bullet?'':mark),start,end);
      const pos=start+prefix.length+mark.length;
      body.focus();body.setSelectionRange(pos,pos+text.length);
      body.oninput();
    }
    const formats=[['G','Gras','**'],['I','Italique','_'],['•','Liste à puces','- ']].map(([label,hint,mark])=>{
      const b=button(label,()=>format(mark));
      b.title=hint;b.setAttribute('aria-label',hint);return b;
    });
    toolbar.append(back,...formats,read,pin,remove);
    const empty=el('div','travel-empty','Choisissez une note ou commencez une nouvelle page.');
    right.append(toolbar,title,body,page);
    left.append(create,search,list);
    spread.append(left,empty,right);
    host.classList.add('travel-host');
    host.replaceChildren(spread,status);
    function select(row){
      current=row;
      right.hidden=!row;empty.hidden=!!row;
      spread.classList.toggle('editing',!!row);
      if(row){
        title.value=row.title;body.value=row.body;
        updatePin();reading(false);
      }
      refresh();
    }
    function showList(){
      const q=search.value.toLocaleLowerCase('fr').trim();
      const matches=[...notes.values()].filter(r=>!r.deleted && (r.title+'\n'+r.body).toLocaleLowerCase('fr').includes(q));
      matches.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||Date.parse(b.modified)-Date.parse(a.modified));
      list.replaceChildren();
      for(const r of matches){
        const b=button((r.pinned?'★ ':'')+(r.title.trim()||'Sans titre'),()=>select(r));
        b.setAttribute('aria-current',String(r===current));
        list.append(b);
      }
      if(!matches.length)list.textContent=q?'Aucune note trouvée.':'Votre carnet est vierge.';
    }
    function refresh(){
      if(!host.isConnected || loading)return;
      showList();
      const conflict=[...store.pending.values()].find(r=>r.conflict);
      status.replaceChildren();
      if(conflict){
        status.append('Version différente. ',button('Conserver en copie',async()=>{
          store.copy(conflict);await load();
        }));
      }else if(!loaded||store.error){
        status.append('Erreur · brouillons conservés ',button('Réessayer',()=>loaded?store.flush():load()));
      }else status.textContent=store.pending.size?'Enregistrement…':'✓ Enregistré';
    }
    async function load(){
      loading=spread.inert=true;
      status.textContent='Ouverture…';
      create.disabled=true;
      try{
        const rows=await store.list();
        notes=new Map(rows.map(r=>[r.id,r]));
        loaded=true;
      }catch{loaded=false;}
      for(const [id,r] of store.pending)notes.set(id,r);
      loading=spread.inert=false;
      create.disabled=false;
      select(null);
    }
    title.oninput=body.oninput=()=>{
      current.title=title.value;current.body=body.value;store.edit(current);
    };
    search.oninput=showList;
    right.hidden=true;
    store.notify=refresh;
    load();
    return ()=>{if(store.notify===refresh)store.notify=()=>{};store.flush();};
  }
  function floating(room,hero){
    const frame=Combat.floating(room,document.createDocumentFragment(),false,false,true);
    let stop;
    frame.toggle.onclick=()=>{
      const opening=frame.win.hidden;
      if(opening && !stop)stop=mount(frame.body,hero);
      frame.show(opening||frame.win.classList.contains('compact'));
    };
    return {hero,toggle:frame.toggle,stop(){stop?.();frame.stop();}};
  }
  return {mount,floating,reset(){for(const s of stores.values())s.detach();stores.clear()}};
})();
