// Calque local projeté dans le même repère que le canevas de l’Atlas.
window.AtlasNotes = ({cid,mj,stage,tools,info,closeInfo,refresh,say,active,explore}) => {
  const n=dcNode, notes=new Map(), layer=n('div','atlas-pins');
  stage.insertBefore(layer,info);
  const symbols=[
    ['Habitation','M2 11L12 3 22 11M5 9V21H19V9M10 21V14H14V21'],
    ['Taverne','M4 5H16V21H4ZM16 8H21V16H16M8 9V17M12 9V17'],
    ['Commerce','M3 10L6 4H18L21 10ZM5 10V20H19V10M10 20V14H14V20'],
    ['Temple','M2 9L12 3 22 9ZM6 9V19M12 9V19M18 9V19M3 20H21'],
    ['Château','M3 4V20H21V4H17V9H14V3H10V9H7V4ZM10 20V15H14V20'],
    ['Danger','M12 3L22 21H2ZM12 9V14M12 17V18'],
    ['Combat','M3 3L7 4 20 20M21 3L17 4 4 20M3 14L10 21M21 14L14 21'],
    ['Trésor','M3 10Q3 4 8 4H16Q21 4 21 10V20H3ZM3 11H21M10 11V15H14V11'],
    ['Quête','M6 22V3L20 6 6 12'],
    ['Mystère','M6 8C6 1 18 1 18 8Q18 11 12 13V15M12 19V20'],
    ['Forêt','M12 2L5 11H8L3 18H21L16 11H19ZM12 18V22'],
    ['Port','M12 8A3 3 0 1 1 12.1 8V21M6 11H18M3 14Q12 28 21 14M3 17V14H6M18 14H21V17'],
    ['Créature','M3 3L9 8H15L21 3 19 15 12 21 5 15ZM8 12L10 14M16 12L14 14'],
    ['Campement','M10 3L21 20H3L14 3M8 20L12 13 16 20'],
    ['Lieu remarquable','M12 2L15 9 22 12 15 15 12 22 9 15 2 12 9 9Z']
  ];
  function icon(i){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const path=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',symbols[i][1]);svg.append(path);return svg;
  }
  function btn(parent,label,fn){
    const b=n('button','',label);b.type='button';b.onclick=fn;parent.append(b);return b;
  }
  function field(parent,label,type,value,options){
    const wrap=n('label','',label), el=n(type);
    if(options)for(const [v,t] of options)el.add(new Option(t,v));
    el.value=value??'';wrap.append(el);parent.append(wrap);return el;
  }
  const choices=symbols.map(([name],i)=>[i,name]);
  let roster,placing=null,opened=null,saving=false;
  const annotate=btn(tools,'Annoter',()=>placing?closeInfo():place({symbol:14,color:'#efbf69',scope:'private'}));
  const filters=n('div','atlas-filters ui-card');filters.hidden=true;stage.append(filters);
  const toggle=btn(tools,'Filtres',()=>{filters.hidden=!filters.hidden;toggle.setAttribute('aria-expanded',!filters.hidden);if(!filters.hidden)closeInfo()});
  const search=field(filters,'Recherche','input','');search.type='search';search.placeholder='Titre ou description';
  const group=field(filters,'Annotations','select','all',[['all','Toutes'],['mine','Les miennes'],['shared','Partagées'],['gm','Du MJ'],['none','Masquer tout']]);
  const category=field(filters,'Symbole','select','',[['','Tous'],...choices]);
  btn(filters,'Fermer',()=>toggle.click());
  function filter(){
    const term=search.value.trim().toLocaleLowerCase('fr');
    for(const {a,b} of notes.values()){
      b.hidden=!(group.value==='all'||group.value==='mine'&&a.mine||group.value==='shared'&&a.scope==='shared'||group.value==='gm'&&a.gm)
        ||category.value!==''&&+category.value!==a.symbol||!(a.title+' '+a.body).toLocaleLowerCase('fr').includes(term);
      if(b.hidden&&opened===a.id)closeInfo();
    }
  }
  filters.oninput=filter;
  function cancel(){
    placing=null;opened=null;annotate.textContent='Annoter';stage.classList.remove('placing');
    info.classList.remove('atlas-note');
  }
  function place(a){
    closeInfo();explore();filters.hidden=true;toggle.setAttribute('aria-expanded','false');placing=a;opened=a.id;
    annotate.textContent='Annuler le placement';stage.classList.add('placing');
    say('Cliquez sur la carte pour choisir la position.');
  }
  function open(a,edit=false){
    closeInfo();filters.hidden=true;toggle.setAttribute('aria-expanded','false');opened=a.id;info.hidden=false;info.classList.add('atlas-note');
    const heading=n('strong','ui-header',edit?'Annotation':a.title);
    const glyph=icon(a.symbol);glyph.style.color=a.color;heading.prepend(glyph);info.append(heading);
    const scopes=[['private',(a.gm??mj)?'Secrète (MJ)':'Personnelle (auteur et MJ)'],['shared','Partagée']];
    if((mj && (a.gm??true))||a.scope==='target')scopes.push(['target','Ciblée']);
    if(edit){
      const title=field(info,'Nom','input',a.title);title.maxLength=100;
      const body=field(info,'Description','textarea',a.body);body.maxLength=5000;body.rows=4;
      const symbol=field(info,'Symbole','select',a.symbol,choices);
      const color=field(info,'Couleur','input');color.type='color';color.value=a.color;
      symbol.onchange=()=>glyph.firstChild.setAttribute('d',symbols[symbol.value][1]);
      color.oninput=()=>glyph.style.color=color.value;
      const scope=field(info,'Visibilité','select',a.scope,scopes);
      const targets=n('div');info.append(targets);
      for(const hero of roster||[]){
        const label=n('label'), box=n('input');box.type='checkbox';box.value=hero.id;
        box.checked=a.targets?.includes(hero.id)||false;label.append(box,' '+hero.name);targets.append(label);
      }
      scope.onchange=()=>targets.hidden=scope.value!=='target';scope.onchange();
      const draft=()=>({...a,title:title.value.trim(),body:body.value,symbol:+symbol.value,color:color.value,
        scope:scope.value,targets:[...targets.querySelectorAll(':checked')].map(b=>b.value)});
      btn(info,'Enregistrer',()=>{
        const d=draft();
        if(!d.title){title.focus();say('Nom requis');return}
        if(d.scope==='target'&&!d.targets.length){say('Choisissez un aventurier');return}
        write('save',d);
      }).className='ui-primary';
      btn(info,'Déplacer',()=>place(draft()));title.focus();
    }else{
      info.append(n('p','',a.body),n('small','',a.byline+' · '+scopes.find(([k])=>k===a.scope)[1]));
      if(mj||a.mine){
        btn(info,'Modifier',()=>open(a,true));
        btn(info,'Supprimer',async()=>{
          if(await confirmAction('Supprimer « '+a.title+' » ?')&&active()&&opened===a.id)write('delete',a);
        }).className='ui-danger';
      }
    }
    btn(info,edit?'Annuler':'Fermer',closeInfo);
  }
  async function rpc(action,data){
    const r=await db.rpc('atlas_notes',{p_campaign:cid,p_action:action,p_data:data});
    if(r.error)throw r.error;
    return r.data;
  }
  async function write(action,a){
    if(saving)return;
    saving=true;info.inert=true;
    try{
      await rpc(action,a);
      if(!active())return;
      if(opened===a.id&&info.classList.contains('atlas-note'))closeInfo();
      refresh();
    }catch(e){say(e.message||'Enregistrement impossible')}
    finally{saving=false;info.inert=false}
  }
  function reset(){
    closeInfo();notes.clear();layer.replaceChildren();filters.hidden=true;layer.hidden=true;
  }
  function apply(delta){
    if(!delta){reset();return}
    if(!delta.put.length&&!delta.remove.length)return;
    for(const id of delta.remove){
      if(opened===id)closeInfo();
      notes.get(id)?.b.remove();notes.delete(id);
    }
    for(const a of delta.put){
      if(opened===a.id){closeInfo();say('Annotation modifiée. Rouvrez sa fiche.')}
      const b=notes.get(a.id)?.b||btn(layer,'',null);
      b.onclick=()=>open(a);b.title=a.title;b.setAttribute('aria-label',a.title);
      b.style.color=a.color;b.replaceChildren(icon(a.symbol));notes.set(a.id,{a,b});
    }
    filter();
  }
  return {cancel,reset,apply,
    read:async(map,revision,change)=>{
      const r=await rpc('read',{map,revision,roster:mj&&(!roster||change),
        known:change?{}:Object.fromEntries([...notes].map(([id,{a}])=>[id,a.version]))});
      if(r.roster)roster=r.roster;
      return r;
    },
    get placing(){return !!placing},
    click(p,m){open({...placing,map:m.id,x:(p.x+.5)/m.w,y:(p.y+.5)/m.h},true)},
    draw(m,x,y,s){
      layer.hidden=false;
      for(const {a,b} of notes.values()){
        b.style.left=(x+a.x*m.w*s)+'px';b.style.top=(y+a.y*m.h*s)+'px';
      }
    }
  };
};
