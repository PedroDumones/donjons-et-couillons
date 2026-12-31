// Les modèles et droits viennent du serveur. Aucun jet local.
window.Nature=(()=>{
 const text=[
  'Reconnaître traces, espèces et habitudes animales.','Identifier plantes médicinales, toxiques et comestibles.',
  'Apaiser une bête sauvage que vous n’avez pas blessée.','Percevoir les perturbations et les dangers naturels.',
  'Communiquer avec les animaux.','Adopter un compagnon après accord du MJ. Limite de 1, 2 puis 3 à 60, 75 et 90 %.',
  'Choisir une première forme. Une tentative par repos.','Créer un consommable végétal de 1D4 PV.',
  'Un animal au hasard. Une tentative par repos partagée avec Meute sauvage.','Immobiliser un adversaire un tour.',
  'Voir et entendre à travers un compagnon.','Infliger 1D8 de dégâts végétaux, sans RD.',
  'Deux formes et deux tentatives au total.','+3 RD à un allié ou à soi pendant trois tours.',
  'Trois animaux au hasard, doublons possibles. Une tentative par repos partagée avec Appel de la faune.','Immobiliser plusieurs cibles un tour.',
  'Animer un arbre jusqu’à la fin du combat, avec accord du MJ.','Restaurer 1D10 PV à un allié ou à soi.',
  'Trois formes et trois tentatives au total.','2D10 sans RD dans la zone. Jusqu’à trois gardiens simultanés.',
  'Faire renaître la végétation dévastée avec l’accord du MJ.'
 ];
 const el=(tag,t,cl)=>dcNode(tag,cl||'',t);
 const img=(path,cl)=>{const i=el('img',null,cl);i.src=path;i.alt='';i.loading='lazy';return i};
 const path=k=>'assets/nature/'+k+'.webp';
 const categories=[
  ['Passifs',[1,2,4]],
  ['Métamorphose',[7,13,19]],
  ['Invocations',[6,9,15,17]],
  ['Sorts',[3,5,8,10,11,12,14,16,18,20,21]]
 ];
 const names=()=>Object.fromEntries(TalentCatalog.attributes.flatMap(a=>a.skills));
 function btn(label,fn){
  const b=el('button',label);b.type='button';
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false}};
  return b;
 }
 async function rpc(cid,g,act='read',d={}){
  const {data,error}=await db.rpc('nature_action',{cid,g,act,d});
  if(error)throw error;
  return data;
 }
 function select(rows,multi=false){
  const s=el('select');s.multiple=multi;
  for(const r of rows||[])s.add(new Option(r.name,r.id||r.model));
  return s;
 }
 // Un déplacement renouvelle le stamp, même si le refuge est resté ouvert.
 const recalling=new Set();
 async function recall(cid,g,id,holder){
  if(recalling.has(id))throw Error('Rappel déjà en cours.');
  recalling.add(id);
  try{
   const s=await rpc(cid,g,'read',{holder});
   const pet=s?.pets?.find(p=>p.id===id&&!p.guardian);
   if(!pet||!g||!(s.owner||s.master))throw Error('Compagnon indisponible.');
   if(!pet.deployed)return {};
   if(pet.wild){
    const {error}=await db.rpc('recall_wild_pet',{p_campaign:cid,p_session:g,p_hero:s.hero,
     p_pet:id,p_stamp:pet.stamp,p_token:s.token});
    if(error)throw error;
    return {};
   }
   return await rpc(cid,g,'recall',{holder:s.hero,id,stamp:pet.stamp,token:s.token});
  }finally{recalling.delete(id)}
 }
 function mini(p){
  const card=el('div',null,'pet-mini');
  const hp=el('div',p.hp+' / '+p.cap+' PV','pet-hp');
  hp.style.setProperty('--life',100*p.hp/p.cap+'%');
  const dodge=p.skills?.dodge??Math.min(100,Number(p.values.dexterity)+Number(p.bonus?.dodge||0));
  const stats=el('div',null,'pet-values');
  for(const label of ['⚔ Attaque '+p.attack+' % · '+p.formula,'🛡 RD '+p.armor,'🐾 '+p.steps+' cases','🪶 Esquive '+dodge+' %'])
   stats.append(el('span',label));
  card.append(img(p.portrait,'wild-face'),el('strong',p.name),hp,stats);
  return card;
 }
 function stats(box,p){
  box.append(img(p.portrait,'wild-face'),el('h3',p.name),el('small',p.species+(p.flight?' · 🪽 Vol':'')),
   el('p','Attaque '+p.attack+' % · '+p.formula+(!p.skills&&p.model===6?' (venin inclus)':'')+' · RD '+p.armor+' · '+p.steps+' cases'));
  if(p.hp!=null)box.append(el('p',p.hp+' / '+p.cap+' PV'));
  if(p.description)box.append(el('p',p.description));
  const stats=el('details');stats.append(el('summary','Caractéristiques et compétences'));
  for(const a of TalentCatalog.attributes){
   const v=p.values[a.key];stats.append(el('strong',a.name+' '+v));
   stats.append(el('p',a.skills.map(([k,label])=>label+' '+(skillValue(p,a,k))).join(' · ')));
  }
  if(!p.skills)for(const [k,v] of Object.entries(p.bonus||{}))box.append(el('small',(names()[k]||k)+' +'+v+' '));
  box.append(stats);
 }
 // Les modèles Nature sont immuables. Seuls les PV du bestiaire diffèrent.
 function archetype(model){
  const p=structuredClone(model);
  p.hp=p.cap=[14,10,6,9,12,5,10,4,12,6][p.model-1];
  if(!p.model){
   p.name=p.species='';p.hp=p.cap=1;p.formula='1';p.steps=6;p.size=80;
   p.armor=0;p.flight=false;p.bonus={};p.attack=50;
   for(const a of TalentCatalog.attributes)p.values[a.key]=50;
  }
  return p;
 }
 function skillValue(p,a,k){
  if(p.skills)return p.skills[k];
  if(k==='unarmed_combat')return p.attack;
  const specialty=k==='acrobatics'?'Sauter':k==='perception'?'Fouiller':null;
  return Math.min(100,Number(p.values[a.key])+Number(p.bonus?.[k]||p.bonus?.[specialty]||0));
 }
 function editor(box,original,guardian=false,appearance=false){
  const p=structuredClone(original);
  const fields=el('details');fields.append(el('summary',appearance?'Nom et portrait':'Modifier la fiche'));
  function field(k,label,obj=p){
   const row=el('label',label),i=el('input');i.type=typeof obj[k]==='number'?'number':'text';
   i.value=obj[k]??'';i.oninput=()=>obj[k]=i.type==='number'?Number(i.value):i.value;
   row.append(i);fields.append(row);
  }
  if(!appearance)field('hp','PV');
  if(!guardian){
   field('name','Nom');
   const face=img(p.portrait,'wild-face'),file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';
   file.onchange=async()=>{
    if(!file.files.length)return;
    const source=await createImageBitmap(file.files[0]),side=Math.min(source.width,source.height);
    const canvas=el('canvas');canvas.width=canvas.height=300;
    canvas.getContext('2d').drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,300,300);
    source.close();p.portrait=canvas.toDataURL('image/webp',.8);
    face.src=p.portrait;
   };
   fields.append(face,file);
   if(!appearance){
    for(const [k,label] of Object.entries({species:'Espèce',description:'Description',cap:'PV max.',formula:'Dégâts',armor:'RD',steps:'Cases',size:'Taille (40, 80, 120, 160)'}))field(k,label);
    const flight=el('input'),label=el('label','Vol (arbitrage MJ)');
    flight.type='checkbox';flight.checked=p.flight;flight.onchange=()=>p.flight=flight.checked;
    label.append(flight);fields.append(label);
    const skills={};
    for(const a of TalentCatalog.attributes){
     fields.append(el('h4',a.name));
     field(a.key,a.name,p.values);
     for(const [k,title] of a.skills){
      skills[k]=skillValue(p,a,k);
      field(k,k==='unarmed_combat'?'Combat à mains nues · attaque':title,skills);
     }
    }
    p.skills=skills;
   }
  }
  box.append(fields);return p;
 }
 function picker(box,models,d,initial){
  const choices=models.filter(m=>m.model<=10);
  const list=select(choices),area=el('div');
  list.add(new Option('Animal personnalisé','0'));
  list.value=String(initial||choices[0].model);
  list.onchange=()=>{
   const p=archetype(choices.find(m=>m.model===Number(list.value))||{...choices[0],model:0});
   area.replaceChildren();
   d.profile=editor(area,p);
   area.firstChild.open=true;
  };
  box.append(list,area);list.onchange();
 }
 function holders(header,s,change){
  if(!s.holders?.length)return;
  const list=select(s.holders);list.value=s.hero;list.setAttribute('aria-label','Personnage');
  list.onchange=async()=>{
   list.disabled=true;
   try{await change(list.value)}catch(e){alert(e.message)}
   finally{list.disabled=false;list.value=s.hero}
  };
  header.prepend(list);
 }
 function review(box,cid,q,mj,refresh){
  box.classList.add('wild-review');
  box.append(el('strong',q.title),el('p',text[q.power-1]));
  if(q.names)box.append(el('p',q.names));
  if(q.detail)box.append(el('p',q.detail));
  if(q.profile)stats(box,q.power===6?archetype(q.profile):q.profile);
  if(!mj)return;
  const d={id:q.id};
  if(q.power===6){
   d.profile=archetype(q.profile);
   const choose=btn('Choisir ou personnaliser le compagnon',async()=>{
    const {models}=await rpc(cid,null);
    picker(box,models,d,q.profile.model);choose.remove();
   });
   box.append(choose);
  }
  if(q.amount!=null){
   const i=el('input');i.type='number';i.min=0;i.dataset.petition='nature-'+q.id;i.value=q.amount;i.oninput=()=>d.amount=i.value;
   box.append(el('span',q.power===18?'Soins':'Dégâts par cible'),i);
  }
  for(const [action,label] of [['accept','Accorder'],['deny','Refuser']])
   box.append(btn(label,async()=>{await rpc(cid,null,action,d);if(action==='accept'&&q.power===17)burst(path('a11'),'roots');await refresh()}));
 }
 function burst(src,mode){
  const fx=el('div',null,'wild-burst '+mode);fx.append(img(src));
  for(let i=0;i<16;i++){
   const leaf=el('i');leaf.style.setProperty('--angle',i*22.5+'deg');fx.append(leaf);
  }
  (document.querySelector('.wild-book[open]')||document.body).append(fx);setTimeout(()=>fx.remove(),1600);
 }
 async function open(cid,g=null,after=()=>{},tab=0,pawns,room,slot,holder,preset){
  const scope=typeof dashboardRequest==='undefined'?null:dashboardRequest;
  let state=preset?.state??await rpc(cid,g,'read',{holder}),busy=false,queued=false;
  if(scope!==null&&scope!==dashboardRequest)return;
  if(!state?.owner&&!state?.master)return;
  const inline=slot&&state.owner;
  const dlg=el(inline?'div':'dialog',null,inline?'wild-book wild-inline':'wild-book'),head=el('header'),body=el('section'),status=el('div',null,'wild-status');

  async function send(act,args={}){
   if(busy||Date.now()<(dlg.cooldown||0))return;dlg.cooldown=Date.now()+550;
   busy=true;
   try{
    dlg.aim?.exit();
    const reply=act==='recall'?await recall(cid,g,args.id,state.hero):await rpc(cid,g,act,{token:state.token,holder:state.hero,...args});
    status.textContent=reply.roll?'Jet enregistré · voir le journal':'Enregistré';
    if(reply.roll)Dice2D.later(()=>{
      if(status.isConnected && status.textContent.startsWith('Jet enregistré'))
        status.textContent='D100 · '+reply.roll.die+' — '+(reply.roll.success?'Réussite':'Échec')+(reply.animals?' · '+reply.animals+' · En attente du MJ':'');
    });
    after(reply.roll,act);
    const next=await rpc(cid,g,'read',{holder:state.hero});
    const key=act==='choose'?args.model:next.active;
    if(act==='choose'||next.active!==state.active)burst(path('a'+(key||12)),key?'rise':'fade');
    if(next.slots>state.slots&&next.forms.length<next.slots)tab=1;
    state=next;render(false);
   }finally{busy=false;if(queued)slot?.refresh?.()}
  }
  function render(reset=true){
   const s=state;
   const pages=inline?['Pouvoirs','Métamorphose','Compagnons']:['Talents de Nature','Formes totémiques','Compagnons animaux'];
   const guardians=(s.pets||[]).filter(p=>p.guardian);
   if(g&&s.combat&&guardians.length)pages.push('Gardiens en combat');
   const wild=(s.pets||[]).filter(p=>p.wild);
   const wildTab=g&&wild.length?pages.push('Faune invoquée')-1:-1;
   if(tab>=pages.length)tab=0;
   head.replaceChildren(...pages.map((name,i)=>{
    const b=btn(name,()=>{if(inline)dlg.aim?.exit();tab=i;render()});b.classList.toggle('chosen',tab===i);return b;
   }),btn('↻',async()=>{dlg.aim?.exit();state=await rpc(cid,g,'read',{holder:s.hero});render(false)}),...(inline?[]:[btn('Fermer',()=>dlg.close())]));
   holders(head,s,async holder=>{
    if(busy)return;
    busy=true;
    try{state=await rpc(cid,g,'read',{holder});status.textContent='';render()}finally{busy=false}
   });
   const banner=el('div',null,'wild-banner');
   banner.style.backgroundImage='linear-gradient(90deg,#091d18ed,transparent),url('+path('b'+(tab===wildTab?1:[3,2,1,3][tab]))+')';
   banner.append(el('small','✧  LES SENTIERS DE LA FORÊT'),el('h2',pages[tab]));
   banner.append(el('span',!s.hero?'Arbre réservé à Sakoa':'Nature '+s.lvl+' % · '+s.mp+' PM · '+(s.slots-s.used)+' tentative(s) de métamorphose'));
   const container=el('div',null,'wild-grid');
   body.replaceChildren(banner,container);
   if(reset)body.scrollTop=0;
   const card=()=>{const box=el('article');container.append(box);return box};
   if(s.owner&&s.active&&g)banner.append(btn('Reprendre forme humaine',()=>send('return')));
   if(tab===0){
    for(const z of s.roots||[]){
     const b=card();b.append(el('strong',z.name+' · immobilisé un tour'));
     if(s.master)b.append(btn('Libérer',()=>send('release',z)));
    }
    for(const z of s.bark||[]){
     const b=card();b.append(el('strong',z.name+' · +3 RD · '+z.turns+' tour(s)'));
     if(s.master)b.append(btn('Passer un tour',()=>send('turn',z)));
    }
    const menu=el('select');
    if(inline&&!s.active){
     menu.setAttribute('aria-label','Pouvoir de Nature');
     menu.add(new Option('Choisir un pouvoir…',''));
     container.append(menu);
     menu.onchange=()=>{
      dlg.aim?.exit();
      for(const row of container.querySelectorAll('.wild-power'))row.hidden=row.dataset.power!==menu.value;
     };
    }
    for(const [label,ids] of categories){
     const group=el('optgroup');group.label=label;
     if(!inline)
     container.append(el('h3',label,'wild-group'));
     for(const p of s.powers.filter(p=>ids.includes(p.i))){
      if(inline&&(s.active||!p.cost||s.lvl<p.lvl))continue;
      const box=card(),i=p.i;
      if(inline){
       group.append(new Option(p.title+' · '+p.cost+' PM',i));
       box.dataset.power=i;box.hidden=true;
      }
      box.className='wild-power'+(s.lvl>=p.lvl?' earned':'');
      box.append(el('small',p.lvl+' %'+(p.cost?' · '+p.cost+' PM':'')+(s.hero&&s.lvl<p.lvl?' · Verrouillé':'')),el('h3',p.title),el('p',text[i-1]));
      if(!g||!s.owner||s.active||s.lvl<p.lvl||!p.cost)continue;
      if([10,12,14,16,17,20].includes(i)&&!s.combat){box.append(el('small','Combat requis'));continue}
      if(s.called&&[9,15].includes(i)){box.append(el('small','Invocation épuisée · repos requis'));continue}
      if(s.mp<p.cost){box.append(el('small','PM insuffisants'));continue}
      const use=el('details');use.append(el('summary','Invoquer'));
      const multi=[16,20].includes(i),target=[10,12,16,20].includes(i)?s.enemies||[]:[14,18].includes(i)?s.allies:null;
      const list=select(i===6?s.models.slice(0,10):i===11?s.pets?.filter(p=>!p.guardian&&!p.wild):target,multi);
      if(i===6||i===11||target)use.append(list);
      if(preset?.power===i)list.value=preset.id;
      if(multi&&pawns)use.append(btn('Tracer une zone',()=>{
       if(pawns.aim)throw Error('Terminez le ciblage en cours.');
       // Conserver la saisie et le dialogue pendant la sélection sur la table.
       if(!inline){
        dlg.style.visibility='hidden';dlg.style.pointerEvents='none';
        dlg.onclose=null;dlg.close();
       }
       const bar=el('div',null,'wild-aim'),summary=el('span','Tracer un cercle sur le tableau');
       function exit(){
        pawns.aim=null;bar.remove();pawns.redraw?.();
        if(inline){dlg.aim=null;return}
        dlg.style.visibility='';dlg.style.pointerEvents='';
        if(!room.isConnected){dlg.remove();return}
        dlg.showModal();dlg.onclose=()=>{if(!dlg.open&&!dlg.style.visibility)dlg.remove()};
       }
       pawns.aim=SpellZones.editor({shape:'burst',school:'nature',redraw:()=>pawns.redraw?.(),exit,
        change(hits){
         for(const o of list.options)o.selected=hits.some(p=>p.id===o.value);
         summary.textContent=list.selectedOptions.length+' cible(s) · déplacer ou redimensionner le cercle';
        }});
       if(inline)dlg.aim=pawns.aim;
       bar.append(summary,btn(inline?'Terminer le ciblage':'Revenir au carnet',exit));room.append(bar);pawns.redraw?.();
      }));
      const detail=el('input');detail.placeholder='Précisions pour le MJ';
      use.append(detail,btn('Lancer · '+p.cost+' PM',()=>send('cast',{power:i,pet:i===11?list.value:undefined,detail:detail.value,model:i===6?Number(list.value):undefined,targets:[...list.selectedOptions].map(o=>o.value)})));
      if(inline)box.append(...[...use.children].slice(1));
      else box.append(use);
     }
     if(inline&&group.children.length)menu.append(group);
    }
   }else if(tab===1){
    const acquired=s.forms||[];
    const choosing=s.owner&&acquired.length<s.slots;
    if(!choosing&&!acquired.length)card().append(el('p','Aucun totem acquis.'));
    for(const p of s.models.slice(0,10)){
     if(!choosing&&!acquired.includes(p.model))continue;
     const box=card();stats(box,p);
     box.append(el('p','PV · '+Math.floor(p.values.constitution/10)+' + 1D5'));
     if(s.forms?.includes(p.model)){
      box.append(el('strong','✧ Totem acquis'));
      if(s.owner&&g&&!s.active&&s.used<s.slots)box.append(btn('Métamorphose · 1 PM',()=>send('cast',{power:22,model:p.model})));
     }else if(choosing)box.append(btn('Choisir ce totem',()=>{
      if(confirm(p.name+' — choix définitif. Confirmer ?'))return send('choose',{model:p.model});
     }));
    }
   }else{
    const group=tab===wildTab?wild:tab===3?guardians:(s.pets||[]).filter(p=>!p.guardian&&!p.wild);
    if(s.hero&&tab!==wildTab)banner.append(el('p',group.length+' / '+(tab===3?s.trees+' gardiens':s.limit+' animaux')));
    if(tab===2&&s.master&&s.hero&&group.length<s.limit){
     const add=card();
     add.append(btn('Attribuer un compagnon',()=>{
      const d={};add.replaceChildren();picker(add,s.models,d);
      add.append(btn('Confirmer l’attribution',()=>send('assign',d)),btn('Annuler',()=>render(false)));
     }));
    }
    if(!group.length)card().append(el('p','Aucun compagnon dans ce refuge.'));
    for(const p of group){
     const box=card();box.append(mini(p));
     const more=el('details');more.append(el('summary','Fiche complète'));stats(more,p);box.append(more);
     if(s.master){
      const profile=editor(box,p,p.guardian||p.wild);
      box.append(btn('Enregistrer',()=>send('edit',{id:p.id,stamp:p.stamp,profile})));
     }else if(!g&&tab===2){
      const look=editor(box,p,false,true);
      box.append(btn('Enregistrer le nom et le portrait',()=>send('appearance',{id:p.id,stamp:p.stamp,name:look.name,portrait:look.portrait})));
     }
     if(g&&(tab===2||p.wild)&&p.deployed)box.append(btn('Rappeler la créature',()=>send('recall',{id:p.id})));
     if(g&&p.hp&&(!s.master||tab===2)){
      if(tab===2&&!p.deployed){
       box.append(btn('Faire apparaître',()=>send('deploy',{id:p.id})));
       continue;
      }
      if(tab!==2&&!(p.wild&&p.deployed))box.append(btn('Déployer',()=>send('deploy',{id:p.id})));
      if(s.enemies?.length){
       const list=select(s.enemies);box.append(list,btn('Attaquer',()=>send('attack',{id:p.id,enemy:list.value})));
      }
     }
    }
   }
  }
  dlg.append(head,status,body);
  if(inline){
   if(!slot.isConnected)return;
   slot.replaceChildren(dlg);slot.hidden=false;render();
   slot.refresh=async()=>{
     if(busy){queued=true;return}
     queued=false;
     if(!dlg.isConnected||slot.hidden)return;
     busy=true;
     try{
       const next=await rpc(cid,g,'read',{holder:state.hero});
       if(!dlg.isConnected||slot.hidden)return;
       state=next;
       if(!dlg.aim&&!dlg.querySelector('input:focus,textarea:focus,select:focus')&&
          !dlg.querySelector('select[aria-label="Pouvoir de Nature"]')?.value)render(false);
     }catch(e){status.textContent=e.message}
     finally{busy=false;if(queued)slot.refresh()}
   };
   if(preset){
    const row=dlg.querySelector('[data-power="'+preset.power+'"]');
    const select=dlg.querySelector('select[aria-label="Pouvoir de Nature"]');
    if(!row||!select||!row.querySelector('select')?.value)throw Error('Pouvoir ou cible indisponible');
    select.value=preset.power;select.onchange();
    row.scrollIntoView({block:'nearest'});
    if([16,20].includes(preset.power)){
      row.querySelector('button').click();
      pawns.aim?.down(preset.point.x,preset.point.y);
    }
    preset=null;
   }
   return;
  }
  dlg.onclose=()=>{if(!dlg.open&&!dlg.style.visibility)dlg.remove()};document.body.append(dlg);render();dlg.showModal();
 }
 function tile(grid,cid){
  const b=btn('Nature et compagnons',()=>open(cid));b.className='dashboard-tile';
  b.replaceChildren(img(path('a12'),'tile-icon wild-icon'),el('strong','Nature et compagnons'));grid.append(b);
 }
 return {tile,open,review,burst,mini,rpc,holders,recall};
})();
