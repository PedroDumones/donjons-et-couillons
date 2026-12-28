// Le pion et la projection de combat doivent tous deux autoriser la cible.
window.PawnMenu = function(room,pawns,current,blocked,send) {
  let menu,origin,dispose;
  const validEnemy=e=>e && !e.removed && !e.ally && e.visible!==false;
  function target(id) {
    const s=current();
    return s?.active && s.enemies.find(e=>e.id===id && validEnemy(e));
  }
  function close(){
    if(!menu)return;
    dispose.abort();
    menu.remove();
    menu=origin=null;
    pawns.highlight(null);
  }
  function valid(){
    const s=current(), h=pawns.actor?.(), p=pawns.piece?.(origin?.id);
    return menu && !blocked() && !pawns.aim && p && p.board===origin.board &&
      s?.fight===origin.fight && target(origin.id) && h?.id===origin.hero && h.hp>0 && h.mp===origin.mp &&
      !!h.form?.active===origin.transformed;
  }
  function position(){
    if(!menu?.isConnected)return;
    if(!valid())return close();
    const p=pawns.piece(origin.id),r=p.bounds;
    const w=menu.offsetWidth,h=menu.offsetHeight;
    const left=Math.max(6,r.left),right=Math.min(innerWidth-6,r.right);
    const top=Math.max(6,r.top),bottom=Math.min(innerHeight-6,r.bottom);
    const x=p.cx+p.radius+8+w<=right?p.cx+p.radius+8:p.cx-p.radius-w-8;
    menu.style.left=Math.max(6,Math.min(innerWidth-w-6,Math.max(left,Math.min(x,right-w))))+'px';
    menu.style.top=Math.max(6,Math.min(innerHeight-h-6,Math.max(top,Math.min(p.cy-h/2,bottom-h))))+'px';
  }
  function open(id){
    close();
    const e=target(id),s=current(),h=pawns.actor?.(),p=pawns.piece?.(id);
    if(!e||!p||blocked()||!h||!(h.hp>0)||pawns.aim)return;
    origin={id,board:p.board,fight:s.fight,hero:h.id,mp:h.mp,transformed:!!h.form?.active};
    const panel=menu=dcNode('section','pawn-actions');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','Attaquer '+e.name);
    const head=dcNode('header'),exit=dcNode('button','','×');
    exit.type='button';exit.setAttribute('aria-label','Fermer');exit.onclick=close;
    head.append(dcNode('strong','',e.name),dcNode('small','',h.mp+' PM'),exit);
    panel.append(head);
    dispose=new AbortController();
    const {signal}=dispose;
    function run(action){
      if(panel!==menu)return;
      if(!valid())return close();
      const point=pawns.piece(id);
      close();
      Promise.resolve().then(()=>action(point)).catch(err=>alert(err.message));
    }
    function group(title){
      const section=dcNode('details');
      section.append(dcNode('summary','',title));
      section.ontoggle=()=>{if(section.open)position()};
      panel.append(section);
      return section;
    }
    function choice(section,label,fn,reason){
      const b=dcNode('button','',label+(reason?' · '+reason:''));
      b.type='button';b.disabled=!!reason;b.onclick=()=>run(fn);section.append(b);
    }
    const enemies=s.enemies.filter(x=>validEnemy(x)&&pawns.piece(x.id));
    const actions=BattleActions.mount((cmd,args)=>{
      if(args.targets && args.targets.some(t=>!target(t)||!pawns.piece(t)))return close();
      run(()=>send(cmd,args));
    },new Set([id]));
    const groups=new Map();
    for(const w of s.weapons||[]){
      const title=({armed_combat:'Combat armé',archery:'Tir à l’arc',unarmed_combat:'Combat à mains nues'})[w.skill]||'Attaques';
      if(!groups.has(title))groups.set(title,group(title));
      const section=groups.get(title);
      actions.weapons(section,{weapons:[w],enemies},e);
      if(w.dawn){
        if(w.modes?.length)add('Techniques de l’Aurore',async()=>{
          const d=await pawns.martial();
          if(!d?.own || !d.free || d.fight!==s.fight || d.compatible===false)return [];
          return w.modes.map(m=>{
            const cost=({wrath:2,focus:1})[m.id]||0;
            const reason=m.id==='counter'&&(d.countered||!d.counter?.includes(id))?'Riposte indisponible':
              m.id==='wrath'&&d.wrath?'Repos requis':d.mp<cost?'PM insuffisants':'';
            return [m.name+(cost?' · '+cost+' PM':''),()=>send('strike',{enemy:id,weapon:w.id,token:d.token,mode:m.id}),reason];
          });
        });
        if(w.rotation&&enemies.length>1)actions.rotation(section,w,enemies,e);
      }
    }
    if(s.animals?.length)actions.weapons(group('Compagnons'),{...s,weapons:[],animals:s.animals.filter(a=>a.hp>0)},e);
    function add(title,items){
      if(signal.aborted || !items?.length && typeof items!=='function')return;
      const section=group(title);
      const fill=rows=>{
        if(signal.aborted)return;
        if(!rows.length){section.remove();return;}
        for(const [label,fn,reason] of rows)choice(section,label,fn,reason);
      };
      if(typeof items!=='function')return fill(items);
      section.addEventListener('toggle',async function load(){
        if(!section.open)return;
        section.removeEventListener('toggle',load);
        const info=dcNode('small','','Chargement…');
        section.append(info);
        try{fill(await items());info.remove();}
        catch{info.textContent='Lecture impossible. Rouvrez le menu.';}
      });
    }
    if(!origin.transformed)pawns.powers?.(h,id,add);
    if(groups.size)groups.values().next().value.open=true;
    if(!panel.querySelector('details'))panel.append(dcNode('small','','Aucune attaque équipée.'));
    // Un navigateur tactile peut rejouer le clic sur le menu apparu sous le doigt.
    let armed=false;
    panel.addEventListener('pointerdown',()=>{armed=true;},{capture:true});
    panel.addEventListener('click',ev=>{
      if(!armed && ev.detail){ev.preventDefault();ev.stopImmediatePropagation();}
    },{capture:true});
    panel.addEventListener('keydown',ev=>ev.stopPropagation());
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();close()}},{capture:true,signal});
    document.addEventListener('pointerdown',ev=>{if(!panel.contains(ev.target))close()},{capture:true,signal});
    window.addEventListener('resize',position,{signal});
    window.addEventListener('blur',close,{signal});
    (document.fullscreenElement||document.body).append(panel);
    const observer=new ResizeObserver(position);
    observer.observe(panel);
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    pawns.highlight(id);position();
    if(panel.isConnected)exit.focus({preventScroll:true});
  }
  pawns.canAttack=id=>!!target(id)&&pawns.actor?.()?.hp>0;
  pawns.context=open;
  pawns.positionActions=position;
  return {close,isOpen:()=>!!menu,stop(){close();delete pawns.canAttack;delete pawns.context;delete pawns.positionActions;}};
};
