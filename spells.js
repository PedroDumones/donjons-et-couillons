// Les coordonnées restent locales. Seule la liste dédupliquée est proposée au MJ.
window.Spellcraft=(()=>{
  const n=(...args)=>dcNode(...args);
  const shapes={single:'Individuel',cone:'Cône',burst:'Explosion',columns:'Colonnes'};
  const key=o=>({id:o.id,version:o.version});
  function button(text,run){
    const b=n('button','',text);
    b.type='button';
    b.onclick=run;
    return b;
  }
  function number(host,text,value,min=0){
    const l=n('label','',text), input=n('input');
    Object.assign(input,{type:'number',step:1,min,value,required:true});
    l.append(input);
    host.append(l);
    return input;
  }
  const label=t=>(t.secret?'🔒 ':'')+t.name+(t.self?' · moi':'');
  function decisions(o,row,roster,send,pawns){
    const box=n('div','spell-decisions');
    row.append(box);
    const cmd=(host,title,action,args)=>host.append(button(title,()=>send(action,{...key(o),...args})));
    if(o.phase==='base'){
      const amount=number(box,o.doubled?'Dégâts de base × 2':'Dégâts de base',0);
      box.append(button('Préparer les dégâts',()=>{
        if(amount.reportValidity()) send('base',{...key(o),amount:amount.valueAsNumber});
      }));
      cmd(box,'Sans dégâts','reject');
      return;
    }
    if(o.phase==='effects'){
      const heal=o.school==='healing_magic';
      box.append(n('strong','', (heal?'Soins':'Dégâts')+' · '+o.power+(o.doubled?' · ×2 inclus':'')));
      for(const x of o.effects){
        const part=n('section','spell-target'), tools=n('div','battle-tools');
        const act=(title,a)=>cmd(tools,title,a,{target:x.target});
        const blocked=['passed','iron'].includes(x.dodge);
        part.append(n('b','',(x.secret?'🔒 ':'')+x.name));
        if(x.roll) part.append(n('small','','Esquive · '+x.roll.die+' / '+x.roll.threshold));
        if(!heal){
          if(x.dodge==='none') act('Autoriser l’esquive','ask');
          if(x.dodge==='asked'){
            if(x.enemy) act('Lancer l’esquive','evade');
            else part.append(n('small','','Réponse attendue du joueur'));
            act('Esquive réussie','avoid');
            act('Sans esquive','waive');
          }
          if(x.roll && !x.enemy && x.dodge!=='iron'){
            if(!x.original) act('Relancer','again');
            else if(x.roll.original) act('Jet initial','restore');
          }
          if(blocked) part.append(n('small','',x.dodge==='iron'?'Corps de fer':'Esquive réussie'));
        }
        if(x.dodge!=='asked'){
          const amount=number(part,heal?'PV à rendre':'Dégâts finaux',blocked?0:o.power);
          amount.disabled=blocked;
          amount.dataset.effect=o.id+'/'+x.target;
          tools.append(button('Valider',()=>{
            if(amount.reportValidity()) send('apply',{...key(o),target:x.target,amount:amount.valueAsNumber});
          }));
        }
        act('Annuler','cancel');
        part.append(tools);
        box.append(part);
      }
      return;
    }
    if(!['pending','aim'].includes(o.phase)||['reset','magical_arts'].includes(o.school)) return;
    const multi=o.shape!=='single';
    box.append(n('strong','',shapes[o.shape]+' · vérifier les cibles'));
    const fields=[];
    for(const t of roster.filter(t=>!t.enemy||o.school!=='healing_magic')){
      const l=n('label','spell-choice'),input=n('input');
      input.type='checkbox';
      input.value=t.id;
      input.checked=o.targets.includes(t.id);
      if(!multi) input.onchange=()=>{if(input.checked) fields.forEach(i=>i.checked=i===input);};
      fields.push(input);
      l.append(input,label(t));
      box.append(l);
    }
    if(multi&&o.preview)review(o,box,fields,roster,pawns);
    const selected=()=>fields.filter(i=>i.checked).map(i=>i.value);
    if(o.phase==='aim'){
      box.append(button('Confirmer et lancer · 1 PM',()=>send('accept',{...key(o),targets:selected()})));
      cmd(box,'Refuser','reject');
    }
    return selected;
  }

  function review(o,box,fields,roster,pawns){
    const note=n('small'),toggle=button('Modifier la zone',()=>editing?exit():enter());
    box.prepend(toggle,note);
    const overrides=new Map();
    for(const field of fields)field.addEventListener('change',()=>overrides.set(field.value,field.checked));
    let editing=false;
    const editor=SpellZones.editor({
      shape:o.shape,school:o.school,caster:o.caster,preview:o.preview,redraw:()=>pawns.redraw?.(),exit,
      change(hits,error){
        if(error){note.textContent=error;return;}
        const ids=new Set(hits.map(p=>roster.find(t=>t.piece===(p.hero||p.id))?.id).filter(Boolean));
        for(const field of fields)field.checked=overrides.get(field.value)??ids.has(field.value);
        summarize();
      }
    });
    function summarize(){
      const names=fields.filter(f=>f.checked).map(f=>f.parentNode.textContent);
      note.textContent=names.length+' cible(s) · '+names.join(', ');
    }
    box.addEventListener('change',summarize);
    function exit(){
      editing=false;
      toggle.textContent='Modifier la zone';
      if(pawns.aim===editor)pawns.aim=null;
      pawns.redraw?.();
    }
    function enter(){
      pawns.aim?.exit?.();
      pawns.openZone?.();
      pawns.aim=pawns.preview=editor;
      editing=true;
      toggle.textContent='Terminer la modification';
      pawns.redraw?.();
    }
    editor.version=o.version;
    box.zone=editor;
    summarize();
  }
  const unlock={cone:70,burst:80,columns:90};
  function canShape(data,k,form){
    return form==='single'||(k!=='magical_arts'&&data.talents.some(t=>t.school===k&&!t.family&&t.threshold===unlock[form]));
  }
  function builder(host,data,name,prepare,clear){
    const wrapper=n('section','spell-builder');
    const control=title=>{
      const l=n('label','',title),s=n('select');
      s.setAttribute('aria-label',title);l.append(s);wrapper.append(l);return s;
    };
    const nature=control('Nature du sort'),power=control('Puissance'),form=control('Forme'),school=control('École compatible');
    const summary=n('small'),ready=button('Choisir la cible',()=>prepare(available().find(t=>t.id===school.value),form.value));
    wrapper.append(summary,ready);
    nature.add(new Option('Dégâts','magic_damage'));
    nature.add(new Option('Soins','magic_healing'));
    const best=new Map();
    for(const t of data.talents){
      if(!['magic_healing','magic_damage'].includes(t.family))continue;
      if((t.school==='healing_magic')!==(t.family==='magic_healing'))continue;
      if(!best.has(t.school)||best.get(t.school).threshold<t.threshold)best.set(t.school,t);
    }
    const die=t=>t.name.match(/D\d+/i)?.[0]||t.name;
    const available=()=>[...best.values()].filter(t=>t.family===nature.value);
    const powered=()=>available().filter(t=>die(t)===power.value);
    function schools(){
      const previous=school.value;
      school.replaceChildren();
      for(const t of powered().filter(t=>canShape(data,t.school,form.value)))school.add(new Option(name(t.school),t.id));
      if([...school.options].some(o=>o.value===previous))school.value=previous;
      ready.disabled=!school.length;
      ready.textContent=form.value==='single'?'Choisir la cible':'Placer sur la table';
    }
    function forms(){
      form.replaceChildren();
      for(const [key,title] of Object.entries(shapes))
        if(powered().some(t=>canShape(data,t.school,key)))form.add(new Option(title,key));
      schools();
    }
    function powers(){
      power.replaceChildren();
      const talents=available();
      summary.textContent=talents.map(t=>name(t.school)+' · '+die(t)).join('  /  ')||'Aucune puissance débloquée.';
      for(const d of [...new Set(talents.map(die))].sort((a,b)=>parseInt(b.slice(1))-parseInt(a.slice(1))))power.add(new Option(d,d));
      forms();
    }
    nature.onchange=()=>{clear();powers();};
    power.onchange=()=>{clear();forms();};
    form.onchange=()=>{clear();schools();};
    school.onchange=clear;
    if(!available().length)nature.value='magic_healing';
    powers();
    host.append(wrapper);
  }

  function targeting(host,pawns,room){
    const shape=n('select'),menu=n('div','battle-tools'),note=n('small'),list=n('div','battle-tools');
    shape.setAttribute('aria-label','Forme du sort');
    shape.add(new Option(shapes.single,'single'));
    const toggle=button('Viser sur la table',()=>setActive(!active));
    menu.append(shape,toggle);
    host.append(menu,list,note);
    const quick=n('aside','spell-quick'),hint=n('small'),count=n('strong');
    quick.append(hint,count,button('Retour au grimoire',()=>{
      setActive(false);
      host.scrollIntoView({block:'nearest'});
    }));
    quick.hidden=true;
    room.append(quick);
    let roster=[],school,active=false,selected=[],editor;
    const available=()=>roster.filter(t=>!t.enemy||school!=='healing_magic');
    function target(p){
      if(!p)return;
      if(p.type!=='hero')return available().find(t=>t.id===p.id);
      const matches=available().filter(t=>!t.enemy&&(p.mine?t.self:!t.self&&t.name===p.name?.trim()));
      return matches.length===1?matches[0]:null;
    }
    function summary(error){
      const names=available().filter(t=>selected.includes(t.id)).map(label);
      count.textContent=note.textContent=error||(names.length?names.length+' cible(s) · '+names.join(', '):
        shape.value!=='single'?'Aucune cible visible':school==='healing_magic'?'Sans sélection, soin sur soi.':'Sans cible, résolution narrative.');
      for(const b of list.children)b.setAttribute('aria-pressed',String(selected.includes(b.value)));
    }
    function pick(id){
      if(!id)return;
      selected=selected.includes(id)?[]:[id];
      summary();pawns.redraw?.();
    }
    const single={
      click(x,y,items){pick(target(items.findLast(q=>Math.hypot(q.x-x,q.y-y)<=q.w/2))?.id);},
      draw(ctx,items,id,zoom){
        ctx.save();ctx.strokeStyle='#ffdb8a';ctx.lineWidth=3/zoom;
        for(const p of items)if(selected.includes(target(p)?.id)){
          ctx.beginPath();ctx.arc(p.x,p.y,p.w/2+8/zoom,0,Math.PI*2);ctx.stroke();
        }
        ctx.restore();
      }
    };
    function setActive(value){
      active=value;
      toggle.textContent=value?'Terminer la visée':'Viser sur la table';
      toggle.setAttribute('aria-pressed',String(value));
      room.classList.toggle('aiming',value);
      quick.hidden=!value||shape.value==='single';
      room.classList.toggle('placing-spell',!quick.hidden);
      pawns.aim=value?(editor||single):null;
      pawns.redraw?.();
    }
    function options(){
      list.replaceChildren();
      if(shape.value==='single')for(const t of available()){
        const b=button(label(t),()=>pick(t.id));b.value=t.id;list.append(b);
      }
      summary();
    }
    shape.onchange=()=>{
      selected=[];editor=null;
      if(shape.value!=='single'){
        hint.textContent=guide(shape.value);
        editor=SpellZones.editor({shape:shape.value,school,redraw:()=>pawns.redraw?.(),exit:()=>setActive(false),
          change(hits,error){
            selected=[...new Set(hits.map(p=>target(p)?.id).filter(Boolean))];
            summary(error);
          }});
      }
      options();setActive(!!editor);
    };
    function portrait(e){
      if(!active||shape.value!=='single')return;
      const row=e.target.closest('.companion,.hero-id,.enemy-entry');
      if(!row)return;
      const matches=available().filter(t=>row.matches('.enemy-entry')?t.id===row.dataset.spellId:
        row.matches('.hero-id')?t.self:!t.enemy&&!t.self&&t.name===row.querySelector('strong')?.textContent);
      e.stopPropagation();
      if(matches.length===1)pick(matches[0].id);
    }
    room.addEventListener('click',portrait,true);
    return {
      setup(k,data,forced){
        const prev=shape.value, changed=k!==school;
        school=k;roster=data.roster||[];host.hidden=k==='magical_arts';
        shape.hidden=!!forced;
        shape.replaceChildren();
        for(const [key,title] of Object.entries(shapes))
          if((k==='leadership'&&forced===key)||canShape(data,k,key))shape.add(new Option(title,key));
        if(forced||changed||!canShape(data,k,prev)){
          shape.value=forced||'single';shape.onchange();
        }else { shape.value=prev;options(); }
      },
      preset(id,point){
        if(!available().some(t=>t.id===id))throw Error('Cible indisponible');
        if(editor)editor.down(point.x,point.y);
        else {selected=[id];summary();}
      },
      roster(data){roster=data.roster||[];options();pawns.redraw?.();},
      data(){
        const preview=editor?.geometry();
        if(editor&&(!preview||preview.board!==pawns.camera?.()?.board)){
          summary('Placez la figure sur le tableau actif avant de soumettre.');return null;
        }
        return {shape:shape.value,targets:[...selected],...(preview?{preview}:{})};
      },
      reset:()=>{shape.value='single';shape.onchange();},
      pause:()=>setActive(false),
      stop(){setActive(false);quick.remove();room.removeEventListener('click',portrait,true);}
    };
  }
  function guide(form){
    return shapes[form]+' · '+(form==='cone'?'Cliquez pour viser. ↻ tourne, les losanges ouvrent le cône.':
      form==='columns'?'Cliquez pour ajouter. Maj + clic pour superposer. × retire une colonne.':'Cliquez pour placer le centre.')+
      ' Glissez la figure ou ses poignées.';
  }
  function cast(p){
    const symbols={elemental_magic:'♨',mental_magic:'◎',summoning_magic:'ᚱ',necromancy:'☠',healing_magic:'✚',magical_arts:'✧'};
    const scene=n('section','spell-scene '+p.cast);
    const seal=n('span','spell-seal',symbols[p.cast]);
    const sparks=n('span','spell-sparks');
    for(let i=0;i<16;i++){
      const point=n('i','',i%3?'✦':'✧');
      point.style.setProperty('--a',i*22.5+'deg');
      point.style.setProperty('--delay',(i%5)*60+'ms');
      sparks.append(point);
    }
    scene.append(seal,sparks,n('strong','',p.text));
    return scene;
  }
  return {decisions,targeting,builder,cast,canShape,shapes};
})();
