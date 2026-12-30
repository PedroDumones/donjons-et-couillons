window.CharacterSheet = {
 mark(el,sources,key,base,total,other={}){
   const parts=sources?.[key];
   if(!parts?.length||!el)return;
   const sign=n=>(n>0?'+':'')+n;
   const sum=parts.reduce((s,x)=>s+x.value,0);
   const tips=['Valeur de base · '+base,...parts.map(x=>x.name+' · '+sign(x.value))];
   let diff=total-base-sum;
   for(const [label,value] of Object.entries(other))if(value){
     tips.push(label+' · '+sign(value));diff-=value;
   }
   if(diff)tips.push((total===100?'Plafond':'Autres effets')+' · '+sign(diff));
   tips.push('Valeur effective · '+total);
   const suffix=document.createElement('small');
   suffix.textContent=' ('+sign(sum)+')';
   el.append(suffix);el.classList.add('gear-delta');
   el.title=tips.join('\n');
   const movement=el.querySelector('.movement-tip');
   if(movement)movement.textContent+=' · '+parts.map(x=>x.name+' '+sign(x.value)).join(' · ');
   el.setAttribute('aria-description',el.title);
   // Appui long sur mobile sans déclencher le jet de la ligne.
   el.oncontextmenu=e=>{
     e.preventDefault();
     const tip=document.createElement('div');
     tip.popover='auto';tip.className='gear-hint';
     tip.textContent=el.title;
     tip.ontoggle=ev=>{if(ev.newState==='closed')tip.remove();};
     (el.closest('dialog')||document.body).append(tip);
     tip.showPopover();
   };
 },
 meter(el,key,current,max){
   const parts=el.gearParts?.[key];
   if(!parts?.length)return;
   const amount=parts.reduce((s,x)=>s+x.value,0);
   const val=document.createElement('b');
   val.textContent=max;
   el.replaceChildren((key==='hp'?'PV':'PM')+'   '+current+' / ',val);
   this.mark(val,el.gearParts,key,max-amount,max);
 },
 decorate(root,sources,rd,dodge){
   for(const [key,total] of [['rd',rd],['dodge',dodge],['steps',null]]){
     const el=root.querySelector(key==='steps'?'.movement-badge':key==='rd'?'.hero-defense:not(.dodge) b':'.hero-defense.dodge b');
     if(!el||!sources[key])continue;
     const n=total??el.querySelectorAll('.step').length;
     this.mark(el,sources,key,n-sources[key].reduce((s,x)=>s+x.value,0),n);
   }
 },
 stats(items,gear,skills) {
   const attributes={strength:['⚔️','Force'],dexterity:['🏹','Dextérité'],constitution:['🛡️','Constitution'],intelligence:['📚','Intelligence'],power:['🔮','Pouvoir'],charisma:['👑','Charisme']};
   const equipped=items.filter(x=>gear.some(g=>g.inventory_id===x.id));
   const flatDodge=equipped.reduce((v,x)=>v+Number(x.dodge_bonus||0),0);
   const endurance=skills.find(x=>x.skill_key==='endurance')?.value||0;
   const rd=equipped.reduce((v,x)=>v+Number(x.damage_reduction||0),0)+(endurance>=75?1:0)+(endurance>=90?1:0);
   const effects=x=>[x.damage_formula,x.damage_reduction?`RD ${x.damage_reduction}`:'',x.dodge_bonus?`Esquive +${x.dodge_bonus}%`:'',x.healing_formula && x.healing_formula+' '+Trade.resource(x),x.description].filter(Boolean).join(' · ');
   const slots={right_hand:'Main droite',left_hand:'Main gauche',armor:'Armure',helmet:'Casque',boots:'Bottes',necklace:'Collier',right_ring:'Bague droite',left_ring:'Bague gauche'};
   const magic=Object.create(null),sources=Object.create(null);
   for(const item of equipped){
     const add=(key,value,mechanical=true)=>{
       if(!value)return;
       (sources[key]??=[]).push({name:item.name,value});
       if(mechanical)magic[key]=(magic[key]||0)+value;
     };
     add('rd',item.damage_reduction,false);
     add('dodge',item.dodge_bonus,false);
     for(const [key,v] of Object.entries(item.relic?.effects||{})){
       add(key,v);
       if(Object.hasOwn(attributes,key))for(const sk of skills)if(sk.attribute_key===key)add(sk.skill_key,v);
     }
   }
   const dodge=flatDodge+(magic.dodge||0);
   delete magic.dodge;
   return {attributes,equipped,rd,dodge,flatDodge,slots,effects,magic,sources};
 },
 passive(key,rank){
   return (key==='charm'&&rank>=4)||(['bluff','diplomacy'].includes(key)&&rank>=6)?5:0;
 },
 effective(skill,magic,dodge,stealth=0,passive=0){
   const key=skill.skill_key;
   return this.capped(skill.value,(magic[key]||0)+(key==='dodge'?dodge:key==='stealth'?stealth:0)+passive);
 },
 dodgeBonus(base,dawn,rogue){return base+(dawn||0)+(rogue||0);},
 capped(value,bonus){return Math.min(100,value+(bonus||0));},
 transformed(skills,attrs,form){
   for(const skill of skills)skill.value=this.capped(attrs[skill.attribute_key],form.bonus?.[skill.skill_key]);
 },
 vitals(c){return [['PV',c.hp_current,c.hp_max],['PM',c.mp_current,c.mp_max]];},
 async open(client,id,container,onBack,options={}) {
  const root=document.createElement('section');root.className='character-creator final-sheet';container.replaceChildren(root);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
  root.append(button('← Retour',onBack));const body=node('div','Chargement de la fiche…');root.append(body);
  try {
   const columns={
     character_attributes:'strength,dexterity,constitution,intelligence,power,charisma',
     character_skills:'attribute_key,skill_key,skill_name,value,usage_count',
     character_equipment:'slot,inventory_id'
   };
   const queries=[client.from('characters').select('*').eq('id',id).single(),...['character_attributes','character_skills','character_inventory','character_equipment'].map(t=>t==='character_inventory'?client.rpc('equipment_bag',{hero:id}):client.from(t).select(columns[t]).eq('character_id',id)),client.from('character_talents').select('active,talent_catalog(name,description,skill_key,frequency,pending)').eq('character_id',id).eq('active',true)];
   const [results]=await Promise.all([Promise.all(queries),loadAssets('creator')]);for(const r of results)if(r.error)throw r.error;if(!root.isConnected)return;
   const [c,attrs,skills,items,gear,talents]=results.map(r=>r.data);const a=attrs[0]||{};const review=options.review&&c.status==='draft';
   const active=c.status==='active', powers=active&&sheetPowers(c);
   // Une fiche hors portail ou sans résumé conserve les contrôles RPC d’origine.
   const [form,monk,guild]=await Promise.all([
     active?Personal.rpc(id).catch(()=>null):null,
     active&&powers?.dawn!==false?Dawn.read(c.campaign_id,null,'read',{holder:c.id}).catch(()=>null):null,
     active&&powers?.rogue!==false?Rogue.read(c.campaign_id,null,'read',{holder:c.id}).catch(()=>null):null
   ]);
   if(!root.isConnected)return;
   if(form?.active){
     Object.assign(a,form.values);
     this.transformed(skills,a,form);
     items.length=gear.length=talents.length=0;
     c.hp_current=form.hp;c.hp_max=form.cap;
   }
   let {attributes,rd,dodge,effects,magic,sources}=window.CharacterSheet.stats(items,gear,skills);
   const dawn=monk?.hero===c.id?monk:null;
   const rogue=guild?.hero===c.id?guild:null;
   dodge=this.dodgeBonus(dodge,dawn?.dodge,rogue?.dodge);
   if(form?.active)rd=form.armor;
   const header=node('header',null,'fs-header');header.append(node('small','✦ DONJONS & COUILLONS ✦'),node('h1',`${c.first_name} ${c.last_name}`),node('p',c.origin?`Originaire de ${c.origin}`:''));
   if(review){
     const nav=node('div',null,'creation-return');
     for(const [label,method] of [['Identité','renderIdentity'],['Personnalité','renderPersonality'],['Caractéristiques','renderAttributes'],['Talents','renderTalents'],['Équipement','renderMerchant']]){
       nav.append(button('↶ '+label,()=>{CharacterCreator[method](client,c,container,onBack);window.scrollTo(0,0);}));
     }
     header.append(nav);
   }
   const portrait=node('div');portrait.dataset.vitals=c.id;
   header.classList.toggle('zero-life',c.hp_current===0);header.append(portrait,node('p',[c.age!=null?`${c.age} ans`:'',c.height_cm!=null?`${c.height_cm} cm`:'',c.weight_kg!=null?`${c.weight_kg} kg`:''].filter(Boolean).join(' · ')),node('small',review?'Récapitulatif avant validation':c.status==='active'?'Registre des aventuriers':'Personnage en cours de création'));
   body.replaceChildren(header);
   if(form&&!form.model)Personal.panel(header,id,form);
   if(!form?.active && c.status==='active' && window.Grimoire) {
     const book=Grimoire.book(root,null,null,c.id);
     header.append(book.button);
   }
   if(c.status==='active' && window.Inventory)header.append(button('Inventaire',()=>Inventory.open(root,c,()=>this.open(client,id,container,onBack,options))));
   if(c.status==='active' && window.HeroReviews){
     const requests=HeroReviews.mount(root,c.campaign_id,dcIsMj(),()=>this.open(client,id,container,onBack,options));
     header.append(requests.control(id));
   }
   const owner=campaignUser?.id??(await client.auth.getUser()).data.user?.id;if(!root.isConnected)return;
   if(form?.active)Personal.portrait(portrait,form.portrait);
   else window.CharacterPortrait.mount(client,c,portrait,owner===c.user_id);
   const section=title=>{const s=node('section',null,'final-section fs-section');s.append(node('h2',`✦ ${title} ✦`));body.append(s);return s;};
   const line=(s,label,value)=>{const r=node('div',null,'final-line');r.append(node('strong',label),node('span',value===null||value===undefined||value===''?'—':String(value)));s.append(r);};
   const grid=(s,cls='')=>{const g=node('div',null,'fs-grid '+cls);s.append(g);return g;};
   const meter=(value,max,color)=>{const m=node('div',null,'fs-meter');const f=node('div');f.style.width=`${Math.max(0,Math.min(100,Number(value)/Number(max)*100||0))}%`;f.style.background=color;m.append(f);return m;};
   const card=(g,icon,title,value,desc)=>{const d=node('article',null,'fs-card');d.append(node('span',icon,'fs-icon'),node('strong',title),node('div',value,'fs-value'));if(desc)d.append(node('p',desc));g.append(d);return d;};
   const stats=grid(body,'fs-three');for(const [icon,label,current,max,color] of this.vitals(c).map(([label,v,m])=>label==='PV'?['♥','Points de vie',v,m,'#df7568']:['💧','Points de magie',v,m,'#7baee3'])){if(review){card(stats,icon,label,'D5 à la confirmation');continue;}const d=card(stats,icon,label,`${current} / ${max}`);d.querySelector('.fs-value').style.color=color;d.append(meter(current,max,color));}const purse=card(stats,'🪙','Or personnel',`${c.gold} PO`);
   if(!review && window.Economy?.treasure){
     const meters=node('div',null,'hero-vitals');
     TableView.updateMeters(meters,c,sources);
     for(const [i,bar] of [...meters.children].entries()){
       const d=stats.children[i];
       d.querySelector('.fs-value').hidden=true;
       d.querySelector('.fs-meter').replaceWith(bar);

     }
     stats.children[1].append(Movement.badge(talents,form?.steps,dawn?.steps,rogue?.steps,magic.steps));
     body.append(TableView.defenses(rd,dodge));
     this.decorate(body,sources,rd,dodge);
     const treasure=Economy.treasure();
     purse.append(treasure);
     treasure.update(c.campaign_id);
   }
   let priorBag;
   if(c.status==='active')Vitals.mount(body,c.campaign_id,dcIsMj(),null,c.id,stats,null,null,rows=>{const current=rows.find(h=>h.id===id);if(current)header.classList.toggle('zero-life',current.hp===0);
   const changed=priorBag!==undefined&&priorBag!==current?.bagRevision;
   priorBag=current?.bagRevision;
   if(body.isConnected&&(changed||!!current?.form?.active!==!!form?.active))this.open(client,id,container,onBack,options);});
   let s=section('Les attributs de l’aventurier');
   let g=grid(s,'fs-attributes');
   const singing=skills.find(row=>row.skill_key==='leadership')?.value||0;
   for(const [k,[icon,label]] of Object.entries(attributes)){
     const details=node('details',null,'fs-attribute');
     const summary=node('summary',null,'fs-card');
     const effective=this.capped(a[k],magic[k]);
     summary.append(node('span',icon,'fs-icon'),node('strong',label),
       node('span',`${effective??'—'} %`,'fs-value'),meter(effective,100,'#c6a56a'));
     this.mark(summary.querySelector('.fs-value'),sources,k,a[k],effective);
     details.append(summary);
     for(const sk of skills.filter(x=>x.attribute_key===k)){
       const passive=form?.active?0:this.passive(sk.skill_key,Math.floor((singing-45)/5));
       const total=this.effective(sk,magic,dodge,rogue?.stealth,passive);
       const bonus=(passive?' (+5 Ménestrels)':'')+(sk.skill_key==='stealth'&&rogue?.stealth?' (+'+rogue.stealth+' bonus)':'');
       if(dcIsMj()&&c.status==='active'&&!form?.active){
         details.append(Register.skill(id,{...sk,effective:total},()=>{
           const opened=[...body.querySelectorAll('.fs-attribute')].map(x=>x.open);
           this.open(client,id,container,onBack,options).then(()=>container.querySelectorAll('.fs-attribute').forEach((x,i)=>x.open=opened[i]));
         },bonus));
       }else line(details,sk.skill_name,`${total} %${bonus}`);
       this.mark(details.lastChild.querySelector('b')||details.lastChild.lastChild,sources,sk.skill_key,sk.value,total,{'Ménestrels (permanent)':passive});
     }
     g.append(details);
   }
   const itemIcon=x=>({weapon:'🗡️',armor:'🛡️',shield:'🛡️',potion:'🧪',accessory:'💍',misc:'🎒'}[x?.category]||'◇');
   s=section('L’arsenal');
   if(form?.active)Personal.equipment(s.appendChild(node('div')),form.hands,form.portrait);
   else Inventory.equipment(s.appendChild(node('div')),{items,gear});
   s=section('Les dons du destin');g=grid(s);if(!talents.length)s.append(node('p','Aucun talent actif.'));const talentIcons={armed_combat:'⚔️',archery:'🏹',endurance:'🛡️',crafting:'⚒️',elemental_magic:'🔥',mental_magic:'♥',summoning_magic:'♠',necromancy:'♣',healing_magic:'✨',magical_arts:'🔮',leadership:'👑'};for(const t of talents){const x=t.talent_catalog;if(!x)throw new Error('Catalogue de talents inaccessible.');card(g,talentIcons[x.skill_key]||'✦',x.name,'',Movement.description(x)+(x.frequency==='daily'?' — 1 fois par jour':x.frequency==='weekly'?' — 1 fois par semaine':'')+(x.pending?' — effet à préciser avec le MJ':''));}
   if(!form?.active){s=section('Inventaire personnel');g=grid(s);if(!items.length)s.append(node('p','Inventaire vide.'));for(const x of items){
     const entry=card(g,itemIcon(x),`${x.name} × ${x.quantity}`,'',effects(x));
     if(Trade.bonuses(x))entry.append(node('small',Trade.bonuses(x),'gear-delta'));
     const art=ItemArt(x);
     if(art)entry.querySelector('.fs-icon').replaceChildren(art);
   }
   }
   s=section('Le livre de votre vie');const parchment=node('div',null,'fs-parchment');s.append(parchment);line(parchment,'Sexe',c.gender);for(const [k,l] of Object.entries({physical_description:'Apparence',backstory:'Histoire personnelle',personality:'Personnalité',deity:'Divinité',personal_objective:'Objectif personnel',additional_notes:'Notes et secrets'})){parchment.append(node('h3',l),node('p',c[k]||'Non renseigné'));}
   s=section('Votre plus grande crainte');s.classList.add('fs-fear');s.append(node('div','👁️','fs-icon'),node('h3',c.phobia||'—'),node('p',CharacterCreator.phobias[c.phobia]||''));
   s=section('Le secret de votre âme');s.classList.add('fs-soul');const moral=(c.alignment||'').toLowerCase();s.style.setProperty('--moral',moral.includes('mauvais')?'#ef7770':moral.includes('bon')?'#65e59a':'#efca55');const rune=node('div',null,'fs-rune');rune.innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55"/><circle cx="60" cy="60" r="46" stroke-dasharray="2 4"/><path d="M60 7 L106 86 L14 86 Z M60 113 L14 34 L106 34 Z"/><circle cx="60" cy="60" r="12" fill="currentColor"/></svg>';s.append(rune,node('h3',review?'Révélation après confirmation':c.alignment||'—'),node('p','Visible uniquement par le joueur propriétaire et son MJ.'));
   if(review){s=section('Achever la création');s.append(node('p','Cette validation est définitive. Les deux D5 et votre alignement seront enregistrés. La répartition et le paquetage seront définitifs. Votre fiche restera disponible.'));const status=node('p','');status.setAttribute('role','status');const b=button('Valider définitivement mon personnage',async()=>{if(!await window.confirmAction('Valider définitivement ce personnage ?'))return;b.disabled=true;try{const {error}=await client.rpc('finalize_character',{p_character_id:id});if(error)throw error;HeroColors.rosterChanged();if(root.isConnected)await CharacterCreator.destiny(client,c,container,onBack);}catch(e){if(root.isConnected){status.textContent=e.message;b.disabled=false;}}});s.append(b,status);}
  }catch(e){if(root.isConnected){body.replaceChildren(node('p',e.message,'character-error'),button('Réessayer',()=>this.open(client,id,container,onBack,options)));}}
 }
};
