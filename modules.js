window.Modules=(()=>{
  const el=(tag,text,cls)=>dcNode(tag,cls,text);
  const name=h=>[h.first_name,h.last_name].filter(Boolean).join(' ');
  function button(text,run){
    const b=el('button',text);
    b.type='button';
    b.onclick=async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{await run();}
      catch(e){(b.closest('dialog')?.querySelector('[role=status]')||document.getElementById('dashboardStatus')).textContent=e.message;}
      finally{b.disabled=false;}
    };
    return b;
  }
  async function get(query){
    const {data,error}=await query;
    if(error)throw error;
    return data;
  }
  function page(title){
    const dlg=el('dialog',null,'codex-page'),header=el('header'),body=el('section'),status=el('p');
    status.setAttribute('role','status');
    header.append(el('h2',title),button('Fermer',()=>dlg.close()));
    dlg.append(header,status,body);
    document.getElementById('campaignDashboard').append(dlg);
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
    return {dlg,body,header,status};
  }
  function fold(host,title,text){
    const d=el('details');
    d.append(el('summary',title));
    if(text)d.append(el('p',text));
    host.append(d);
    return d;
  }
  async function company(cid,mj){
    const {body,header,dlg}=page('Ma compagnie');
    let revision=0;
    async function read(args={}){
      const ticket=++revision;
      const rows=await get(db.rpc('company_profiles',{cid,...args}));
      if(ticket!==revision||!dlg.open)return;
      body.replaceChildren();
      if(!rows.length)body.append(el('p','Aucun profil partagé.'));
      for(const h of rows){
        const d=fold(body,name(h)+(mj?(h.shared?' · partagé':' · privé'):''));
        if(mj)d.append(button(h.shared?'Rendre privé':'Partager ce profil',()=>read({target:h.id,visible:!h.shared})));
        const portrait=el('div'),meters=el('div',null,'hero-vitals');
        d.append(portrait,meters);
        if(h.skin){Personal.portrait(portrait,h.skin);meters.classList.add('transformed');}
        else CharacterPortrait.mount(db,{...h,campaign_id:cid},portrait,false);
        const items=h.worn.map((i,id)=>({...i,id})),gear=h.worn.map(({slot},inventory_id)=>({slot,inventory_id}));
        const {attributes,rd,dodge,flatDodge,magic,sources}=CharacterSheet.stats(items.filter(i=>i.hands!==2||i.slot!=='left_hand'),gear,h.skills);
        if(!h.skin)CharacterSheet.vitalitySources(sources,h.talents);
        CharacterSheet.personalSources(sources,h.dawnDodge,h.rogueDodge);
        TableView.updateMeters(meters,h,sources);
        meters.append(Movement.badge(h.talents,h.steps,h.dawnSteps,h.rogueSteps,h.skin?0:magic.steps));
        d.append(TableView.defenses(rd,CharacterSheet.dodgeBonus(dodge,h.dawnDodge,h.rogueDodge)));
        CharacterSheet.decorate(d,sources,rd,CharacterSheet.dodgeBonus(dodge,h.dawnDodge,h.rogueDodge));
        const stats=fold(d,'Caractéristiques et compétences');
        function stat(label,total){
          const row=el('div',null,'company-stat'),value=el('b',total+' %');
          row.append(el('span',label),value);
          stats.append(row);
          return value;
        }
        for(const [k,[,label]] of Object.entries(attributes)){
          const total=CharacterSheet.capped(h.attributes[k],magic[k]);
          CharacterSheet.mark(stat(label,total),sources,k,h.attributes[k],total);
        }
        const voice=h.skills.find(s=>s.skill_key==='leadership');
        const rank=Math.floor(((voice?.base??voice?.value??0)-45)/5);
        for(const s of h.skills){
          // Les compétences partagées incluent déjà les effets magiques.
          const total=CharacterSheet.effective(s,{},CharacterSheet.dodgeBonus(flatDodge,h.dawnDodge,h.rogueDodge));
          const passive=CharacterSheet.passive(s.skill_key,rank);
          CharacterSheet.mark(stat(s.skill_name,total),sources,s.skill_key,s.base??s.value,total,
            {[CharacterSheet.bardPassive(s.skill_key)]:passive},true);
        }
        const talents=fold(d,'Talents');
        for(const t of h.talents)fold(talents,t.name,Movement.description(t));
        Inventory.equipment(fold(d,'Équipement porté').appendChild(el('div')),{items,gear});
      }
    }
    header.prepend(button('Actualiser',()=>read()));
    await read();
  }
  async function talents(h){
    const [skills,all,owned]=await Promise.all([
      get(db.from('character_skills').select('skill_key,skill_name,value').eq('character_id',h.id).order('skill_name')),
      get(db.from('talent_catalog').select('id,skill_key,name,description,threshold').order('threshold')),
      get(db.from('character_talents').select('talent_id').eq('character_id',h.id).eq('active',true))
    ]);
    const {body}=page('Mes talents');
    body.className='talent-folio';
    const icons=['🌊🏃🐎🏋⚔👊','🤸🔑🪙🐾🪶🏹','🛡🩹⚗💫🍺❄','👁📜⚙🔨🔥🐾','♦♥♠♣✚✧','🤝🎲♥🐉🎭♛'];
    function emblem(title,fallback){
      const motifs=[[/flèche|tir/i,'🏹'],[/double|triple|quadruple/i,'⚔'],[/rotation/i,'🌀'],
        [/fer|bouclier|armure/i,'🛡'],[/soin|guér/i,'✚'],[/puissant|puissance/i,'⚡'],
        [/mort|poison/i,'☠'],[/ombre|furtif/i,'🌙'],[/feu/i,'🔥'],[/œil|vue/i,'👁']];
      return motifs.find(([pattern])=>pattern.test(title))?.[1]||fallback;
    }
    TalentCatalog.attributes.forEach((attr,index)=>{
      const group=fold(body,attr.icon+'  '+attr.name);
      group.name='attributes';
      group.style.setProperty('--ink',['#86382b','#215854','#634b23','#284464','#523167','#793752'][index]);
      group.open=index===0;
      attr.skills.forEach(([key],k)=>{
        const skill=skills.find(s=>s.skill_key===key);
        if(!skill)return;
        const list=all.filter(t=>t.skill_key===key);
        group.append(el('h3',skill.skill_name+' · '+skill.value+' %'));
        if(key==='leadership'){
          group.append(el('small','L’Art des Ménestrels · chants, musique et représentations. Accessible au tableau de bord dès 50 % permanents.'));
          return;
        }
        if(!list.length){group.append(el('small','Aucun talent au catalogue.'));return;}
        const grid=el('div',null,'talent-cards');
        group.append(grid);
        for(const t of list){
          const active=owned.some(a=>a.talent_id===t.id);
          const card=fold(grid,'',Movement.description(t));
          card.className=active?'earned':'locked';
          card.firstChild.append(el('span',emblem(t.name,Array.from(icons[index])[k])),el('strong',t.name),
            el('small',t.threshold+' % · '+(active?'✓ Acquis':'Verrouillé')));
        }
      });
    });
  }
  async function launch(title,cid,mj){
    if(title==='Ma compagnie')return company(cid,mj);
    const scope=dashboardRequest;
    const h=await get(db.from('characters').select('id,first_name,last_name').eq('campaign_id',cid).eq('user_id',campaignUser.id).eq('status','active').maybeSingle());
    if(scope!==dashboardRequest)return;
    if(!h)throw Error('Finalisez votre personnage pour ouvrir ce module.');
    if(title==='Journal de bord'){
      const {dlg,body}=page('📔 Journal de bord');
      dlg.classList.add('travel-window');
      dlg.addEventListener("close",TravelJournal.mount(body,h.id),{once:true});
      return;
    }
    if(title==='Mon inventaire')return Inventory.open(document.getElementById('campaignDashboard'),h,()=>Economy.summary(cid,document.getElementById('sharedGold')),false,cid);
    if(title==='Mes talents')return talents(h);
    return library(cid,h);
  }
  const shapes={single:'Cible individuelle',cone:'Cône',burst:'Explosion',columns:'Colonnes'};
  const kinds={story:'Effet narratif',heal:'Soins',damage:'Dégâts'};
  const states={draft:'Brouillon',pending:'En attente',approved:'Approuvé',refused:'Refusé'};
  const schools=['elemental_magic','mental_magic','summoning_magic','necromancy','healing_magic','magical_arts'];
  const rpc=(cid,cmd,args)=>get(db.rpc('spell_library',{cid,cmd,args}));
  function describe(s){
    return [Grimoire.schoolName(s.school),shapes[s.shape],kinds[s.kind],s.formula,s.cost+' PM'].filter(Boolean).join(' · ');
  }
  function editor(host,cid,entry,mj,refresh,cancel){
    const s=entry.spec||{}, form=el('form',null,'spell-design'), status=el('p');
    form.onsubmit=e=>e.preventDefault();
    function field(key,label,type,choices){
      const wrap=el('label',label),input=el(type);
      if(choices)for(const [v,t] of Object.entries(choices))input.add(new Option(t,v));
      input.required=true;
      if(s[key]!=null)input.value=s[key];
      wrap.append(input);form.append(wrap);
      return input;
    }
    const title=field('name','Nom','input'),school=field('school','École','select',Object.fromEntries(schools.map(k=>[k,Grimoire.schoolName(k)])));
    title.maxLength=70;
    const desc=field('description','Description et effets','textarea');
    desc.maxLength=850;
    const kind=field('kind','Nature','select'),formula=field('formula','Puissance ou formule','input');
    formula.placeholder='5 ou 2D6+1';
    const cost=field('cost','Coût en PM','input'),shape=field('shape','Forme','select');
    Object.assign(cost,{type:'number',min:0,step:1,value:s.cost??1});
    kind.onchange=()=>{formula.parentElement.hidden=formula.disabled=kind.value==='story';};
    school.onchange=()=>{
      const k=school.value,arts=k==='magical_arts';
      cost.disabled=arts;
      if(arts)cost.value=0;
      kind.replaceChildren(new Option(kinds.story,'story'));
      if(!arts){
        const id=k==='healing_magic'?'heal':'damage';
        kind.add(new Option(kinds[id],id));
      }
      shape.replaceChildren(new Option(shapes.single,'single'));
      if(!arts)for(const [key,value] of Object.entries({cone:70,burst:80,columns:90}))
        if(entry.forms.some(t=>t.school===k&&!t.family&&t.threshold===value))shape.add(new Option(shapes[key],key));
      kind.onchange();
    };
    school.onchange();
    if(s.kind){kind.value=s.kind;shape.value=s.shape;kind.onchange();}
    const args={id:entry.id,hero:entry.hero,version:entry.version};
    async function send(cmd){
      if(form.inert || (cmd!=='deny'&&!form.reportValidity()))return;
      form.inert=true;
      try{
        await rpc(cid,cmd,{...args,spec:{name:title.value,description:desc.value,school:school.value,kind:kind.value,
          shape:shape.value,cost:cost.valueAsNumber,formula:formula.value}});
        form.remove();
        await refresh();
      }catch(e){status.textContent=e.message;}
      finally{form.inert=false;}
    }
    for(const [cmd,label] of Object.entries(mj?{approve:'Approuver',deny:'Refuser'}:{save:'Sauver le brouillon',submit:'Soumettre au MJ'}))
      form.append(button(label,()=>send(cmd)));
    if(!mj)form.append(button('Annuler',cancel));
    form.append(status);
    host.append(form);
  }
  async function library(cid,h){
    const {body,header}=page('Mon grimoire');
    const data=await get(db.rpc('magic_read',{p_hero:h.id,p_session:null}));
    const symbols={elemental_magic:'♨',mental_magic:'◎',summoning_magic:'ᚱ',necromancy:'☠',healing_magic:'✚',magical_arts:'✧'};
    body.className='open-tome';
    const index=el('nav'),leaf=el('article');
    body.append(index,leaf);
    let selected,rows=[];
    const editing=()=>!!leaf.querySelector('form');
    function edit(entry){
      if(editing())return;
      selected=entry.id;
      leaf.replaceChildren(el('h3',entry.spec?'Modifier le sort':'Nouvelle incantation'));
      editor(leaf,cid,{...entry,forms:data.talents},false,load,render);
      leaf.scrollIntoView({block:'nearest'});
    }
    function render(){
      const current=rows.find(r=>r.id===selected)||rows[0];
      index.replaceChildren(el('h3','Table des arcanes'));
      leaf.replaceChildren();
      for(const key of schools){
        const list=rows.filter(r=>r.spec.school===key);
        if(!list.length)continue;
        index.append(el('h4',symbols[key]+'  '+Grimoire.schoolName(key)));
        for(const row of list){
          const link=button(row.spec.name+' · '+states[row.status],()=>{
            if(editing())return;
            selected=row.id;render();leaf.scrollIntoView({block:'nearest'});
          });
          link.setAttribute('aria-current',row===current);
          index.append(link);
        }
      }
      const s=current?.spec;
      leaf.className=s?.school||'magical_arts';
      leaf.append(el('div',symbols[leaf.className], 'sigil'));
      if(!s){
        index.append(el('p','Aucun sort inscrit.'));
        leaf.append(el('h3','Le premier sort'),el('p','Choisissez « Nouveau sort » pour commencer votre grimoire.'));
        return;
      }
      leaf.append(el('h3',s.name),el('strong',states[current.status]),el('p',describe(s)),el('p',s.description));
      if(current.status!=='pending')leaf.append(button('Modifier',()=>edit(current)));
      if(current.status==='approved')leaf.append(el('p','Modifier un sort approuvé suspend son utilisation jusqu’à la prochaine approbation.'));
    }
    async function load(){
      rows=(await rpc(cid,'read',{})).filter(r=>r.hero===h.id);
      render();
    }
    header.prepend(button('Nouveau sort',()=>edit({id:crypto.randomUUID(),hero:h.id})),button('Actualiser',()=>{if(!editing())return load();}));
    await load();
  }
  function spellReviews(host,cid,count,refresh){
    const cards=new Map();
    return rows=>{
      const pending=rows.filter(s=>s.status==='pending');
      count(pending.length);
      for(const [id,d] of cards)if(!pending.some(s=>s.version===id)){d.remove();cards.delete(id);}
      for(const row of pending){
        if(cards.has(row.version))continue;
        const d=fold(host,row.author+' · '+row.spec.name,describe(row.spec));
        d.dataset.author=row.hero;
        tintHero(d,row.rank);
        cards.set(row.version,d);
        editor(d,cid,row,true,()=>{d.remove();cards.delete(row.version);count(cards.size);return refresh();});
      }
    };
  }
  // Seul le cadre change. Les listes et leurs formulaires restent gérés par Combat.
  function register(cid,onClose){
    const {dlg,header,body,status}=page('Approbations');
    dlg.classList.add('approval-register','orders');
    dlg.setAttribute('aria-label','Approbations');
    const title=header.querySelector('h2');
    header.prepend(el('span','⚖','ledger-seal'));
    body.className='battle-list';
    status.className='battle-status';
    const empty=el('div','Aucune demande en attente','ledger-empty');
    dlg.append(empty);
    let roster=[];
    function decorate(){
      for(const card of dlg.querySelectorAll('.hero-ink > .review-card,.bag-reviews .hero-ink > div,.incantation,.physical-decisions [data-author],details.hero-ink,.review-card[data-member]')){
        if(card.querySelector(':scope > .ledger-person,:scope > summary > .ledger-person'))continue;
        const matches=roster.filter(h=>card.dataset.author?h.id===card.dataset.author:
          card.dataset.rank?h.journal_rank===Number(card.dataset.rank):card.dataset.member===name(h));
        if(matches.length!==1)continue;
        const hero=matches[0];
        const label=el('span',null,'ledger-person'),face=el('span','♟');
        label.append(face,el('strong',name(hero)));
        label.style.setProperty('--hero-ink',heroColor(hero.journal_rank)||'#efc57c');
        if(card.tagName==='DETAILS')card.querySelector('summary').prepend(label);
        else card.prepend(label);
        const path=hero.portrait_url;
        if(!path)continue;
        get(CharacterPortrait.signed(db,cid,path)).catch(()=>null).then(data=>{
          if(!data?.signedUrl||!face.isConnected)return;
          const img=el('img');
          img.alt='';
          img.onload=()=>face.replaceChildren(img);
          img.src=data.signedUrl;
        });
      }
    }
    const observer=new MutationObserver(records=>{
      if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1)))decorate();
    });
    observer.observe(dlg,{childList:true,subtree:true});
    get(db.from('characters').select('id,first_name,last_name,journal_rank,portrait_url')
      .eq('campaign_id',cid).eq('status','active')).then(rows=>{roster=rows;decorate();}).catch(()=>{});
    dlg.addEventListener('close',onClose);
    return {win:dlg,title,body,status,toggle:el('button'),show(){},
      counts(values){
        const tabs=dlg.querySelector('.decision-tabs');
        empty.hidden=values[[...tabs.children].findIndex(b=>b.getAttribute('aria-pressed')==='true')]!==0;
        if(tabs.nextSibling!==empty)tabs.after(empty);
      },
      stop(){observer.disconnect();dlg.removeEventListener('close',onClose);dlg.close();dlg.remove();}};
  }
  // La tuile fermée ne charge que le total. Les lecteurs métier vivent avec la fenêtre.
  function dashboard(dashboard,cid){
    const tile=dashboard.querySelector('[data-approvals]');
    if(!tile)return;
    const badge=tile.querySelector('small'),room=el('div',null,'dashboard-orders');
    dashboard.append(room);
    let orders,game,state,writing=false,epoch=0,stopped=false;
    let closeBoard,frame;
    function openBoard(pawns){
      if(closeBoard||!game)return;
      const host=el('section',null,'wb-prep');
      frame.win.append(host);
      closeBoard=()=>{
        pawns.aim?.exit?.();
        dispose();
        host.remove();
        closeBoard=null;
      };
      const dispose=Whiteboard.mount(host,{id:cid},game,true,closeBoard,pawns);
    }
    function close(){
      closeBoard?.();
      ++epoch;
      orders?.stop();
      frame=null;
      orders=state=null;
    }
    function total(n){known=true;badge.textContent=n+' en attente';}
    let reading=false,queued=false,desired,known=false;
    async function sync(session,invalidated=false){
      if(stopped)return;
      desired=session;
      if(reading){
        queued ||= invalidated || game?.id!==session?.id || !!orders;
        return;
      }
      reading=true;
      try{await refresh(session);}
      finally{
        reading=false;
        if(queued&&!stopped){queued=false;sync(desired);}
      }
    }
    async function refresh(session){
      if(stopped)return;
      if(game?.id!==session?.id)close();
      game=session;
      const ticket=++epoch;
      try{
        if(!orders){
          const q=db.rpc('approval_total',{cid});
          const n=await get(q.abortSignal?.(AbortSignal.timeout(12000))||q);
          if(ticket===epoch)total(n);
        }else if(game && !writing){
          const next=await get(db.rpc('combat_read',{p_session:game.id,p_known:state?.sync_key??state?.revision??null}));
          if(ticket===epoch && next){state=next;orders.sync(state);}
        }
      }catch(e){if(ticket===epoch&&!known)badge.textContent='Actualisation indisponible';}
    }
    async function decide(action,args,request=crypto.randomUUID(),fight=state?.fight){
      if(!game||!orders||writing||!fight)return;
      const current=orders;
      writing=true;
      ++epoch;
      try{
        await get(db.rpc('attack_action',{p_session:game.id,p_request:request,p_action:action,p_data:{fight,...args}}));
      }catch(e){current.status.textContent=e.message;}
      finally{writing=false;if(current===orders)sync(game);}
    }
    tile.onclick=async()=>{
      if(orders){orders.show(true);return;}
      tile.disabled=true;
      try{await loadAssets('board');}
      catch(e){if(!stopped)document.getElementById('dashboardStatus').textContent=e.message;return;}
      finally{tile.disabled=false;}
      if(stopped||!room.isConnected||orders)return;
      ++epoch;
      const bags={campaign:cid,dashboard:true,total,refresh:()=>sync(game)};
      bags.refreshCombat=bags.refresh;
      frame=bags.frame=register(cid,close);
      const pawns={openZone:()=>openBoard(pawns)};
      orders=Combat.actionWindow(room,document.createDocumentFragment(),BattleActions.mount(decide),game,
        {sync:()=>sync(game)},pawns,bags);
      orders.show(true);
      if(!game)orders.status.textContent='Aucune session active.';
      await sync(game);
    };
    return {sync,close,stop(){stopped=true;close();room.remove();}};
  }
  return {button,launch,dashboard,spellReviews,describe};
})();
