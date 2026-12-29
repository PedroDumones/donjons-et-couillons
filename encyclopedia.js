// Le sommaire ne contient ni texte ni illustration.
window.Encyclopedia=(()=>{
  const categories=['Territoires','Villes','Divinités et religions','Personnages','Guildes et factions','Bestiaire','Histoire','Artefacts'];
  const node=(tag,text,cls='')=>dcNode(tag,cls,text);
  let live;
  async function rpc(cid,action,data={}){
    const res=await db.rpc('book_action',{p_campaign:cid,p_action:action,p_data:data});
    if(res.error)throw res.error;
    return res.data;
  }
  function button(label,fn){
    const b=node('button',label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function reviewPanel(host,cid,onCount){
    let snapshot,busy=false;
    const status=node('p','');
    return rows=>{
      if(busy||JSON.stringify(rows)===snapshot)return;
      snapshot=JSON.stringify(rows);
      onCount(rows.length);
      host.replaceChildren(status);
      status.textContent=rows.length?'':'Aucune suppression demandée.';
      for(const row of rows){
        const card=node('article','','review-card');
        async function decide(action){
          if(busy)return;
          busy=true;
          try{
            if(action==='approve'&&!await confirmAction('Supprimer définitivement « '+row.title+' » ?'))return;
            await rpc(cid,action,row);
            card.remove();
            onCount(host.querySelectorAll('article').length);
            status.textContent='Décision enregistrée.';
            live?.sync();
          }catch(e){status.textContent=e.message;}
          finally{busy=false;}
        }
        if(row.name)card.dataset.member=row.name;
        card.append(node('strong',row.title),node('p',(row.name||'Un membre')+' demande la suppression.'+
          (row.edited?' Attention, le contenu a changé depuis la demande.':'')),
          button('Consulter',()=>open(cid,true,row.id)),
          button('Accepter',()=>decide('approve')),button('Refuser',()=>decide('reject')));
        host.append(card);
      }
    };
  }
  function open(cid,mj,initial){
    live?.dialog.close();
    const dialog=node('dialog','','codex-book');
    dialog.setAttribute('aria-label','Encyclopédie');
    dialog.innerHTML='<header><strong>❦ Encyclopédie</strong></header><main><nav><h2>Sommaire</h2><select aria-label="Catégorie"></select><input type="search" placeholder="Rechercher un titre" aria-label="Rechercher un titre"><div></div></nav><article></article></main><footer role="status"></footer>';
    const [bar,spread,status]=dialog.children,[index,leaf]=spread.children;
    const [,filter,search,list]=index.children;
    const images=new Map(),checked=new Set();
    const visibility=node('select'),bulk=node('details'),count=node('summary');
    const actions=[];
    let channel,reading=false,queued=false,indexing=false;
    if(mj){
      index.classList.add('book-master');
      visibility.setAttribute('aria-label','Visibilité');
      for(const [label,value] of [['Toutes',''],['Révélées','true'],['Masquées','false']])visibility.add(new Option(label,value));
      visibility.onchange=contents;
      bulk.append(count);
      for(const category of [false,true]){
        for(const visible of [true,false]){
          const label=(visible?'Révéler':'Masquer')+(category?' la catégorie':' la sélection');
          const b=button(label,()=>change(visible,category?{category:filter.value}:{ids:[...checked]}));
          actions.push({b,category});bulk.append(b);
        }
      }
      bulk.append(button('Désélectionner tout',()=>{checked.clear();contents();}));
      list.before(visibility,bulk);
    }
    function controls(){
      count.textContent='Actions groupées · '+checked.size;
      for(const {b,category} of actions)b.disabled=busy||editing||!(category?filter.value:checked.size);
    }
    async function change(revealed,scope){
      if(busy||editing)return;
      if(scope.category&&!await confirmAction((revealed?'Révéler':'Masquer')+' toutes les pages de « '+scope.category+' », même hors recherche ?'))return;
      busy=true;epoch++;contents();
      let updated=false;
      try{
        await rpc(cid,'visibility',{...scope,revealed});
        checked.clear();bulk.open=false;updated=true;
      }catch(e){status.textContent=e.message;return;}
      finally{busy=false;contents();if(updated||queued)await sync(true);}
    }
    function eye(p){
      const label=p.revealed?'Masquer':'Révéler';
      const b=button('',()=>change(!p.revealed,{ids:[p.id]}));
      b.className='book-eye';
      b.title=label+' · '+p.title;
      b.setAttribute('aria-label',b.title);
      b.disabled=editing||busy;
      b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(p.revealed?'':'<path d="M3 3L21 21"/>')+'</svg>';
      return b;
    }
    let pages=[],selected=initial,editing=false,busy=false,epoch=0,signature;
    const app=live={cid,dialog,sync};
    const valid=t=>live===app&&dialog.open&&t===epoch;
    filter.add(new Option('Toutes les catégories',''));
    for(const c of categories)filter.add(new Option(c,c));
    function contents(){
      controls();
      list.replaceChildren();
      for(const p of pages){
        if(visibility.value&&String(p.revealed)!==visibility.value)continue;
        if(filter.value&&p.category!==filter.value)continue;
        if(!p.title.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
        const b=button(p.title,()=>read(p.id));
        b.setAttribute('aria-current',String(p.id===selected));
        b.disabled=editing||busy;
        if(!mj){list.append(b);continue;}
        const row=node('section','', 'book-entry'),box=node('input');
        box.type='checkbox';box.checked=checked.has(p.id);box.disabled=editing||busy;
        box.setAttribute('aria-label','Sélectionner '+p.title);
        box.onchange=()=>{if(box.checked)checked.add(p.id);else checked.delete(p.id);controls();};
        row.classList.toggle('book-hidden',!p.revealed);
        b.append(node('small',p.revealed?'Révélée':'Masquée'));
        row.append(box,b,eye(p));list.append(row);
      }
      if(!list.childElementCount)list.append(node('em',pages.length?'Aucun titre trouvé.':'Aucune page.'));
    }
    filter.onchange=search.oninput=contents;
    function empty(){
      selected=null;
      leaf.replaceChildren(node('h2','❦'),node('p',pages.length?'Choisissez une page.':'La première page reste à écrire…'));
    }
    async function sync(force=false){
      if(!dialog.open)return;
      if(busy||reading||indexing){queued=true;return;}
      queued=false;
      indexing=true;
      const t=++epoch;
      try{
        const data=await rpc(cid,'index');
        if(!valid(t)){
          if(dialog.open)queued=true;
          return;
        }
        if(!force&&signature===JSON.stringify(data))return;
        pages=data.pages;
        signature=JSON.stringify(data);
        const allowed=new Set(pages.map(p=>p.id));
        for(const id of images.keys())if(!allowed.has(id))images.delete(id);
        for(const id of checked)if(!allowed.has(id))checked.delete(id);
        if(editing){
          if(!selected||allowed.has(selected)){contents();return;}
          editing=false;create.disabled=false;
          status.textContent='Cette page n’est plus accessible. La saisie en cours a été fermée.';
        }else status.textContent=data.notice||'';
        if(!pages.some(p=>p.id===selected))empty();
        contents();
        if(selected)await read(selected);
      }catch(e){if(valid(t))status.textContent=e.message;}
      finally{
        indexing=false;
        if(queued && !busy && !reading && dialog.open)sync(true);
      }
    }
    async function read(id){
      if(busy||editing)return;
      reading=true;
      const t=++epoch;
      try{
        const p=await rpc(cid,'read',{id,image:images.get(id)?.key});
        if(!valid(t))return;
        selected=id;contents();
        const meta='Création par '+p.author+' · Dernière contribution par '+p.contributor+' · '+new Date(p.edited).toLocaleString('fr-FR');
        leaf.replaceChildren(node('small',p.category),node('h2',p.title),node('small',meta));
        if(p.image){
          if(p.picture)images.set(id,{key:p.image,url:'data:image/webp;base64,'+p.picture});
          const img=node('img');img.src=images.get(id).url;img.alt=p.title;leaf.append(img);
        }else images.delete(id);
        leaf.append(node('p',p.body),button('Modifier',()=>edit(p)));
        const pending=pages.find(a=>a.id===id)?.pending;
        if(pending)leaf.append(node('em','Suppression demandée'));
        if(mj||!pending)leaf.append(button(mj?'Supprimer':'Demander la suppression',async()=>{
          if(await confirmAction((mj?'Supprimer définitivement':'Demander au MJ de supprimer')+' « '+p.title+' » ?'))
            await submit(mj?'delete':'request',{id,revision:p.revision});
        }));
        leaf.scrollTop=0;
      }catch(e){
        if(valid(t)){images.delete(id);empty();contents();signature=null;status.textContent=e.code==='P0002'?'Page indisponible.':e.message;}
      }finally{
        reading=false;
        if(queued)sync();
      }
    }
    async function submit(action,data,file){
      if(busy)return;
      busy=true;epoch++;contents();
      try{
        if(file){
          data.picture=(await BoardArt.compress(file,1100)).split(',')[1];
          if(data.picture.length>1398100)throw Error('Illustration trop lourde après compression (1 Mio).');
        }
        const id=await rpc(cid,action,data);
        selected=action==='delete'?null:id;
        editing=false;create.disabled=false;
        if(action==='create'||action==='edit'){visibility.value='';filter.value='';search.value='';}
        signature=null;
        leaf.replaceChildren(node('p','Mise à jour…'));
      }catch(e){status.textContent=e.message;}
      finally{busy=false;contents();}
      if(!editing||queued)await sync(true);
    }
    function edit(p){
      if(busy||editing)return;
      if(!p)selected=null;
      editing=true;epoch++;create.disabled=true;contents();
      status.textContent='';
      leaf.innerHTML='<label>Catégorie<select></select></label><label>Titre<input maxlength="120" required></label><label>Texte<textarea maxlength="60000"></textarea></label><label>Illustration facultative<input type="file" accept="image/png,image/webp,image/jpeg"></label><label><input type="checkbox"> Retirer l’illustration</label>';
      const [cat,title,body,file,remove]=leaf.querySelectorAll('select,input,textarea');
      for(const c of categories)cat.add(new Option(c,c));
      cat.value=p?.category||filter.value||categories[0];
      title.value=p?.title||'';body.value=p?.body||'';
      remove.parentNode.hidden=!p?.image;
      const publish=node('select');
      if(mj&&!p){
        publish.add(new Option('Masquée','false'));publish.add(new Option('Révélée','true'));
        const label=node('label','Visibilité à la création');label.append(publish);leaf.append(label);
      }
      leaf.append(button('Enregistrer',()=>{
        if(!title.value.trim()){title.focus();return;}
        const data={id:p?.id,revision:p?.revision,title:title.value,body:body.value,category:cat.value};
        if(mj&&!p)data.revealed=publish.value==='true';
        if(remove.checked)data.picture=null;
        submit(p?'edit':'create',data,file.files[0]);
      }),button('Annuler',()=>{
        if(busy)return;
        editing=false;create.disabled=false;sync(true);
      }));
      leaf.scrollTop=0;title.focus();
    }
    const create=button('Nouvelle page',()=>edit());
    bar.append(create,button('Fermer',async()=>{if(!busy&&(!editing||await confirmAction('Abandonner la saisie en cours ?')))dialog.close();}));
    dialog.oncancel=async e=>{
      if(busy||editing){
        e.preventDefault();
        if(!busy&&await confirmAction('Abandonner la saisie en cours ?'))dialog.close();
      }
    };
    const resume=()=>{if(!document.hidden)sync();};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    dialog.onclose=()=>{
      epoch++;images.clear();
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',resume);
      if(channel)db.removeChannel(channel);
      if(live===app)live=null;
      dialog.remove();
    };
    document.body.append(dialog);dialog.showModal();sync();
    if(db.channel)channel=db.channel('book-'+crypto.randomUUID())
      .on('postgres_changes',{event:'*',schema:'public',table:'book_editions',filter:'campaign=eq.'+cid},()=>sync())
      .subscribe(state=>{if(state==='SUBSCRIBED')resume();});
  }
  return {open,reviewPanel,close:()=>live?.dialog.close(),sync:cid=>{if(live?.cid===cid)live.sync();}};
})();
