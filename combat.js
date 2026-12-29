// Le serveur construit deux projections distinctes. Les joueurs ne reçoivent aucun modèle.
window.Combat = (() => {
  const n = (...args) => dcNode(...args);
  function button(text, fn) {
    const b = n('button','',text);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  // Seule la géométrie est persistée. Les décisions et saisies restent dans la session.
  function floating(room,actions,book=false,music=false,travel=false,shop=false,rogue=false,bard=false) {
    const key=bard?'dc.bard.geometry.v1':rogue?'dc.rogue.geometry.v1':shop?'dc.market.geometry.v1':travel?'dc.travel.geometry.v1':music?'dc.music.geometry.v1':book?'dc.book.geometry.v1':'dc.actions.geometry.v1';
    const win=n('section','battle orders'), bar=n('header'), title=n('strong');
    const body=n('div','battle-list'), status=n('div','battle-status');
    const toggle=button('Approbations',()=>show(win.hidden || win.classList.contains('compact')));
    const reduce=button('−',()=>collapse(!win.classList.contains('compact')));
    const reset=button('↺',()=>{ geometry={}; collapse(false); save(); });
    const close=button('×',()=>show(false));
    win.hidden=toggle.hidden=true;
    win.setAttribute('aria-label','Approbations');
    status.setAttribute('role','status');
    title.title='Déplacer la fenêtre';
    reset.title='Réinitialiser la fenêtre';
    close.title='Fermer les approbations';
    for (const b of [reset,close]) b.setAttribute('aria-label',b.title);
    bar.append(title,reduce,reset,close);
    win.append(bar,status,body);
    room.append(win);
    actions.prepend(toggle);
    if(rogue){
      win.setAttribute('aria-label','L’Art des mains sales');
      close.title='Fermer le registre';
      close.setAttribute('aria-label',close.title);
    }
    if(shop){
      win.setAttribute('aria-label','Boutique');
      close.title='Masquer la boutique';
      close.setAttribute('aria-label',close.title);
    }
    if(travel){
      win.classList.add('travel-window');
      win.setAttribute('aria-label','Journal de bord');
      title.textContent=toggle.textContent='📔 Journal de bord';
      toggle.hidden=false;
      toggle.className='hero-tool';
      close.title='Fermer le journal de bord';
      close.setAttribute('aria-label',close.title);
    }
    if (book) {
      win.classList.add('spellbook');
      win.setAttribute('aria-label','Grimoire');
      title.textContent=toggle.textContent='✦ Grimoire';
      toggle.hidden=false;
      close.title='Fermer le grimoire';
      close.setAttribute('aria-label',close.title);
    }
    if(music){
      win.classList.add('music-window');
      win.setAttribute('aria-label','Ambiance musicale');
      title.textContent='Ambiance musicale';
      toggle.textContent='♫ Ambiance';
      toggle.hidden=false;
      close.title='Fermer la fenêtre musicale';
      close.setAttribute('aria-label',close.title);
    }
    let geometry={}, drag;
    try { geometry=JSON.parse(localStorage.getItem(key))||{}; } catch {}
    function save() {
      try { localStorage.setItem(key,JSON.stringify(geometry)); } catch {}
    }
    function layout() {
      const w=Math.min(innerWidth-12,Math.max(280,geometry.w||(bard?510:rogue?540:shop?630:travel?680:book?420:350)));
      const h=Math.min(innerHeight-12,Math.max(170,geometry.h||innerHeight*(bard || book || travel || shop || rogue ? 0.75 : 0.40)));
      const x=geometry.x??(innerWidth>=1040?Math.round(Math.max(320,Math.min(520,innerWidth*.25)))+8:6);
      const y=geometry.y??(music?94:innerHeight-h-12);
      Object.assign(win.style,{width:w+'px',height:h+'px',left:Math.max(6,Math.min(innerWidth-w-6,x))+'px',
        top:Math.max(6,Math.min(innerHeight-(win.classList.contains('compact')?50:h)-6,y))+'px'});
    }
    function collapse(value) {
      win.classList.toggle('compact',value);
      reduce.textContent=value?'＋':'−';
      reduce.title=(value?'Développer ':'Réduire ')+(bard?'le livre des ménestrels':rogue?'le registre':shop?'la boutique':travel?'le journal de bord':music?'la fenêtre musicale':book?'le grimoire':'les approbations');
      reduce.setAttribute('aria-label',reduce.title);
      layout();
    }
    function show(value) {
      win.hidden=!value;
      toggle.setAttribute('aria-expanded',String(value));
      if (value) collapse(false);
    }
    bar.onpointerdown=e=>{
      if (e.button!==0 || e.target.closest('button')) return;
      bar.setPointerCapture(e.pointerId);
      drag={x:e.clientX-win.offsetLeft,y:e.clientY-win.offsetTop};
    };
    bar.onpointermove=e=>{
      if (!drag) return;
      geometry.x=e.clientX-drag.x;
      geometry.y=e.clientY-drag.y;
      layout();
    };
    bar.onlostpointercapture=()=>{drag=null; save();};
    const observer=new ResizeObserver(()=>{
      if (win.hidden || win.classList.contains('compact')) return;
      geometry.w=win.offsetWidth;
      geometry.h=win.offsetHeight;
      save();
    });
    observer.observe(win);
    window.addEventListener('resize',layout);
    return {body,status,title,toggle,win,show,stop(){
      observer.disconnect();
      window.removeEventListener('resize',layout);
      toggle.remove();
      win.remove();
    }};
  }
  function actionWindow(room,actions,strikes,session,journal,pawns,bags) {
    const frame=bags.frame||floating(room,actions);
    const {body,status,title,toggle,show}=frame;
    const spells=n('div','magic-decisions');
    const physical=n('div','physical-decisions');
    body.append(spells,physical);
    const tabs=n('nav','decision-tabs'), reviews=n('div','battle-list bag-reviews');
    const actionsTab=button('',()=>select(false)), approvalsTab=button('',()=>select(true));
    const people=n('div','battle-list hero-reviews');
    const peopleTab=button('',()=>select('people'));
    const books=n('div','battle-list hero-reviews');
    const bookTab=button('',()=>select('books'));
    const library=n('div','battle-list hero-reviews');
    const customTab=button('',()=>select('saved'));
    let countPeople=0,countBooks=0,countSaved=0;
    tabs.append(actionsTab,approvalsTab,peopleTab,bookTab,customTab);
    frame.win.insertBefore(tabs,status);
    frame.win.append(reviews,people,books,library);
    let countMagic=0, countBags=0, fight,snapshot, latest={};
    function select(review){
      body.hidden=status.hidden=!!review;
      reviews.hidden=review!==true;
      library.hidden=review!=='saved';
      customTab.setAttribute('aria-pressed',String(!library.hidden));
      books.hidden=review!=='books';
      bookTab.setAttribute('aria-pressed',String(!books.hidden));
      people.hidden=review!=='people';
      peopleTab.setAttribute('aria-pressed',String(!people.hidden));
      actionsTab.setAttribute('aria-pressed',String(!review));
      approvalsTab.setAttribute('aria-pressed',String(!reviews.hidden));
    }
    // Entre deux onglets du MJ, seule une invitation à relire les données circule.
    let changes=window.BroadcastChannel && new BroadcastChannel('dc.approvals.'+bags.campaign);
    let counts=[],bardCount=0;
    if(session&&pawns){
      const requests=n('div','bard-reviews');
      body.prepend(requests);
      pawns.bardReviews=(rows,open)=>{
        requests.replaceChildren(...rows.map(h=>button('Ménestrels · '+h.name,()=>open(h.id))));
        bardCount=rows.length;
        counters();
      };
    }
    function counters(){
      const pending=bardCount+countMagic+(latest.attacks||[]).filter(a=>['pending','selecting'].includes(a.status)).length;
      actionsTab.textContent='Combat · '+pending;
      approvalsTab.textContent='Objets · '+countBags;
      bookTab.textContent='Encyclopédie · '+countBooks;
      peopleTab.textContent='Personnages · '+countPeople;
      customTab.textContent='Sorts · '+countSaved;
      const next=[pending,countBags,countPeople,countBooks,countSaved];
      if(next.some((value,i)=>value<counts[i]))changes?.postMessage('refresh');
      counts=next;
      frame.counts?.(counts);
      bags.total?.(pending+countBags+countPeople+countBooks+countSaved);
      title.textContent=toggle.textContent='Approbations · '+(pending+countBags+countPeople+countBooks+countSaved);
      toggle.hidden=!latest.active && !pending && !countBags && !countPeople && !countBooks && !countSaved && !bags.refresh;
    }
    if(frame.counts)tabs.addEventListener('click',()=>frame.counts(counts));
    select(false);
    tabs.addEventListener('click',()=>{
      if(!reviews.hidden)approvals?.reload();
      else if(!body.hidden)magic?.reload();
      else characters?.reload();
    });
    counters();
    const approvals=window.Inventory?.approvals(reviews,count=>{
      countBags=count;
      counters();
    },bags.refresh);
    const receive=window.Modules?.spellReviews(library,bags.campaign,n=>{countSaved=n;counters();},()=>characters.reload());
    const characters=window.HeroReviews?.mount(room,bags.campaign,true,bags.refresh,people,total=>{
      countPeople=total;
      counters();
    },window.Encyclopedia?.reviewPanel(books,bags.campaign,total=>{
      countBooks=total;
      counters();
    }),(heroes,rows)=>{
      receive?.(rows);
      if(bags.dashboard)bags.update(heroes.map(h=>({id:h.id,first_name:h.name,journal_rank:h.rank})));
    },bags.rogueDecision,bags.natureDecision);
    bags.refreshRequests=()=>characters?.invalidate();
    let ranks=new Map();
    function colors(){
      for(const row of physical.querySelectorAll('[data-author]'))tintHero(row,ranks.get(row.dataset.author));
    }
    bags.update=heroes=>{
      ranks=new Map(heroes.map(h=>[h.id,h.journal_rank]));
      colors();
      approvals?.update(heroes);
    };
    // Les listes métier gardent leurs propres nœuds et formulaires.
    // Les deux flux partagent l'ordre visuel de la grille, à la microseconde.
    function chronology(){
      const dates=new Map((latest.attacks||[]).filter(a=>['pending','selecting'].includes(a.status))
        .map(a=>[a.id,a.created_at||'']));
      const time=s=>s?(Date.parse(s)*1000+Number((s.match(/\.(\d+)/)?.[1]||'').padEnd(6,'0').slice(3,6))):0;
      const entries=[...spells.querySelectorAll('[data-when]')].map(row=>[row,time(row.dataset.when)]);
      for(const row of physical.children){
        if(dates.has(row.dataset.key))entries.push([row,time(dates.get(row.dataset.key))]);
        else row.style.order='';
      }
      entries.sort((a,b)=>a[1]-b[1]).forEach(([row],i)=>row.style.order=i-entries.length);
    }
    const magic=session && window.Grimoire?.master(spells,session,journal,count=>{
      countMagic=count;
      sync(latest);
      chronology();
    },pawns);
    function sync(state) {
      latest=state;
      counters();
      if (!state.active) {
        if (toggle.hidden) show(false);
        fight=snapshot=null;
        physical.replaceChildren();
        status.replaceChildren();
        return;
      }
      const list=state.attacks||[];
      if (fight!==state.fight) {
        fight=state.fight;
        physical.replaceChildren();
        if(!bags.dashboard && frame.win.hidden && innerWidth>=1040) show(true);
      }
      const next=JSON.stringify([fight,list,state.options,state.heroes]);
      if (next===snapshot) return;
      const scroll=body.scrollTop;
      const focused=body.contains(document.activeElement)?document.activeElement:null;
      const anchor=focused?.closest('[data-key],[data-version]') || (scroll>0 &&
        [...body.querySelectorAll('[data-key],[data-version]')].find(row=>row.getBoundingClientRect().bottom>body.getBoundingClientRect().top));
      const top=anchor && anchor.getBoundingClientRect().top;
      strikes.manage(physical,state,colors);
      colors();
      chronology();
      if (focused?.isConnected && document.activeElement!==focused) focused.focus({preventScroll:true});
      if (anchor?.isConnected) body.scrollTop+=anchor.getBoundingClientRect().top-top;
      else body.scrollTop=scroll;
      snapshot=next;
    }
    if(changes)changes.onmessage=()=>{
      characters?.reload();
      approvals?.reload();
      magic?.reload();
      bags.refreshCombat?.();
    };
    return {sync,status,show,stop(){ changes?.close(); changes=null; characters?.stop(); approvals?.stop(); magic?.stop(); frame.stop(); }};
  }
  function mount(room, actions, session, mj, journal, pawns={}, bags={}) {
    const panel = n('section','battle');
    panel.hidden = true;
    const toggle = button('⚔ Combat',()=>open(panel.hidden));
    const launch = button('Lancer un combat',()=>send('start'));
    toggle.hidden = launch.hidden = true;
    actions.prepend(toggle);
    if (mj) actions.prepend(launch);
    const head = n('header'), tabs = n('nav'), status = n('div','battle-status'), body = n('div','battle-list');
    status.setAttribute('role','status');
    const heading=n('strong','','⚔ Salle de guerre');
    heading.setAttribute('role','status');
    let confirmationTimer;
    function clearConfirmation(){
      clearTimeout(confirmationTimer);
      if (confirmationTimer) heading.textContent='⚔ Salle de guerre';
      confirmationTimer=null;
    }
    head.append(heading,button('Fermer',()=>open(false)));
    panel.append(head,tabs,status,body);
    room.append(panel);
    let state, stopped=false, writing=false, reading=false, ticket=0, tab='fight', editing=false;
    // Une seule révision par combat. Les autres modules gardent leurs propres flux.
    const queue=[], pendingKeys=new Set();
    let draining=false, signalDue=false, journalDue=false, boardDue=false, focusDue=null;
    // Regrouper les conséquences des commandes partageant la même révision.
    function flush(){
      if(stopped)return;
      if(signalDue)bags.announce?.();
      if(journalDue)journal.sync();
      if(focusDue)pawns.reveal?.(focusDue);
      else if(boardDue)pawns.refresh?.();
      if(boardDue||focusDue)pawns.refreshRogue?.();
      boardDue=journalDue=signalDue=false;
      focusDue=null;
    }
    function boardControls(){
      const pending=!!pawns.boardPending?.();
      for(const b of panel.querySelectorAll('[data-board-action]')){
        if(b.form?.dataset.saving)continue;
        b.disabled=pending;
        b.setAttribute('aria-busy',String(pending));
        b.textContent=pending?'Tableau…':b.dataset.boardAction;
      }
    }
    pawns.boardChanged=()=>{
      boardControls();
      room.dispatchEvent(new Event('dc-board-phase'));
    };
    function needsBoard(b){
      b.dataset.boardAction=b.textContent;
      return b;
    }
    function phase(value){
      panel.dataset.phase=value;
      panel.setAttribute('aria-busy',String(value==='loading'||value==='saving'));
    }
    phase('loading');
    toggle.hidden=false;toggle.disabled=true;toggle.textContent='⚔ Combat…';
    function schedule(key,execute){
      if(stopped||!state||pendingKeys.has(key))return Promise.resolve(false);
      const fight=state.fight;
      pendingKeys.add(key);
      return new Promise(resolve=>{
        queue.push({key,execute,resolve,fight});
        drain();
      });
    }
    async function drain(){
      if(draining)return;
      draining=true;
      phase('saving');
      try{
        while(queue.length&&!stopped){
          const job=queue.shift();
          let ok=false;
          try{
            if(state?.fight===job.fight)ok=await job.execute();
            else status.textContent='Combat modifié. Vérifiez la cible.';
          }catch(error){
            status.textContent=error.message||'Commande interrompue.';
            dirty=true;
          }finally{
            pendingKeys.delete(job.key);
            job.resolve(!!ok);
          }
          // Ne pas avancer la file sur une révision incertaine.
          if(!ok)break;
        }
      }finally{
        if(queue.length&&!stopped){
          status.append(' Autres commandes suspendues. Vérifiez le combat avant de les relancer.');
          open(true);
        }
        for(const job of queue.splice(0))job.resolve(false);
        pendingKeys.clear();
        draining=false;
        flush();
        phase(stopped?'closed':status.dataset.offline?'retry':'ready');
        if(dirty&&!stopped)poll();
      }
    }
    const targets=new Set();
    const strikes=BattleActions.mount(perform,targets);
    let dirty=false;
    bags.refreshCombat=()=>{
      if(reading||writing)dirty=true;
      else poll();
    };
    const orders=mj?actionWindow(room,actions,strikes,session,journal,pawns,bags):null;
    const chips=n('div','battle-tools chosen-targets');
    panel.insertBefore(chips,body);
    // La projection joueur ne fournit que les adversaires révélés et leurs dégâts cumulés.
    const rail=n('aside','enemy-rail');
    rail.hidden=true;
    rail.setAttribute('aria-label','Ennemis du combat');
    const rosterList=n('div','enemy-roster');
    const manage=button(mj?'Gérer les ennemis':'Attaques',()=>open(panel.hidden));
    rail.append(manage,rosterList);
    room.append(rail);
    const portraits=new Map();
    function syncRail(current=state) {
      const active=!!current?.active;
      room.classList.toggle('in-battle',active);
      rail.hidden=!active;
      const parent=active?rail:room;
      if (panel.parentNode!==parent) parent.append(panel);
      const roster=active?current.enemies.filter(e=>!e.removed && (mj || e.visible!==false)):[];
      const ids=new Set(roster.map(e=>e.id));
      for (const [id,row] of portraits) if (!ids.has(id)) {
        row.remove();
        portraits.delete(id);
      }
      rosterList.querySelector('p')?.remove();
      if (!roster.length && active) rosterList.append(n('p','','Aucun ennemi visible.'));
      for (const e of roster) {
        let row=portraits.get(e.id);
        if (!row) {
          row=n('article','enemy-entry');
          const face=mj?n('div'):button('',()=>pick(e.id,false));
          face.className='enemy-face';
          const info=n('div');
          info.append(n('strong'),n('small'));
          if (mj) info.append(n('div','enemy-life'));
          row.append(face,info);
          portraits.set(e.id,row);
          rosterList.append(row);
        }
        const color=e.details?.color||e.color||enemyColor(e.journal_slot);
        row.classList.toggle('tinted',!!color);
        row.style.setProperty('--foe',color||'');
        const face=row.firstChild;
        if (face.firstChild?.getAttribute('src')!==(e.portrait||null) || !face.firstChild) {
          const image=e.portrait?n('img'):n('span','','☠');
          if (e.portrait) { image.src=e.portrait; image.alt=''; }
          face.replaceChildren(image);
        }
        if (!mj) face.setAttribute('aria-label','Cibler '+e.name);
        row.dataset.spellId=e.id;
        row.dataset.name=e.name;
        row.querySelector('strong').textContent=(e.details?.ally||e.ally?'⚑ ':'')+e.name;
        row.querySelector('small').textContent='Dégâts cumulés · '+e.damage;
        if (mj) {
          row.classList.toggle('concealed',!e.visible);
          const life=row.querySelector('.enemy-life');
          life.textContent=e.hp+' / '+e.maximum+' PV';
          life.style.setProperty('--life',100*e.hp/e.maximum+'%');
        }
      }
    }
    function faces() {
      return [...room.querySelectorAll('.enemy-entry,.table-side .hero-id,.table-side .companion')];
    }
    function impact(row,text,style){
      if(journal.afterDice)journal.afterDice(()=>paintImpact(row,text,style));
      else paintImpact(row,text,style);
    }
    function paintImpact(row,text,style='unarmed_combat') {
      if (!row || stopped) return;
      const face=row.querySelector('.enemy-face,.portrait-widget,.companion-photo');
      if (!face) return;
      const badge=n('span','portrait-effect',text);
      badge.dataset.kind=text==='Esquive'?'evade':text.startsWith('+')?'heal':'hit';
      if (badge.dataset.kind==='hit') badge.dataset.style=style;
      const old=face.querySelector('.portrait-effect');
      if (old?.dataset.kind===badge.dataset.kind && text!=='Esquive')
        badge.textContent=old.textContent.split('  ').slice(-3).concat(text).join('  ');
      old?.remove();
      face.append(badge);
      setTimeout(()=>badge.remove(),1150);
    }
    pawns.impact=(id,text,style)=>impact(portraits.get(id)||faces().find(r=>r.dataset.vitals===id),text,style);
    pawns.byName=(name,text,hero)=>{
      const matches=faces().filter(r=>(hero==null || hero===!r.matches('.enemy-entry')) &&
        (r.dataset.name||r.querySelector('strong')?.textContent)?.trim()===name.trim());
      if (matches.length===1) impact(matches[0],text);
    };
    pawns.health=(name,delta)=>{
      if (delta) pawns.byName(name,delta>0?'+'+delta:'−'+Math.abs(delta),true);
    };
    function heroClick(event) {
      const hero=event.target.closest('.hero-id .portrait-widget')?.closest('.hero-id');
      if (!mj || !state?.active || !hero) return;
      event.stopPropagation();
      pick(hero.dataset.vitals,false);
    }
    room.addEventListener('click',heroClick,true);
    pawns.markHeroes=()=>{
      if (mj) for (const row of room.querySelectorAll('.hero-id')) {
        row.classList.toggle('targeted',targets.has(row.dataset.vitals));
        const face=row.querySelector('.portrait-widget');
        if (face) face.title=state?.active?'Cibler ou désélectionner':'';
      }
    };
    const rosterForTargets=()=>mj?[...(state?.heroes||[]),...(state?.companions||[]),...(state?.enemies||[]).filter(v=>v.visible&&!v.removed)]:state?.enemies||[];
    function selection() {
      const roster=rosterForTargets();
      for (const id of targets) if (!roster.some(x=>x.id===id)) targets.delete(id);
      chips.replaceChildren();
      for (const h of roster.filter(x=>targets.has(x.id)))
        chips.append(button('× '+h.name,()=>pick(h.id)));
      for (const card of body.querySelectorAll('[data-enemy]'))
        card.classList.toggle('targeted',!mj && targets.has(card.dataset.enemy));
      const forms=new Set();
      for (const input of body.querySelectorAll('[data-target]')) {
        input.checked=targets.has(input.value);
        forms.add(input.closest('form,details'));
      }
      for (const form of forms) form?.onchange?.();
      for (const [id,row] of portraits) {
        row.classList.toggle('targeted',!mj && targets.has(id));
        if (!mj) row.firstChild.setAttribute('aria-pressed',String(targets.has(id)));
      }
      pawns.markHeroes();
      pawns.mark?.(targets);
    }
    function pick(id,reveal=true) {
      if (!state?.active || editing || writing) return;
      if (!rosterForTargets().some(x=>x.id===id)) return;
      if (targets.has(id)) targets.delete(id); else targets.add(id);
      if (tab!=='fight') select('fight');
      if (reveal) open(true);
      selection();
      if (!mj && targets.has(id)) {
        portraits.get(id)?.scrollIntoView({block:'nearest'});
      }
      if (!mj && targets.has(id) && !panel.hidden) {
        const card=[...body.children].find(x=>x.dataset.enemy===id);
        card?.scrollIntoView({block:'nearest'});
      }
    }
    const quick=mj?null:PawnMenu(room,pawns,()=>state,()=>writing||stopped||!!status.dataset.offline,perform);
    pawns.pick=pick;
    body.addEventListener('change',e=>{
      const input=e.target;
      if (!input.hasAttribute('data-target')) return;
      if (input.checked) targets.add(input.value); else targets.delete(input.value);
      selection();
    });
    let lastStrike=-Infinity, lastCommand;
    function perform(action,params,request=crypto.randomUUID(),fight=state?.fight) {
      const key=JSON.stringify([fight,action,params]);
      return schedule(key,()=>strike(action,params,request,fight));
    }
    async function strike(action,params,request,fight) {
      const feedback=orders?.status||status;
      const command=JSON.stringify([fight,action,params]);
      if (!mj && status.dataset.offline)return;
      if(stopped)return false;
      if(command===lastCommand && performance.now()-lastStrike<350)return true;
      writing=true;
      ticket++;
      reading=false;
      feedback.replaceChildren();
      try {
        const data={fight,...params};
        action==='pet'
          ? await Nature.rpc(bags.campaign,session.id,'attack',data)
          : await rpc('attack_action',{p_action:action,p_data:data,p_request:request});
        if (stopped) return;
        if (action==='monster' && innerWidth<1040) orders.show(true);
        if (action==='rotate') for (const id of params.targets) pawns.flash?.(id,'Sélection');
        if (action==='strike'||action==='pet') pawns.flash?.(params.enemy,'Cible');
        if (['strike','rotate','monster','pet'].includes(action)) {
          targets.clear();
          selection();
        }
        signalDue=journalDue=true;
        await refresh(true);
        return !stopped;
      } catch (e) {
        if (stopped) return;
        if (orders) orders.show(true);
        feedback.textContent=e.message || 'Action non confirmée';
        if (!e.code && action!=='pet') feedback.append(button('Vérifier cette action',()=>perform(action,params,request,fight)));
        await refresh(true).catch(()=>{});
      } finally {
        lastCommand=command;
        lastStrike=performance.now();
        writing=false;
      }
    }
    let panelStale=false;
    function open(show) {
      panel.hidden=!show;
      if(show && panelStale && !editing && state)renderDrafts();
      if(show&&mj&&state&&tab!=='fight'&&!state.models)bags.refreshCombat();
      manage.setAttribute('aria-expanded',String(show));
      toggle.setAttribute('aria-expanded',String(show));
    }
    function select(key) {
      clearConfirmation();
      editing=false;
      tab=key;
      render();
      if(key!=='fight'&&!state.models)bags.refreshCombat();
    }
    async function rpc(name,params) {
      const {data,error}=await db.rpc(name,{p_session:session.id,...params}).abortSignal(AbortSignal.timeout(15000));
      if (error) throw error;
      return data;
    }
    let resume=false,lastRead=-Infinity,retryTimer;
    const disconnect=()=>{ resume=true; };
    window.addEventListener('offline',disconnect);
    async function refresh(force=false, boardRequested=false) {
      if (stopped || (!force && (writing || reading || document.hidden))) return;
      const request=++ticket;
      reading=true;
      try {
        dirty=false;
        const key=force||status.dataset.offline?'':(state?.sync_key??state?.revision??'');
        const light=mj && (tab==='fight'||(panel.hidden&&!editing));
        const next=await rpc('combat_read',{p_known:light?'fight:'+key:key||null});
        if (stopped || ticket!==request) return;
        lastRead=performance.now();
        const silent=resume || status.dataset.offline || !navigator.onLine;
        resume=false;
        if (status.dataset.offline) {
          if(!next)return;
          clearTimeout(retryTimer);
          status.textContent='';
          delete status.dataset.offline;
          if(!mj){rail.inert=false;rail.removeAttribute('aria-busy');manage.textContent='Attaques';}
        }
        if (!next) return;
        if(light && !panel.hidden && tab!=='fight' && !next.models)dirty=true;
        const asked=['requests','threats'].some(key=>next[key]?.some(q=>!state?.[key]?.some(old=>old.id===q.id)));
        const ended=state?.active && !next.active;
        const started=next.active && !state?.active;
        const changed=state?.revision!==next.revision;
        if (state?.fight!==next.fight || ended) targets.clear();
        if(!mj){
          const counts=new Map();
          next.animals=(next.animals||[]).filter(p=>p.hp>0).map(p=>{
            const rank=(counts.get(p.name)||0)+1;
            counts.set(p.name,rank);
            return rank===1?p:{...p,name:p.name+' '+rank};
          });
          pawns.showAllies?.(next.animals,next.active?next.enemies:[],(id,enemy)=>
            perform('pet',{id,enemy,token:next.petToken},crypto.randomUUID(),next.fight));
          pawns.refreshDawn?.(!!next.counterReady);
        }
        if(mj)pawns.showAllies?.(next.companions||[]);
        const prior=mj && state?.fight===next.fight && !silent
          ? new Map((state?.attacks||[]).map(a=>[a.id,a])) : null;
        const newHits=prior && next.attacks?.some(a=>a.roll?.die && (!prior.has(a.id)||prior.get(a.id).version!==a.version));
        syncRail(next);
        if (!silent && mj && state?.active && next.active && state.fight===next.fight) {
          const losses=new Map();
          for (const a of next.attacks||[]) {
            const old=prior.get(a.id);
            if (a.roll?.die && (!old?.roll?.die || old.roll.event!==a.roll.event)) {
              pawns.flash?.(a.attacker||a.enemy,'Attaque');
              for (const t of a.targets) pawns.flash?.(t.target,'Cible');
            }
            for (const t of a.targets) {
              const before=old?.targets.find(x=>x.target===t.target);
              if (a.defence_mode!=='auto' && t.dodge==='passed' && before?.dodge!=='passed') pawns.flash?.(t.target,'Esquive');
              if (a.status==='resolved' && old?.status!=='resolved' && t.applied>0) {
                losses.set(t.target,(losses.get(t.target)||0)+t.applied);
                pawns.flash?.(t.target,'−'+t.applied,a.effects?.sneak?'sneak':a.effects?.solar?'sun':['wrath','counter'].includes(a.effects?.dawn)?a.effects.dawn:a.effects?.skill || (a.attacker?'armed_combat':'unarmed_combat'));
              }
            }
          }
          for (const e of next.enemies||[]) {
            const old=state.enemies.find(x=>x.id===e.id);
            if (!old || !e.visible || !old.visible) continue;
            const manual=e.damage-old.damage-(losses.get(e.id)||0);
            if (manual>0) pawns.flash?.(e.id,'−'+manual);
            if (e.hp>old.hp) pawns.flash?.(e.id,'+'+(e.hp-old.hp));
          }
        }
        if(quick?.isOpen() && (next.fight!==state?.fight || JSON.stringify([next.weapons,next.animals,next.enemies])!==JSON.stringify([state?.weapons,state?.animals,state?.enemies])))quick.close();
        state=next;
        toggle.disabled=false;
        if(!draining)phase('ready');
        pawns.active=state.active;
        if(orders&&journal.afterDice){
          const updated=state;
          const showOrders=()=>{if(!stopped&&state===updated)orders.sync(updated)};
          if(newHits && journal.afterRead)journal.afterRead(showOrders);
          else journal.afterDice(showOrders);
        }else orders?.sync(state);
        if(changed){
          if(!boardRequested)boardDue=true;
          if(!draining)flush();
        }
        toggle.hidden=!mj && !state.active && !state.weapons?.length;
        toggle.textContent=state.active?'⚔ Combat en cours':mj?'⚔ Combat':'⚔ Arme des talents';
        launch.hidden=state.active;
        if (started && !editing) { tab='fight'; open(false); }
        if (ended) open(false);
        if (asked) { open(true); if (state.active && !started) pawns.threat?.(); }
        if (!mj && (ended || toggle.hidden)) open(false);
        if (!editing && panel.hidden) {
          panelStale=true;
          selection();
        } else if (!editing) {
          renderDrafts();
        }
      } catch(error) {
        if(request===ticket&&!stopped)throw error;
      } finally {
        if (ticket===request) {
          reading=false;
          if(!stopped&&!draining&&boardDue)flush();
          if(dirty&&!writing&&!stopped)poll();
        }
      }
    }
    function poll() {
      return refresh().catch(error=>{
        if (stopped) return;
        // Conserver la dernière projection autorisée uniquement sur incident transitoire.
        const transient=!error?.code || ['57014','53300','55P03','40001','40P01','PGRST000','PGRST003'].includes(error.code);
        if (!mj && state?.active && transient) {
          quick?.close();
          rail.inert=true;
          rail.setAttribute('aria-busy','true');
          manage.textContent='Synchronisation…';
          if(!status.dataset.offline)retryTimer=setTimeout(()=>poll(),900);
        } else if (!mj) { panelStale=false; targets.clear(); pawns.showAllies?.([]); body.replaceChildren(); state=null; syncRail(); selection(); open(false); toggle.hidden=true; }
        session.clock?.incident?.();
        phase('retry');
        if(!state){toggle.disabled=true;toggle.textContent='⚔ Reconnexion…';}
        status.dataset.offline='1';
        status.textContent='Synchronisation interrompue. Nouvelle tentative automatique.';
      });
    }
    // Sérialiser les clics locaux. Une révision concurrente interdit de rejouer une écriture.
    function send(action,data={},expected=state?.revision,reveal=false) {
      const gauge=['damage','heal','full'].includes(action);
      const key=gauge?Symbol():JSON.stringify([action,data,reveal]);
      const camera=(reveal||action==='visibility')?pawns.camera?.():null;
      const visible=state?.enemies?.find(e=>e.id===data.id)?.visible;
      return schedule(key,async()=>{
        if(action==='visibility'&&state.enemies.find(e=>e.id===data.id)?.visible!==visible){
          status.textContent='Visibilité déjà modifiée. Vérifiez le combat.';
          return false;
        }
        if((reveal||action==='visibility'&&!visible)&&(pawns.boardPending?.()||camera?.board!==pawns.camera?.()?.board)){
          status.textContent='Tableau en cours de chargement ou modifié. Réessayez.';
          return false;
        }
        const revision=gauge||action==='spawn'||action==='visibility'?state.revision:expected;
        return mutate(action,data,revision,reveal,camera);
      });
    }
    async function mutate(action,data,expected,reveal,camera){
      writing=true;
      ticket++;
      reading=false;
      status.textContent='';
      clearConfirmation();
      let created=false;
      try {
        let revealedId=action==='visibility' && state.enemies.some(e=>e.id===data.id && !e.visible) ? data.id : null;
        if (reveal || action==='visibility') data={...data,camera};
        const result=await rpc(reveal?'combat_reinforcement':'combat_action',{
          p_action:action,p_data:data,p_revision:expected
        });
        if (stopped) return;
        editing=false;
        if (action==='start') tab='fight';
        if (reveal) {
          created=true;
          revealedId=result;
        }
        if (revealedId) focusDue=revealedId;
        if(['start','end','visibility','remove','damage','heal','full'].includes(action)||revealedId)signalDue=true;
        journalDue=true;
        await refresh(true,!!revealedId);
        return !stopped;
      } catch (error) {
        editing=false;
        await refresh(true).catch(()=>{});
        status.textContent=created
          ? 'Ennemi ajouté. Vérifiez sa visibilité dans Combat avant toute autre action. '+(error.message||'')
          : (error.message||'Réponse incertaine')+' · Vérifiez le bilan avant de réessayer.';
        open(true);
      } finally { writing=false; }
    }
    function library(instance) {
      NpcLibrary.open(bags.campaign,{instance,host:room,session:session.id,view:pawns.camera,
        boardPending:pawns.boardPending,
        changed:action=>{
          if(stopped)return;
          if(action==='place'){session.clock?.emit('board');pawns.libraryChanged();return;}
          bags.announce?.();bags.refreshCombat();
        },
        spawn:async(data,reveal)=>{
          if(!await send('spawn',data,state?.revision,reveal))
            throw Error(status.textContent||'Ajout non confirmé. Vérifiez le combat.');
          return reveal?"Ajouté révélé":"Ajouté caché";
        }});
    }
    function editor() {
      const item={};
      if (writing) return;
      editing=true;
      chips.hidden=true;
      const revision=state.revision;
      const form=n('form','battle-editor');
      form.append(n('h4','','Nouvel ennemi'));
      const fields={};
      function field(key,title,value='',min,max=2147483647) {
        const label=n('label','',title);
        const input=n(key==='notes'?'textarea':'input');
        input.required=key!=='notes';
        if (min!==undefined) {
          input.type='number'; input.min=min; input.max=max;
        } else input.maxLength=key==='notes'?4000:120;
        input.value=value;
        fields[key]=input;
        label.append(input);
        form.append(label);
      }
      field('name','Nom',item.name);
      const sizeLabel=n('label','','Taille du pion');
      const size=n('select');
      for (const [percent,title] of [[50,'Petit'],[100,'Normal'],[150,'Grand'],[200,'Immense']])
        size.add(new Option(title+' · '+percent+' %',percent));
      size.value=item.pawn_size??100;
      sizeLabel.append(size);
      form.append(sizeLabel);
      field('maximum','PV maximum',item.maximum,1);

      field('attack','Seuil D100',item.attack,0,100);
      field('evasion','Esquive secrète (%)',item.evasion??0,0,100);
      field('formula','Formule de dégâts',item.formula);
      field('reduction','Réduction',item.reduction??0,0);
      field('notes','Notes privées',item.notes);
      const photo=n('label','','Portrait · PNG, JPEG ou WebP');
      const file=n('input');
      file.type='file'; file.accept='image/png,image/jpeg,image/webp';
      photo.append(file);
      let portrait=item.portrait;
      form.append(photo);
      if (portrait) form.append(button('Revenir au symbole',event=>{
        portrait=null; file.value=''; event.currentTarget.disabled=true;
      }));

      const save=n('button','','Ajouter caché');
      const reveal=needsBoard(n('button','','Ajouter révélé'));
      save.type=reveal.type='submit';
      const buttons=n('div','battle-tools');
      buttons.append(save);
      buttons.append(reveal);
      form.append(buttons,button('Annuler',()=>select(tab)));
      form.onsubmit=async event=>{
        event.preventDefault();
        if (save.disabled) return;
        form.dataset.saving='1';save.disabled=reveal.disabled=true;
        try {
          const values={pawn_size:Number(size.value)};
          for (const [k,v] of Object.entries(fields)) values[k]=v.type==='number'?v.valueAsNumber:v.value.trim();

          values.portrait=file.files.length?await BoardArt.compress(file.files[0],160):portrait;
          if (values.portrait?.length>180000) throw Error('Portrait trop volumineux');
          if (form.isConnected) await send('enemy',values,revision, event.submitter===reveal);
        } catch (e) { status.textContent=e.message; }
        finally { delete form.dataset.saving;save.disabled=reveal.disabled=false;boardControls(); }
      };
      body.replaceChildren(form);boardControls();
      fields.name.focus();
    }
    function card(e,archive=false) {
      const box=n('article','battle-card');
      const row=n('div','battle-id');
      const icon=e.portrait?n('img'):n('span','','☠');
      if (e.portrait) { icon.src=e.portrait; icon.alt=''; }
      const info=n('div');
      info.append(n('strong','',e.name));
      info.append(n('small','','Dégâts cumulés · '+e.damage));
      row.append(icon,info);
      box.append(row);
      box.dataset.enemy=e.id;
      if (!mj) {
        strikes.weapons(box,state,e);
        return box;
      }
      row.append(n('small','',e.removed?'Retiré':e.visible?'Révélé':'Caché'));
      box.append(n('small','', 'D100 '+e.attack+' · Esquive '+(e.evasion??0)+' % · Dégâts '+e.formula+' · Réduction '+e.reduction));
      if (e.notes) box.append(n('p','',e.notes));
      const key={id:e.id};
      const controls=n('div','battle-tools');
      {
        const meter=n('div','battle-meter');
        meter.style.setProperty('--life',100*e.hp/e.maximum+'%');
        const value=n('strong','',e.hp+' / '+e.maximum+' PV');
        if (archive) { meter.append(value); box.append(meter); return box; }
        const amount=n('input');
        amount.type='number'; amount.min=1; amount.max=2147483647; amount.value=1; amount.required=true;
        amount.setAttribute('aria-label','Quantité exacte');
        const change=(action,count)=>send(action,{...key,amount:count});
        const minus=button('−',()=>change('damage',1)), plus=button('+',()=>change('heal',1));
        const full=button('Plein',()=>send('full',key));
        minus.disabled=!e.hp; plus.disabled=full.disabled=e.hp===e.maximum;
        meter.append(minus,value,plus,full);
        const exact=n('div','battle-tools');
        exact.append(amount,button('Infliger',()=>amount.reportValidity() && change('damage',amount.valueAsNumber)),
          button('Soigner',()=>amount.reportValidity() && change('heal',amount.valueAsNumber)));
        box.append(meter,exact);
        strikes.monster(box,state,e);
        const visibility=button(e.visible?'Masquer':'Révéler',()=>send('visibility',key));
        controls.append(e.visible?visibility:needsBoard(visibility));
      }
      controls.append(button('Modifier',()=>library(e)),button('Retirer',async()=>{
        const rev=state.revision;
        if (await confirmAction('Retirer du combat '+e.name+' ?'))send('remove',key,rev);
      }));
      box.append(controls);
      return box;
    }
    function renderDrafts() {
      const drafts=new Map();
      for (const input of body.querySelectorAll('[data-draft]')) {
        drafts.set(input.dataset.draft,[input.type==='checkbox'?input.checked:input.value,input===document.activeElement]);
      }
      render();
      for (const input of body.querySelectorAll('[data-draft]')) {
        const saved=drafts.get(input.dataset.draft);
        if (!saved) continue;
        if(input.type==='checkbox')input.checked=saved[0];else input.value=saved[0];
        if (saved[1]) input.focus({preventScroll:true});
      }
    }
    function render() {
      panelStale=false;
      const previous=panel.scrollTop;
      const levels=new Map([...body.querySelectorAll('[data-enemy] .battle-meter')].map(m=>
        [m.closest('[data-enemy]').dataset.enemy,m.style.getPropertyValue('--life')]));
      const folds=[...body.querySelectorAll('details')].map(d=>[d.closest('[data-enemy]')?.dataset.enemy,d.firstChild.textContent,d.open]);
      body.replaceChildren();
      tabs.replaceChildren();
      chips.hidden=tab!=='fight' || !state.active;
      renderPanel();
      if (mj && tab==='fight' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const m of body.querySelectorAll('[data-enemy] .battle-meter')) {
          const from=levels.get(m.closest('[data-enemy]').dataset.enemy);
          const to=m.style.getPropertyValue('--life');
          if (from && from!==to) m.animate([{'--life':from},{'--life':to}],{duration:850,easing:'ease-out'});
        }
      }
      for (const d of body.querySelectorAll('[data-enemy] details')) {
        const old=folds.find(([id,label])=>id===d.closest('[data-enemy]').dataset.enemy && label===d.firstChild.textContent);
        if (old) d.open=old[2];
      }
      selection();
      boardControls();panel.scrollTop=previous;
    }
    function renderPanel() {
      if (mj) {
        for (const [key,label] of [['fight','Combat'],['models','Bibliothèque'],['past','Bilans']]) {
          const b=button(label,()=>key==='models'?library():select(key));
          b.setAttribute('aria-pressed',String(tab===key));
          tabs.append(b);
        }
        if(tab!=='fight'&&!state.models){
          body.append('Chargement…');
          return;
        }
        if (tab==='past') {
          if (!state.history.length) body.append('Aucun combat terminé.');
          for (const h of state.history) {
            const details=n('details');
            const date=t=>new Date(t).toLocaleString('fr-FR');
            details.append(n('summary','',date(h.start)+' → '+date(h.end)));
            details.ontoggle=async()=>{
              if (!details.open || details.childElementCount>1) return;
              try {
                const {enemies,attacks}=await rpc('combat_read',{p_archive:h.id});
                details.append(n('p','',enemies.length+(enemies.length===1?' ennemi · ':' ennemis · ')+enemies.reduce((s,e)=>s+e.damage,0)+' dégâts cumulés'));
                for (const e of enemies) details.append(card(e,true));
                strikes.history(details,attacks);
              } catch { status.textContent='Bilan indisponible.'; }
            };
            body.append(details);
          }
          return;
        }
        if (!state.active) { body.append('Aucun combat en cours. Préparez vos modèles dans la bibliothèque.'); return; }
        body.append(Register.settings(state,session.id,refresh));
        body.append(button('Créer un ennemi',()=>editor()));
      }
      if (!mj && !state.active) return strikes.choose(body,state);
      if (!mj) strikes.requests(body,state);
      const roster=state.enemies.filter(e=>!e.removed);
      if (!roster.length) body.append('Aucun ennemi visible.');
      for (const e of roster) body.append(card(e));
      if (mj) body.append(button('Terminer le combat',async()=>{
        const rev=state.revision;
        if (await confirmAction('Terminer le combat et archiver le bilan ?')) send('end',{},rev);
      }));
    }
    pawns.syncPets=bags.refreshCombat;
    // Le placement touche la révision de combat, même hors combat.
    // Le plateau doit aussi être lu si le combat avait déjà reçu cette révision.
    pawns.libraryChanged=()=>{
      boardDue=true;
      bags.refreshCombat();
    };
    const unwatch=session.clock?.watch('combat',()=>{
      if(performance.now()-lastRead>1200)return poll();
    },3000,5200);
    const timer=unwatch?null:setInterval(poll,3000);
    if(!unwatch)document.addEventListener('visibilitychange',poll);
    poll();
    return ()=>{
      stopped=true;phase("closed");delete pawns.boardChanged;delete pawns.libraryChanged;
      unwatch?.();
      clearTimeout(retryTimer);
      clearInterval(timer);
      clearTimeout(confirmationTimer);
      document.removeEventListener('visibilitychange',poll);
      window.removeEventListener('offline',disconnect);
      orders?.stop();
      quick?.stop();
      pawns.active=false;
      for (const key of ['pick','markHeroes','byName','health','impact']) delete pawns[key];
      room.removeEventListener('click',heroClick,true);
      room.classList.remove('in-battle');
      rail.remove();
      panel.remove();
      toggle.remove();
      launch.remove();
    };
  }
  return {mount,floating,actionWindow};
})();
