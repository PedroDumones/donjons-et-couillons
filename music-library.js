window.MusicLibrary=(()=>{
  const n=(tag,text,cls)=>dcNode(tag,cls,text);
  const button=(text,action)=>{
    const b=n('button',text);
    b.type='button';
    b.onclick=action;
    return b;
  };
  async function rpc(campaign,game,action,data={}){
    const res=await db.rpc('music_action',{p_campaign:campaign,p_game:game,p_action:action,p_data:data})
      .abortSignal(AbortSignal.timeout(15000));
    if(res.error)throw res.error;
    return res.data;
  }
  const bucket=()=>db.storage.from('campaign-audio');
  function source(value){
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Adresse HTTPS publique requise.');
    const host=u.hostname.replace(/^(www|m|music)\./,'');
    if(!['youtube.com','youtu.be','youtube-nocookie.com'].includes(host))return {type:'audio',src:u.href};
    const id=host==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1];
    if(!/^[\w-]{11}$/.test(id||''))throw Error('Lien de vidéo YouTube invalide.');
    return {type:'youtube',src:id};
  }
  async function upload(cid,file){
    if(file.size>10485760||!file.size)throw Error('Fichier vide ou supérieur à 10 Mio.');
    const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    const src=cid+'/'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    const {error}=await bucket().upload(src,file,{contentType:file.type,upsert:false});
    if(error && String(error.statusCode)!=='409' && error.error!=='Duplicate')throw error;
    return {type:'file',src};
  }
  function open(cid,changed){
    const box=n('dialog',undefined,'inventory-dialog soundtrack'), header=n('header'),info=n('p'),content=n('section');
    info.setAttribute('role','status');
    let doc,busy=false;
    header.append(n('strong','♫ Bibliothèque musicale'),button('Fermer',()=>{if(!busy)box.close();}));
    box.append(header,info,content);
    document.body.append(box);
    box.onclose=()=>box.remove();
    box.oncancel=e=>{if(busy)e.preventDefault();};
    box.showModal();
    async function run(fn){
      if(busy)return;
      busy=true;
      content.inert=true;
      info.textContent='Chargement…';
      try{await fn();info.textContent='';}
      catch(e){info.textContent=e.message||'Opération impossible.';}
      finally{busy=false;content.inert=false;}
    }
    async function save(tracks,cues=doc.cues){
      const ids=new Set(tracks.filter(t=>t.kind==='music').map(t=>t.id));
      const links=Object.fromEntries(Object.entries(cues).filter(([k,id])=>ids.has(id)&&(k==='combat'||doc.boards.some(b=>b.id===k))));
      const old=doc.tracks;
      doc=await rpc(cid,null,'save',{version:doc.version,tracks,cues:links});
      render();
      changed?.(doc);
      const unused=old.filter(t=>t.type==='file'&&!tracks.some(x=>x.src===t.src));
      if(unused.length){
        const {error}=await bucket().remove(unused.map(t=>t.src));
        if(error)throw Error('Enregistré. Vérifier les fichiers inutilisés dans Storage.');
      }
    }
    function edit(track){
      const title=n('input'),category=n('input'),kind=n('select'),url=n('input'),file=n('input'),suggest=n('datalist');
      suggest.id='sound-categories';
      for(const value of new Set(['Combat','Exploration','Taverne','Nature',...doc.tracks.map(t=>t.category)]))suggest.append(new Option(value,value));
      category.setAttribute('list',suggest.id);
      category.maxLength=50;title.maxLength=100;
      title.value=track?.name||'';
      category.value=track?.category||'Exploration';
      kind.add(new Option('Musique','music'));kind.add(new Option('Bruitage audio','fx'));
      kind.value=track?.kind||'music';
      url.value=track?.type==='youtube'?'https://youtu.be/'+track.src:track?.type==='audio'?track.src:'';
      file.type='file';file.accept='audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/webm';
      file.onchange=()=>{if(file.files.length)url.value='';};
      url.oninput=()=>{file.value='';};
      content.replaceChildren(n('h3',track?'Modifier la piste':'Nouvelle piste'),suggest);
      for(const [text,input] of [['Nom',title],['Catégorie',category],['Usage',kind],['Lien HTTPS audio ou YouTube',url],['Ou fichier autorisé · 10 Mio maximum',file]]){
        const label=n('label',text);
        label.append(input);
        content.append(label);
      }
      if(track?.type==='file')content.append(n('small','Laisser les sources vides pour conserver le fichier actuel.'));
      content.append(n('p','Utilisez uniquement des contenus dont la diffusion est autorisée. Les liens externes sont communiqués aux participants.'),
        button('Enregistrer',()=>run(async()=>{
          if(!title.value.trim()||!category.value.trim())throw Error('Nom et catégorie requis.');
          const src=file.files[0]?await upload(cid,file.files[0]):url.value.trim()?source(url.value.trim()):track?.type==='file'?track:null;
          if(!src)throw Error('Choisissez une source.');
          if(src.type==='youtube'&&kind.value==='fx')throw Error('Les bruitages nécessitent un fichier audio.');
          const row={id:track?.id||crypto.randomUUID(),name:title.value.trim(),category:category.value.trim(),kind:kind.value,type:src.type,src:src.src};
          await save(track?doc.tracks.map(x=>x.id===row.id?row:x):[...doc.tracks,row]);
        })),button('Annuler',render));
    }
    function render(){
      const {tracks}=doc;
      const links=n('details');
      links.append(n('summary','Déclenchements automatiques'));
      for(const b of [{id:'combat',name:'Début de combat'},...doc.boards]){
        const label=n('label',b.name),select=n('select');
        select.add(new Option('Aucun changement',''));
        for(const t of tracks)if(t.kind==='music')select.add(new Option(t.name,t.id));
        select.value=doc.cues[b.id]||'';
        select.onchange=()=>run(()=>save(tracks,{...doc.cues,[b.id]:select.value}));
        label.append(select);links.append(label);
      }
      content.replaceChildren(button('Ajouter une piste',()=>edit()),links);
      if(!tracks.length)content.append(n('p','Aucune piste dans cette campagne.'));
      tracks.forEach((t,i)=>{
        const card=n('article');
        card.append(n('strong',(t.kind==='fx'?'✧ ':'♫ ')+t.name),n('small',t.category+' · '+({file:'Fichier privé',youtube:'YouTube',audio:'URL audio'})[t.type]));
        for(const delta of [-1,1]){
          const move=button(delta<0?'↑':'↓',()=>run(()=>{
            const sorted=tracks.slice();
            sorted.splice(i,1);sorted.splice(i+delta,0,t);
            return save(sorted);
          }));
          move.disabled=!tracks[i+delta];move.title=delta<0?'Monter':'Descendre';card.append(move);
        }
        card.append(button('Modifier',()=>edit(t)),button('Supprimer',()=>{
          card.replaceChildren(n('strong','Supprimer « '+t.name+' » et ses associations ?'),
            button('Confirmer',()=>run(()=>save(tracks.filter(x=>x!==t)))),button('Annuler',render));
        }));
        content.append(card);
      });
    }
    run(async()=>{doc=await rpc(cid,null,'library');render();});
  }
  return {open,rpc,bucket,button,source};
})();
