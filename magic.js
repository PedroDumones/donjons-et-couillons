window.Grimoire=(()=>{
  const n=(...args)=>dcNode(...args);
  // Le catalogue est chargé après les scripts de la table.
  function schoolName(key) {
    if (key==='reset') return 'Réinitialiser le paquet';
    return TalentCatalog.attributes.flatMap(a=>a.skills).find(([k])=>k===key)?.[1]||key;
  }
  function button(text,fn) {
    const b=n('button','',text);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  // Une commande incertaine garde son UUID jusqu'à la confirmation.
  function channel(session,hero,journal,status,render) {
    let busy=false,stopped=false,epoch=0;
    let reading=false,signature,painted,pending=false;
    status.dataset.phase='loading';
    async function read(delta) {
      if (stopped || busy || document.hidden) return;
      if(reading){if(typeof delta!=='function')pending=true;return;}
      pending=false;
      reading=true;
      const ticket=++epoch;
      try {
        const direct=()=>db.rpc('magic_read',{p_session:session?.id||null,p_hero:hero})
          .abortSignal(AbortSignal.timeout(10000));
        const {data,error}=await (typeof delta==='function'?delta(direct):direct());
        if (stopped || epoch!==ticket) return;
        if (error) throw error;
        if (status.dataset.offline) { status.replaceChildren(); delete status.dataset.offline; }
        status.dataset.phase='ready';
        const next=JSON.stringify(data.orders?.map(o=>[o.id,o.version]));
        const snapshot=JSON.stringify(data);
        if(typeof delta==='function' && snapshot===painted)return;
        const redraw=()=>{
          if(!stopped&&epoch===ticket){render(data);painted=snapshot;}
        };
        if(signature!==undefined && next!==signature && journal?.afterRead &&
            data.orders?.some(o=>o.initial||o.effects?.length))journal.afterRead(redraw);
        else if(journal?.afterDice)journal.afterDice(redraw);
        else redraw();
        signature=next;
      } catch {
        if (ticket===epoch && !stopped) {
          status.dataset.phase='retry';
          session?.clock?.incident?.();
          status.dataset.offline='1';
          status.textContent='Grimoire indisponible · nouvelle lecture en cours';
        }
      } finally {
        if(ticket===epoch){reading=false;if(pending&&!stopped)read();}
      }
    }
    async function send(action,data,done) {
      if (busy || stopped || !session) return;
      const request={p_session:session.id,p_request:crypto.randomUUID(),p_action:action,p_data:data};
      busy=true;
      reading=false;
      ++epoch;
      delete status.dataset.offline;
      async function submit() {
        if (stopped) return;
        status.textContent='Transmission…';
        let result;
        try {
          result=await db.rpc('magic_action',request).abortSignal(AbortSignal.timeout(12000));
        } catch { result={status:0}; }
        if (stopped) return;
        if (result.status===0 || result.status>=500) {
          status.replaceChildren('Réponse incertaine. ',button('Vérifier la commande',submit));
          return;
        }
        busy=false;
        status.textContent=result.error?.message||'';
        if (!result.error) {
          session.clock?.emit('magic');
          done?.();
        }
        journal.sync();
        await read();
      }
      await submit();
    }
    const unwatch=!hero && session?.clock?.watch('magic',read,3000,8500);
    const timer=unwatch?null:setInterval(read,3000);
    if(!unwatch)document.addEventListener('visibilitychange',read);
    return {read,send,stop(){
      stopped=true;
      unwatch?.();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',read);
    }};
  }
  const key=o=>({id:o.id,version:o.version});
  function entry(o) {
    const item=n('article','incantation');
    item.append(n('strong','',o.name+' · '+schoolName(o.school)));
    if (o.school!=='reset') item.append(n('p','',o.description));
    for (const [label,r] of [['Jet',o.initial],['Relance',o.retry]]) {
      if (r) item.append(n('p',r.success?'pass':'fail',label+' · '+r.die+' / '+r.threshold+' · '+(r.success?'Réussite':'Échec')));
    }
    return item;
  }
  function master(host,session,journal,count,pawns={}) {
    const status=n('small','battle-status'),list=n('div');
    host.append(status,list);
    const drafts=new Map();
    const api=channel(session,null,journal,status,({orders,roster=[]})=>{
      const active=orders.filter(o=>o.phase!=='rescue' && o.school!=='reset');
      for(const field of list.querySelectorAll('[data-effect]')){
        if(!field.disabled) drafts.set(field.dataset.effect,field.value);
      }
      for(const id of drafts.keys()) if(!active.some(o=>id.startsWith(o.id+'/'))) drafts.delete(id);
      const versions=new Set(active.map(o=>o.version));
      for (const old of [...list.children]) if (!versions.has(old.dataset.version)) old.remove();
      for (const o of active) {
        if ([...list.children].some(el=>el.dataset.version===o.version)) continue;
        const row=entry(o),tools=n('div','battle-tools');
        row.dataset.version=o.version;
        row.dataset.when=o.created_at||'';
        row.dataset.rank=o.journal_rank;
        tintHero(row,o.journal_rank);
        const skip=n('input');skip.type='checkbox';
        if(['pending','aim','rolled','base'].includes(o.phase)&&!['reset','healing_magic','magical_arts'].includes(o.school)){
          const label=n('label','','Sort inesquivable ');label.append(skip);row.append(label);
        }
        const decide=(act,args)=>api.send(act,{...args,unavoidable:skip.checked});
        const cmd=(title,act)=>button(title,()=>decide(act,key(o)));
        const selected=window.Spellcraft?.decisions(o,row,roster,decide,pawns);
        if(['effects','base','aim'].includes(o.phase)){
          for(const field of row.querySelectorAll('[data-effect]'))
            if(!field.disabled&&drafts.has(field.dataset.effect))field.value=drafts.get(field.dataset.effect);
          list.append(row);
          continue;
        }
        if (o.phase==='pending') {
          const form=n('form','battle-tools');
          function number(title,min,max,value) {
            const field=n('input'),label=n('label','',title);
            Object.assign(field,{type:'number',min,max,step:1,value});
            label.append(field);
            form.append(label);
            return field;
          }
          if (o.school!=='reset') {
            const arts=o.school==='magical_arts';
            const price=number('Coût PM',0,2147483647,arts?0:1);
            const balance=n('small','balance');
            row.append(balance);
            price.required=true;
            price.disabled=arts||!!o.prepared;
            if(o.prepared){
              price.value=o.prepared.cost;
              row.append(n('small','',Modules.describe(o.prepared)));
            }
            const mod=number('Modificateur',-100,100,'');
            mod.placeholder='En cours';
            const accept=n('button','','Accepter');
            accept.type='submit';
            form.append(accept);
            form.onsubmit=e=>{
              e.preventDefault();
              decide('accept',{...key(o),cost:price.valueAsNumber,...(selected?{targets:selected()}:{}),modifier:mod.value===''?null:mod.valueAsNumber});
            };
            row.append(form);
          } else tools.append(cmd('Accepter','accept'));
          tools.append(cmd('Refuser','reject'));
        } else {
          tools.append(cmd(o.retry?'Retenir la relance':'Confirmer le jet','keep'),
            o.retry?cmd('Retenir le jet initial','original'):cmd('Relancer','retry'));
        }
        row.append(tools);
        list.append(row);
      }
      for (const row of list.children) {
        const balance=row.querySelector('.balance');
        if (balance) balance.textContent='Réserve actuelle · '+active.find(o=>o.version===row.dataset.version).mp+' PM';
      }
      if((pawns.preview&&!versions.has(pawns.preview.version))||(!pawns.preview&&active.some(o=>o.preview))){
        pawns.aim?.exit?.();
        pawns.preview=[...list.querySelectorAll('.spell-decisions')].find(box=>box.zone)?.zone;
        pawns.redraw?.();
      }
      count(active.reduce((sum,o)=>sum+(o.effects?.length||1),0));
    });
    api.read();
    return {reload:api.read,stop(){api.stop();pawns.aim?.exit?.();pawns.preview=null;pawns.redraw?.();}};
  }
  function book(host,session,journal,hero=null,pawns={}) {
    const frame=Combat.floating(host,document.createDocumentFragment(),true);
    const {toggle,win,body,status}=frame;
    const gauge=n('div','mana'),summary=n('strong'),tabs=n('div','battle-tools');
    const free=n('section'),gifts=n('section'),orders=n('section'),form=n('form');
    const school=n('select'),descr=n('textarea'),price=n('small');
    school.setAttribute('aria-label','École');
    descr.setAttribute('aria-label','Description du sort');
    Object.assign(descr,{placeholder:'Décrivez votre intention au MJ…',maxLength:1000,required:true,rows:3});
    const propose=n('button','','Proposer au MJ');
    propose.type='submit';
    form.append(school,price,descr,propose);
    const reset=button('Demander un nouveau paquet',()=>api.send('reset',{}));
    if (session) free.append(form,reset);
    else free.append(n('p','','Consultation hors session · rejoignez la table pour proposer un sort.'));
    const aimHost=n('div','spell-aim'),defences=n('div'),castBox=n('section','spell-ready');
    const aim=session&&window.Spellcraft?.targeting(aimHost,pawns,host);
    let current,chosen;
    const cast=button('Lancer',()=>{
      if(!chosen)return;
      const target=aim.data();
      if(!target)return;
      api.send(chosen.edition?'saved':'cast',chosen.edition?
        {saved:chosen.id,edition:chosen.edition,...target}:{school:chosen.school,talent:chosen.id,...target},()=>{aim.reset();chosen=null;castBox.replaceChildren();aimHost.hidden=true;});
    });
    function prepare(t,shape='single'){
      chosen=t;
      aim.reset();aim.setup(t.school,current,shape);
      const cancel=button('Annuler la préparation',()=>{
        aim.reset();chosen=null;castBox.replaceChildren();aimHost.hidden=true;
      });
      castBox.replaceChildren(n('strong','',schoolName(t.school)+' · '+t.name),cast,cancel);
      cast.textContent=t.edition?(shape==='single'?'Lancer':'Soumettre la zone')+' · '+t.cost+' PM':t.school==='magical_arts'?'Lancer gratuitement':shape==='single'?'Lancer · 1 PM':'Soumettre au MJ · 1 PM';
      castBox.scrollIntoView({block:'nearest'});
    }
    function tab(t) {
      chosen=null;
      castBox.replaceChildren();
      if(aim){
        aim.reset();
        if(t)aimHost.hidden=true;
        else if(current)aim.setup(school.value,current);
      }
      gifts.hidden=!t;
      free.hidden=t;
      tabs.firstChild.setAttribute('aria-pressed',String(!t));
      tabs.lastChild.setAttribute('aria-pressed',String(t));
    }
    tabs.append(button('Sort libre',()=>tab(false)),button('Talents',()=>tab(true)));
    tab(false);
    const values=n('div','schools');
    const custom=n('details','spell-library');
    body.append(gauge,summary,defences,values,tabs,custom,aimHost,castBox,free,gifts,orders);
    custom.hidden=true;
    if(!session)aimHost.hidden=true;
    if(aim)win.querySelector('[aria-label="Fermer le grimoire"]').addEventListener('click',aim.pause);
    let lastSkills,lastOrders,lastSaved;
    school.onchange=()=>{if(aim&&!free.hidden)aim.setup(school.value,current);price.textContent=school.value==='magical_arts'?'Arts magiques · 0 PM':'1 PM par défaut · coût fixé par le MJ';};
    const api=channel(session,hero,journal,status,data=>{
      const rosterChanged=JSON.stringify(current?.roster)!==JSON.stringify(data.roster);
      current=data;
      const saved=JSON.stringify(data.saved);
      if(aim && lastSaved!==saved){
        lastSaved=saved;
        custom.hidden=!data.saved?.length;
        custom.replaceChildren(n('summary','','Sorts personnalisés approuvés'));
        for(const row of data.saved||[]){
          const s=row.spec;
          custom.append(button(s.name+' · '+s.cost+' PM',()=>{
            tab(true);
            prepare({...s,id:row.id,edition:row.edition},s.shape);
          }),n('small','',Modules.describe(s)+' · '+s.description));
        }
        if(chosen?.edition&&!data.saved?.some(row=>row.edition===chosen.edition))tab(false);
      }
      gauge.textContent=data.mp+' / '+data.max+' PM';
      gauge.style.setProperty('--mana',(data.max?100*data.mp/data.max:0)+'%');
      summary.textContent='♠  '+data.remaining+' / 52 cartes restantes';
      const skills=JSON.stringify([data.skills,data.talents]);
      if (lastSkills!==skills) {
        lastSkills=skills;
        const choice=school.value;
        school.replaceChildren();
        values.replaceChildren();
        for(const s of data.skills) {
          const name=schoolName(s.key);
          values.append(n('span','',name),n('b','',s.value+' %'));
          school.add(new Option(name,s.key));
        }
        if (data.skills.some(s=>s.key===choice)) school.value=choice;
        school.onchange();
        gifts.replaceChildren();
        if(aim)Spellcraft.builder(gifts,data,schoolName,prepare,()=>{
          chosen=null;castBox.replaceChildren();aim.reset();aimHost.hidden=true;
        });
        const library=n('details','spell-library');
        library.append(n('summary','','Talents débloqués · '+data.talents.length));
        if(!session)library.open=true;
        const groups=new Map();
        for(const t of data.talents){
          if(!groups.has(t.school)){
            const group=n('details');
            group.append(n('summary','',schoolName(t.school)));
            library.append(group);groups.set(t.school,group);
          }
          const period=t.frequency==='daily'?' · quotidien':t.frequency==='weekly'?' · hebdomadaire':'';
          groups.get(t.school).append(n('strong','',t.name+period),n('p','',t.description));
        }
        const arts=data.talents.filter(t=>t.school==='magical_arts');
        if(aim&&arts.length){
          const box=n('details','spell-library');
          box.append(n('summary','','Arts magiques · gratuits'));
          for(const t of arts){
            const use=button(t.name,()=>prepare(t));
            use.disabled=!!(t.frequency&&t.used);use.title=t.description;box.append(use);
          }
          gifts.append(box);
        }
        gifts.append(library);
      }
      if (!session) return;
      if(aim&&rosterChanged&&(chosen||!free.hidden))aim.roster(data);
      const sig=JSON.stringify([data.orders,data.remaining,data.defences]);
      if (lastOrders===sig) return;
      lastOrders=sig;
      reset.disabled=data.orders.some(o=>o.school==='reset');
      defences.replaceChildren();
      for(const d of data.defences||[]){
        const part=n('article','incantation');
        part.append(n('strong','',schoolName(d.school)+' · défense'));
        const defend=(text,action)=>button(text,()=>api.send(action,{...key(d),target:d.target}));
        if(d.dodge==='asked')part.append(defend('Esquiver','evade'));
        if(d.iron>0)part.append(defend('Corps de fer','iron'));
        defences.append(part);
      }
      const waiting=data.orders.filter(o=>o.phase==='rescue').length;
      toggle.textContent='✦ Grimoire'+(data.defences?.length?' · Défense !':'')+(waiting?' · Secours '+waiting:'');
      frame.title.textContent=toggle.textContent;
      orders.replaceChildren();
      for(const o of data.orders) {
        const row=entry(o);
        if (o.phase==='rescue') {
          const draw=button(data.remaining?'Tirer une carte':'Paquet vide',()=>api.send('draw',key(o)));
          draw.disabled=!data.remaining;
          row.append(draw,button('Accepter l’échec',()=>api.send('pass',key(o))));
        } else row.append(n('small','',o.phase==='rolled'?o.cost+' PM · verdict du MJ attendu':o.phase==='effects'?'Effets à valider par le MJ':'En attente du MJ'));
        orders.append(row);
      }
    });
    form.onsubmit=e=>{
      e.preventDefault();
      if (!descr.value.trim()) return;
      const text=descr.value;
      const target=aim?aim.data():{};
      if(!target)return;
      api.send('propose',{school:school.value,description:text,...target},()=>{aim?.reset(); if (descr.value===text) descr.value=''; });
    };
    const observer=new MutationObserver(()=>{ if (!host.isConnected) stop(); });
    if (!session) observer.observe(document.body,{subtree:true,childList:true});
    if(session?.clock)toggle.addEventListener('click',()=>session.clock.wake('magic'));
    function stop(){ if(aim)aim.stop();observer.disconnect(); api.stop(); frame.stop(); }
    api.read();
    function offensive(id){
      if(!current?.roster?.some(t=>t.id===id&&t.enemy&&!t.secret))return [];
      const items=[];
      function add(t,shape){
        const cost=t.edition?t.cost:1;
        items.push([schoolName(t.school)+' · '+t.name+' · '+Spellcraft.shapes[shape]+' · '+cost+' PM',point=>{
          if(!current.roster.some(x=>x.id===id&&x.enemy&&!x.secret))throw Error('Cible indisponible');
          frame.show(true);
          tab(true);prepare(t,shape);aim.preset(id,point);
          castBox.scrollIntoView({block:'nearest'});
        },current.mp<cost?'PM insuffisants':'']);
      }
      for(const t of current.talents.filter(t=>t.family==='magic_damage'&&t.school!=='healing_magic')){
        if(current.talents.some(v=>v.school===t.school&&v.family===t.family&&v.threshold>t.threshold))continue;
        for(const shape of Object.keys(Spellcraft.shapes))if(Spellcraft.canShape(current,t.school,shape))add(t,shape);
      }
      for(const r of current.saved||[])if(r.spec.kind==='damage')
        add({...r.spec,id:r.id,edition:r.edition},r.spec.shape);
      for(const s of current.skills.filter(s=>s.key!=='magical_arts'&&s.key!=='healing_magic')){
        items.push(['Sort libre · '+schoolName(s.key)+' · coût fixé par le MJ',point=>{
          frame.show(true);tab(false);school.value=s.key;school.onchange();
          aim.setup(s.key,current,'single');aim.preset(id,point);descr.focus();
        }]);
      }
      return items;
    }
    return {button:toggle,stop,offensive};
  }
  const rank=p=>({11:'Valet',12:'Dame',13:'Roi',14:'As'}[p.rank]||p.rank);
  const verdict=p=>p.healing?'Soin · '+p.healing+' PV proposés':p.saved?'Sort sauvé':'Échec aggravé';
  const caption=p=>[p.name,p.school,rank(p)+' '+p.suit,verdict(p)].join(' · ');
  function card(p) {
    const scene=n('section','card-reveal '+(p.saved?'saved':'worse'));
    const flip=n('article','card-flip');
    const face=n('span','card-face');
    face.append(n('b','',rank(p)),n('i','',p.suit));
    flip.append(n('span','card-back','✧'),face);
    scene.append(n('strong','',p.name),n('small','',p.school),flip,n('strong','',verdict(p)));
    return scene;
  }
  return {master,book,card,caption,schoolName};
})();
