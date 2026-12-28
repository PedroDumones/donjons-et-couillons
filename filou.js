window.Rogue=(()=>{
 const title='L’Art des mains sales';
 const talents=[
  ['Coup de poignard','+1D6 sur une frappe sournoise.'],
  ['Main baladeuse','Vol à la tire · le MJ choisit le petit objet accessible sur un PNJ. Un succès le place dans le sac.','lift'],
  ['Pas silencieux','+5 en Discrétion.'],
  ['Œil du filou','Le MJ estime la valeur ou signale les possessions intéressantes.','eye'],
  ['Lame sournoise','+2D6 sur une frappe sournoise.'],
  ['Bourse légère','+1D4 PO sur un vol réussi, dans la limite du solde disponible.'],
  ['Poudre aux yeux','Vol à la tire · aveuglement pendant un tour sur succès. Cible et effet arbitrés par le MJ.','powder'],
  ['Fuite du lâche','+1 case par tour, sans cumul avec Marathonien.'],
  ['Coup de traître','+3D6 sur une frappe sournoise.'],
  ['Ombre fugitive','+5 en Esquive.'],
  ['Disparition','Discrétion · si le terrain le permet, se cacher sur un succès. Le MJ décide des suites.','vanish'],
  ['Tour de passe-passe','Vol à la tire · substituer deux petits objets. Le MJ règle les conséquences.','swap'],
  ['Frappe assassine','+4D8 sur une frappe sournoise.'],
  ['Pas de l’ombre','+2 cases par tour, sans cumul avec Marathonien.'],
  ['Frappe chirurgicale','Ignore jusqu’à 2 RD lors d’une attaque sournoise.'],
  ['Roi des pickpockets','+1D10 PO sur un vol réussi, dans la limite du solde disponible.'],
  ['Lame des ombres','+5D8 sur une frappe sournoise.'],
  ['Mains invisibles','+15 en Discrétion.'],
  ['Maître assassin','+6D8 sur une frappe sournoise.'],
  ['Insaisissable','+10 en Esquive.']
 ];
 const labels={sneak:'Attaque sournoise',...Object.fromEntries(talents.filter(t=>t[2]).map(t=>[t[2],t[0]]))};
 const phases={pending:'En attente du MJ',ready:'Accord du MJ',done:'Terminé',denied:'Refus du MJ',cancelled:'Retiré',expired:'Expiré'};
 const el=(tag,text,cl)=>dcNode(tag,cl,text);
 const btn=(name,fn)=>{const b=el('button',name);b.type='button';b.onclick=fn;return b};
 function image(id,cl){
   const img=el('img',null,cl);img.loading='lazy';img.alt='';img.src='assets/filou/'+id+'.webp';return img;
 }
 async function read(cid,g=null,cmd='read',d={}){
   const {data,error}=await db.rpc('rogue_book',{cid,g,cmd,d});
   if(error)throw error;
   return data;
 }
 function tile(grid,cid){
   const b=btn('',()=>open(cid));b.className='dashboard-tile';
   b.append(image('guild','tile-icon wild-icon rogue-icon'),el('strong',title));grid.append(b);
 }
 function review(card,cid,q,master,after){
   card.append(el('strong',labels[q.technique]),el('p',q.detail));
   if(!master)return;
   const reply=el('input'),status=el('small');
   reply.dataset.petition='rogue-'+q.id;
   reply.placeholder=q.technique==='lift'?'Objet narratif à remettre si succès':q.technique==='eye'?'Estimation du MJ':'Précisions du MJ';
   reply.maxLength=q.technique==='lift'?120:500;
   let busy=false;
   async function decide(cmd){
     if(busy)return;
     busy=true;
     try{await read(cid,q.game,cmd,{id:q.id,detail:reply.value});await after()}
     catch(e){status.textContent=e.message}finally{busy=false}
   }
   card.append(reply,btn('Autoriser',()=>decide('grant')),btn('Refuser',()=>decide('deny')),status);
 }
 function open(cid,ctx){
   const g=ctx?.game,frame=ctx?.frame,slot=ctx?.slot;
   const panel=frame?.body||slot||el('dialog'),nav=el(slot?'header':'nav'),status=el('div',null,'wild-status'),body=el('section');
   panel.classList.add('wild-book','rogue');
   panel.replaceChildren(nav,status,body);
   if(!frame&&!slot){document.body.append(panel);panel.showModal();panel.onclose=()=>panel.remove()}
   let s,reading=false,again=false,busy=false,epoch=0,tab=g?0:2;
   const draft={};
   async function refresh(){
     if(busy||!panel.isConnected||slot?.hidden||frame?.win.hidden)return;
     if(reading){again=true;return}
     reading=true;
     const n=++epoch;
     try{
       const next=await read(cid,g,'read',{holder:s?.hero});
       if(n!==epoch||busy)return;
       if(!next){body.replaceChildren();return}
       if(JSON.stringify(next)!==JSON.stringify(s)){s=next;render()}
     }catch(e){if(n===epoch)status.textContent=e.message}
     finally{
       reading=false;
       if(again){again=false;refresh()}
     }
   }
   async function act(cmd,d){
     if(busy)return;
     busy=true;epoch++;
     try{
       if(cmd==='strike'){
         const {data,error}=await db.rpc('attack_action',{p_session:g,p_request:crypto.randomUUID(),p_action:cmd,
          p_data:{fight:d.fight,weapon:d.weapon,enemy:d.enemy,permit:d.id,...(d.mode?{mode:d.mode}:{})}});
         if(error)throw error;
         ctx.after(data.rolls||[],cmd);
       }else{
         const r=await read(cid,g,cmd,{...d,holder:s.hero});
         if(cmd==='play'){
           const fx=el('span',null,d.technique==='vanish'?'veil':'coin');
           panel.append(fx);setTimeout(()=>fx.remove(),1050);
           status.textContent=r.skill+' · Jet enregistré dans le journal privé';
           Dice2D.later(()=>{if(status.isConnected)status.textContent=r.skill+' · '+r.die+' / '+r.threshold+' · '+(r.success?'Réussite':'Échec')});
         }else status.textContent=cmd==='ask'?'Demande transmise au MJ':'Décision enregistrée';
         if(cmd==='ask')delete draft[d.technique];
         ctx?.after([],cmd);
       }
     }catch(e){status.textContent=e.message}
     finally{busy=false;await refresh()}
   }
   function request(card,k){
     if(s.master||s.raging)return;
     const q=s.requests.find(x=>x.technique===k&&['pending','ready'].includes(x.phase));
     if(q){
       card.append(el('p',phases[q.phase]+' · '+q.detail),el('small',q.answer));
       if(q.phase==='ready')card.append(btn(k==='sneak'?'Attaquer':'Lancer le dé',()=>act(k==='sneak'?'strike':'play',q)));
       card.append(btn('Retirer',()=>act('cancel',{id:q.id})));
       return;
     }
     if(['powder','vanish','sneak'].includes(k)&&!s.fight){card.append(el('small','Combat requis'));return}
     if(['powder','vanish'].includes(k)&&s[k]===s.fight){card.append(el('small','Tentative utilisée'));return}
     const data=draft[k]??={id:crypto.randomUUID()};
     function select(key,list,caption){
       const box=el('select');box.setAttribute('aria-label',caption);
       list.forEach(x=>box.add(new Option(x.name,x.id)));
       if(list.some(x=>x.id===data[key]))box.value=data[key];
       data[key]=box.value;box.onchange=()=>{data[key]=box.value;if(key==='weapon')render()};
       card.append(box);
     }
     if(['sneak','powder'].includes(k)){
       if(!s.enemies.length){card.append(el('small','Aucune cible visible'));return}
       card.dataset.offense=k;
       select('enemy',s.enemies,'Cible');
     }
     if(k==='sneak'){
       if(!s.weapons.length){card.append(el('small','Équiper une arme ou demander une attaque au MJ.'));return}
       select('weapon',s.weapons.map(x=>({id:x.id,name:x.label+' · '+x.formula})),'Arme');
       select('mode',[{id:'',name:'Frappe ordinaire'},...s.weapons.find(x=>x.id===data.weapon).modes],'Attaque');
     }
     const field=el('input');field.placeholder=k==='lift'?'PNJ et objet convoité':'Décrire la situation';field.maxLength=500;
     field.value=data.detail||'';field.oninput=()=>data.detail=field.value;
     card.append(field,btn('Demander au MJ',()=>act('ask',{...data,mode:data.mode||null,technique:k,fight:s.fight})));
   }
   function render(){
     nav.replaceChildren();body.replaceChildren();
     Nature.holders(nav,s,async holder=>{
       if(busy)return;
       busy=true;++epoch;
       try{s=await read(cid,g,'read',{holder});render()}finally{busy=false}
     });
     if(g)['Attaques sournoises','Larcins et ruses','Talents'].forEach((t,i)=>{
       const b=btn(t,()=>{tab=i;render();refresh()});b.classList.toggle('chosen',i===tab);nav.append(b);
     });
     nav.append(btn('↻',refresh));
     if(!g)nav.append(btn('Fermer',()=>panel.close()));
     const banner=el('div',null,'wild-banner'),grid=el('div',null,'wild-grid');
     body.append(banner,grid);
     banner.append(el('h2',title),el('strong','Vol à la tire · '+s.level+' %'),
       el('p','Sournoise '+(s.sneak?'+'+s.sneak:'—')+' · Pénétration '+s.pierce+' RD · Butin '+(s.loot?'+'+s.loot:'—')));
     if(s.raging)banner.append(el('strong','Transformation · arbre suspendu'));
     else if(s.heavy)banner.append(el('strong','Armure lourde · agilité suspendue'));
     if(tab===2){
       banner.append(el('p','Discrétion +'+s.stealth+' · Esquive +'+s.dodge+' · Déplacement +'+s.steps+' case(s) avant comparaison avec Marathonien'),
         el('small','Vol '+(s.spent?0:1)+'/1 par repos collectif'+(s.fight?' · Poudre '+Number(s.powder!==s.fight)+'/1 · Disparition '+Number(s.vanish!==s.fight)+'/1 par combat':'')));
       if(s.master)for(const a of s.armor)banner.append(btn(a.name+' · '+(a.heavy?'Lourde':'Non lourde')+' ⇄',()=>act('armor',{item:a.id,heavy:!a.heavy})));
     }
     if(tab===0){
       const card=el('article');
       card.append(image(0,'wild-face'),el('h3','Attaque sournoise'),el('p','Dans le dos, à couvert ou sur une cible distraite ou vulnérable. Accord valable pour la première frappe uniquement.'));
       if(s.sneak)request(card,'sneak');else card.append(el('small',s.raging?'Suspendue':'Requiert 50 %'));
       grid.append(card);
     }
     if(tab===1&&!s.master&&!s.raging)grid.append(btn('Vol d’or · '+(s.spent?'utilisé':'disponible'),()=>ctx.pocket(refresh)));
     if(tab)talents.forEach(([name,desc,key],i)=>{
       if(tab===1&&!key)return;
       const min=50+5*Math.floor(i/2),locked=s.level<min;
       const replaced=s.level>=({0:60,2:90,4:70,5:85,7:80,8:80,9:95,12:90,16:95}[i]||Infinity);
       const why=locked?'Verrouillé':s.raging?'Suspendu':replaced?'Remplacé':s.heavy&&[2,7,9,13,17,19].includes(i)?'Armure lourde':'';
       const card=el('article',null,locked?'locked':why?'paused':'earned');
       card.append(image(i,'wild-face'),el('small',min+' % · '+(why||'Acquis')),el('h3',name),el('p',desc));
       grid.append(card);
       if(!why&&tab===1)request(card,key);
     });
     if(tab!==2)for(const q of s.requests.filter(q=>(q.technique==='sneak')===(tab===0))){
       const r=q.result;
       grid.append(el('p',[labels[q.technique],q.detail,phases[q.phase],q.answer,r&&r.die+' / '+r.threshold+' '+(r.success?'Réussite':'Échec')].filter(Boolean).join(' · '),'wild-group'));
     }
   }
   refresh.target=(key,id,next)=>{
     if(busy||!next.enemies.some(e=>e.id===id))throw Error('Cible indisponible');
     ++epoch;s=next;tab=key==='sneak'?0:1;
     draft[key]={...draft[key],id:crypto.randomUUID(),enemy:id};
     render();
     panel.querySelector('[data-offense="'+key+'"]')?.scrollIntoView({block:'nearest'});
   };
   if(!ctx?.preset)refresh();
   return refresh;
 }
 function mount(room,cid,game,after,pocket,mj){
   const slot=mj?null:el('div',null,'wild-slot wild-inline');
   if(slot)slot.hidden=true;
   const frame=slot?null:Combat.floating(room,document.createElement('div'),false,false,false,false,true);
   if(frame)frame.title.textContent=title;
   let refresh;
   const button=btn('⚔ '+title,()=>{
     if(slot){
       slot.hidden=!slot.hidden;
       button.setAttribute('aria-expanded',String(!slot.hidden));
       if(slot.hidden)return;
     }else frame.show(true);
     if(!refresh)refresh=open(cid,{game,frame,slot,after,pocket});else refresh();
   });
   button.className='hero-tool rogue-toggle';
   if(slot){
     button.classList.add('wild-toggle');
     button.setAttribute('aria-expanded','false');
   }
   async function offensive(id){
     const s=await read(cid,game);
     if(!s?.fight||s.raging||!s.enemies.some(e=>e.id===id))return [];
     const actions=[];
     for(const key of ['sneak','powder']){
       if(key==='sneak'?!s.sneak:s.level<65)continue;
       const req=s.requests.find(q=>q.technique===key&&['pending','ready'].includes(q.phase));
       const reason=req?'Demande en cours':key==='sneak'&&!s.weapons.length?'Arme requise':
         key==='powder'&&s.powder===s.fight?'Déjà utilisée':'';
       actions.push([key==='sneak'?'Attaque sournoise · +'+s.sneak:'Poudre aux yeux',()=>{
         if(slot.hidden){
           slot.hidden=false;
           button.setAttribute('aria-expanded','true');
           refresh??=open(cid,{game,frame,slot,after,pocket,preset:true});
         }
         refresh.target(key,id,s);
       },reason]);
     }
     return actions;
   }
   return {button,slot,offensive,sync:()=>refresh?.(),stop:()=>frame?.stop()};
 }
 return {tile,read,review,mount};
})();
