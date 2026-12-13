window.CharacterSheet = {
 async open(client,id,container,onBack,options={}) {
  const root=document.createElement('section');root.className='character-creator final-sheet';container.replaceChildren(root);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
  root.append(button('← Retour',onBack));const body=node('div','Chargement de la fiche…');root.append(body);
  try {
   const queries=[client.from('characters').select('*').eq('id',id).single(),...['character_attributes','character_skills','character_inventory','character_equipment'].map(t=>client.from(t).select('*').eq('character_id',id)),client.from('character_talents').select('active,talent_catalog(name,description,skill_key,frequency,pending)').eq('character_id',id).eq('active',true)];
   const results=await Promise.all(queries);for(const r of results)if(r.error)throw r.error;if(!root.isConnected)return;
   const [c,attrs,skills,items,gear,talents]=results.map(r=>r.data);const a=attrs[0]||{};const review=options.review&&c.status==='draft';
   const attributes={strength:['⚔️','Force'],dexterity:['🏹','Dextérité'],constitution:['🛡️','Constitution'],intelligence:['📚','Intelligence'],power:['🔮','Pouvoir'],charisma:['👑','Charisme']};
   const equipped=items.filter(x=>gear.some(g=>g.inventory_id===x.id));
   const dodge=equipped.reduce((v,x)=>v+Number(x.dodge_bonus||0),0);
   const endurance=skills.find(x=>x.skill_key==='endurance')?.value||0;
   const rd=equipped.reduce((v,x)=>v+Number(x.damage_reduction||0),0)+(endurance>=75?1:0)+(endurance>=90?1:0);
   const header=node('header',null,'fs-header');header.append(node('small','✦ DONJONS & COUILLONS ✦'),node('h1',`${c.first_name} ${c.last_name}`),node('p',c.origin?`Originaire de ${c.origin}`:''));
   const portrait=node('div');header.append(portrait,node('p',[c.age!=null?`${c.age} ans`:'',c.height_cm!=null?`${c.height_cm} cm`:'',c.weight_kg!=null?`${c.weight_kg} kg`:''].filter(Boolean).join(' · ')),node('small',review?'Récapitulatif avant validation':c.status==='active'?'Registre des aventuriers':'Personnage en cours de création'));
   body.replaceChildren(header);
   const {data:auth}=await client.auth.getUser();if(!root.isConnected)return;
   window.CharacterPortrait.mount(client,c,portrait,auth.user?.id===c.user_id);
   const section=title=>{const s=node('section',null,'final-section fs-section');s.append(node('h2',`✦ ${title} ✦`));body.append(s);return s;};
   const line=(s,label,value)=>{const r=node('div',null,'final-line');r.append(node('strong',label),node('span',value===null||value===undefined||value===''?'—':String(value)));s.append(r);};
   const grid=(s,cls='')=>{const g=node('div',null,'fs-grid '+cls);s.append(g);return g;};
   const meter=(value,max,color)=>{const m=node('div',null,'fs-meter');const f=node('div');f.style.width=`${Math.max(0,Math.min(100,Number(value)/Number(max)*100||0))}%`;f.style.background=color;m.append(f);return m;};
   const card=(g,icon,title,value,desc)=>{const d=node('article',null,'fs-card');d.append(node('span',icon,'fs-icon'),node('strong',title),node('div',value,'fs-value'));if(desc)d.append(node('p',desc));g.append(d);return d;};
   const stats=grid(body,'fs-three');for(const [icon,label,current,max,color] of [['♥','Points de vie',c.hp_current,c.hp_max,'#df7568'],['💧','Points de magie',c.mp_current,c.mp_max,'#7baee3']]){const d=card(stats,icon,label,`${current} / ${max}`);d.querySelector('.fs-value').style.color=color;d.append(meter(current,max,color));}card(stats,'🪙','Or personnel',`${c.gold} PO`);
   let s=section('Les attributs de l’aventurier');let g=grid(s);for(const [k,[icon,label]] of Object.entries(attributes)){const d=card(g,icon,label,`${a[k]??'—'} %`);d.append(meter(a[k],100,'#c6a56a'));}
   s=section('Les compétences');for(const [k,[icon,label]] of Object.entries(attributes)){const d=node('details',null,'fs-details');d.append(node('summary',`${icon} ${label} — ${a[k]??'—'} %`));for(const sk of skills.filter(x=>x.attribute_key===k))line(d,sk.skill_name,`${sk.value} %${sk.skill_key==='dodge'&&dodge?` (+${dodge} équipement)` :''}`);s.append(d);}
   const itemIcon=x=>({weapon:'🗡️',armor:'🛡️',shield:'🛡️',potion:'🧪',accessory:'💍',misc:'🎒'}[x?.category]||'◇');
   const effects=x=>[x.damage_formula,x.damage_reduction?`RD ${x.damage_reduction}`:'',x.dodge_bonus?`Esquive +${x.dodge_bonus}%`:'',x.healing_formula,x.description].filter(Boolean).join(' · ');
   s=section('L’arsenal');g=grid(s,'fs-three');const slots={right_hand:'Main droite',left_hand:'Main gauche',armor:'Armure',helmet:'Casque',boots:'Bottes',necklace:'Collier',right_ring:'Bague droite',left_ring:'Bague gauche'};for(const [k,l] of Object.entries(slots)){const x=items.find(x=>x.id===gear.find(y=>y.slot===k)?.inventory_id);card(g,itemIcon(x),l,x?.name||'Vide',x?effects(x):'');}line(s,'Protection totale',`${rd} RD`);line(s,'Bonus d’esquive',`+${dodge} %`);
   s=section('Les dons du destin');g=grid(s);if(!talents.length)s.append(node('p','Aucun talent actif.'));const talentIcons={armed_combat:'⚔️',archery:'🏹',endurance:'🛡️',crafting:'⚒️',elemental_magic:'🔥',mental_magic:'♥',summoning_magic:'♠',necromancy:'♣',healing_magic:'✨',magical_arts:'🔮',leadership:'👑'};for(const t of talents){const x=t.talent_catalog;if(!x)throw new Error('Catalogue de talents inaccessible.');card(g,talentIcons[x.skill_key]||'✦',x.name,'',x.description+(x.frequency==='daily'?' — 1 fois par jour':x.frequency==='weekly'?' — 1 fois par semaine':'')+(x.pending?' — effet à préciser avec le MJ':''));}
   s=section('Inventaire personnel');g=grid(s);if(!items.length)s.append(node('p','Inventaire vide.'));for(const x of items)card(g,itemIcon(x),`${x.name} × ${x.quantity}`,'',effects(x));
   s=section('Le livre de votre vie');const parchment=node('div',null,'fs-parchment');s.append(parchment);line(parchment,'Sexe',c.gender);for(const [k,l] of Object.entries({physical_description:'Apparence',backstory:'Histoire personnelle',personality:'Personnalité',deity:'Divinité',personal_objective:'Objectif personnel',additional_notes:'Notes et secrets'})){parchment.append(node('h3',l),node('p',c[k]||'Non renseigné'));}
   s=section('Votre plus grande crainte');s.classList.add('fs-fear');s.append(node('div','👁️','fs-icon'),node('h3',c.phobia||'—'));
   s=section('Le secret de votre âme');s.classList.add('fs-soul');const moral=(c.alignment||'').toLowerCase();s.style.setProperty('--moral',moral.includes('mauvais')?'#ef7770':moral.includes('bon')?'#65e59a':'#efca55');const rune=node('div',null,'fs-rune');rune.innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55"/><circle cx="60" cy="60" r="46" stroke-dasharray="2 4"/><path d="M60 7 L106 86 L14 86 Z M60 113 L14 34 L106 34 Z"/><circle cx="60" cy="60" r="12" fill="currentColor"/></svg>';s.append(rune,node('h3',c.alignment||'—'),node('p','Visible uniquement par le joueur propriétaire et son MJ.'));
   if(review){s=section('Achever la création');s.append(node('p','Cette validation est définitive. Vous ne pourrez plus redistribuer vos points, relancer vos dés ou recommencer vos achats. Votre fiche restera disponible.'));const status=node('p','');status.setAttribute('role','status');const b=button('Valider définitivement mon personnage',async()=>{if(!confirm('Valider définitivement ce personnage ?'))return;b.disabled=true;try{const {error}=await client.rpc('finalize_character',{p_character_id:id});if(error)throw error;if(root.isConnected)await this.open(client,id,container,onBack);}catch(e){if(root.isConnected){status.textContent=e.message;b.disabled=false;}}});s.append(b,status);}
  }catch(e){if(root.isConnected){body.replaceChildren(node('p',e.message,'character-error'),button('Réessayer',()=>this.open(client,id,container,onBack,options)));}}
 }
};
window.CharacterSheet = {
 async open(client,id,container,onBack,options={}) {
  const root=document.createElement('section');root.className='character-creator final-sheet';container.replaceChildren(root);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
  root.append(button('← Retour',onBack));const body=node('div','Chargement de la fiche…');root.append(body);
  try {
   const queries=[client.from('characters').select('*').eq('id',id).single(),...['character_attributes','character_skills','character_inventory','character_equipment'].map(t=>client.from(t).select('*').eq('character_id',id)),client.from('character_talents').select('active,talent_catalog(name,description,skill_key,frequency,pending)').eq('character_id',id).eq('active',true)];
   const results=await Promise.all(queries);for(const r of results)if(r.error)throw r.error;if(!root.isConnected)return;
   const [c,attrs,skills,items,gear,talents]=results.map(r=>r.data);const a=attrs[0]||{};const review=options.review&&c.status==='draft';
   body.replaceChildren(node('h1',`${c.first_name} ${c.last_name}`),node('p',review?'Récapitulatif avant validation':c.status==='active'?'Fiche de personnage — personnage créé':'Personnage en cours de création'));
   const portrait=node('div');body.insertBefore(portrait,body.children[1]);
   const {data:auth}=await client.auth.getUser();if(!root.isConnected)return;
   window.CharacterPortrait.mount(client,c,portrait,auth.user?.id===c.user_id);
   const section=title=>{const s=node('section',null,'final-section');s.append(node('h2',title));body.append(s);return s;};
   const line=(s,label,value)=>{const r=node('div',null,'final-line');r.append(node('strong',label),node('span',value===null||value===undefined||value===''?'—':String(value)));s.append(r);};
   let s=section('⚔️ État du personnage');line(s,'PV',`${c.hp_current} / ${c.hp_max}`);line(s,'PM',`${c.mp_current} / ${c.mp_max}`);line(s,'Or personnel',`${c.gold} PO`);line(s,'Alignement secret',c.alignment);line(s,'Phobie',c.phobia);
   s=section('Identité');for(const [k,l] of Object.entries({gender:'Sexe',age:'Âge',height_cm:'Taille (cm)',weight_kg:'Poids (kg)',origin:'Origine',physical_description:'Description physique',personality:'Personnalité',backstory:'Histoire',deity:'Divinité',personal_objective:'Objectif personnel',additional_notes:'Notes personnelles'}))line(s,l,c[k]);
   s=section('Caractéristiques et compétences');for(const [k,l] of Object.entries({strength:'Force',dexterity:'Dextérité',constitution:'Constitution',intelligence:'Intelligence',power:'Pouvoir',charisma:'Charisme'})){const group=node('div',null,'final-group');group.append(node('h3',`${l} — ${a[k]??'—'} %`));for(const sk of skills.filter(x=>x.attribute_key===k))line(group,sk.skill_name,`${sk.value} %`);s.append(group);}
   s=section('Talents actifs');if(!talents.length)s.append(node('p','Aucun talent actif.'));for(const t of talents){const x=t.talent_catalog;if(!x)throw new Error('Catalogue de talents inaccessible.');line(s,x.name,x.description+(x.frequency==='daily'?' — 1 fois par jour':x.frequency==='weekly'?' — 1 fois par semaine':'')+(x.pending?' — effet à préciser avec le MJ':''));}
   s=section('Équipement');const slots={right_hand:'Main droite',left_hand:'Main gauche',armor:'Armure',helmet:'Casque',boots:'Bottes',necklace:'Collier',right_ring:'Bague droite',left_ring:'Bague gauche'};for(const [k,l] of Object.entries(slots)){const g=gear.find(x=>x.slot===k);line(s,l,items.find(x=>x.id===g?.inventory_id)?.name||'Vide');}const equipped=items.filter(x=>gear.some(g=>g.inventory_id===x.id));line(s,'Réduction de dégâts',equipped.reduce((v,x)=>v+Number(x.damage_reduction||0),0)+(skills.find(x=>x.skill_key==='endurance')?.value>=75?1:0)+(skills.find(x=>x.skill_key==='endurance')?.value>=90?1:0));line(s,'Bonus d’esquive',`+${equipped.reduce((v,x)=>v+Number(x.dodge_bonus||0),0)} %`);
   s=section('Inventaire');if(!items.length)s.append(node('p','Inventaire vide.'));for(const x of items)line(s,`${x.name} × ${x.quantity}`, [x.damage_formula,x.damage_reduction?`RD ${x.damage_reduction}`:'',x.dodge_bonus?`Esquive +${x.dodge_bonus}%`:'',x.healing_formula,x.description].filter(Boolean).join(' · ')||'—');
   if(review){s=section('Achever la création');s.append(node('p','Cette validation est définitive. Vous ne pourrez plus redistribuer vos points, relancer vos dés ou recommencer vos achats. Votre fiche restera disponible.'));const status=node('p','');status.setAttribute('role','status');const b=button('Valider définitivement mon personnage',async()=>{if(!confirm('Valider définitivement ce personnage ?'))return;b.disabled=true;try{const {error}=await client.rpc('finalize_character',{p_character_id:id});if(error)throw error;if(root.isConnected)await this.open(client,id,container,onBack);}catch(e){if(root.isConnected){status.textContent=e.message;b.disabled=false;}}});s.append(b,status);}
  }catch(e){if(root.isConnected){body.replaceChildren(node('p',e.message,'character-error'),button('Réessayer',()=>this.open(client,id,container,onBack,options)));}}
 }
};
