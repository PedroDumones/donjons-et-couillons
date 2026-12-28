window.Bard=(()=>{
 const songs=[
 [
  "Note cinglante",
  "1D4 dégâts à une cible",
  1
 ],
 [
  "Accord dissonant",
  "1D6 dégâts à une cible",
  1
 ],
 [
  "Cri perçant",
  "1D8 dégâts à une cible",
  1
 ],
 [
  "Onde vibratoire",
  "1D6 dégâts dans un cône",
  1
 ],
 [
  "Crescendo destructeur",
  "1D10 dégâts à une cible",
  1
 ],
 [
  "Fracas harmonique",
  "1D8 dégâts dans une zone circulaire",
  2
 ],
 [
  "Résonance funeste",
  "1D12 dégâts à une cible",
  1
 ],
 [
  "Rugissement des titans",
  "2D8 dégâts dans un cône",
  2
 ],
 [
  "Requiem mortel",
  "1D20 dégâts à une cible",
  1
 ],
 [
  "Symphonie du cataclysme",
  "3D10 dégâts dans une zone circulaire, une fois par repos collectif",
  3
 ],
 [
  "Chant réconfortant",
  "Restaure 1D4 PV à un allié",
  1
 ],
 [
  "Mélodie protectrice",
  "+1 RD à un allié pendant 3 tours",
  1
 ],
 [
  "Ballade curative",
  "Restaure 1D6 PV à un allié",
  1
 ],
 [
  "Hymne de protection",
  "+3 RD à un allié pendant 3 tours",
  1
 ],
 [
  "Chant réparateur",
  "Restaure 1D10 PV à un allié",
  1
 ],
 [
  "Ballade arcanique",
  "Restaure 1D4 PM à un autre allié, une fois par repos collectif",
  1
 ],
 [
  "Chant de guérison collective",
  "Restaure 1D6 PV à chaque allié",
  2
 ],
 [
  "Mélodie du rempart",
  "+4 RD à tous les alliés pendant 3 tours",
  2
 ],
 [
  "Chant de renaissance",
  "Restaure 1D12 PV à un allié",
  1
 ],
 [
  "Symphonie des immortels",
  "Restaure 2D8 PV et 1D6 PM aux autres alliés, une fois par repos collectif",
  3
 ],
 [
  "Chant de concentration",
  "+5 à une compétence choisie chez un allié pendant 3 tours",
  1
 ],
 [
  "Chant de guerre",
  "+2 dégâts physiques par frappe pour un allié pendant 3 tours",
  1
 ],
 [
  "Berceuse apaisante",
  "Endort une cible vulnérable pendant 1 tour, sur validation du MJ",
  1
 ],
 [
  "Chant du courage",
  "+10 Esquive à un allié pendant 3 tours",
  1
 ],
 [
  "Mélodie discordante",
  "−10 aux compétences offensives d'un ennemi pendant 3 tours",
  1
 ],
 [
  "Chant de la fureur",
  "+4 dégâts physiques par frappe pour un allié pendant 3 tours",
  1
 ],
 [
  "Rythme effréné",
  "+3 cases de déplacement à un allié pendant 3 tours",
  1
 ],
 [
  "Hymne des héros",
  "+10 à une compétence choisie pour tous les alliés pendant 3 tours",
  2
 ],
 [
  "Hymne de destruction",
  "+5 dégâts physiques par frappe pour tous les alliés pendant 3 tours",
  3
 ],
 [
  "Chant de l'apothéose",
  "+15 aux compétences offensives, +5 RD et +8 dégâts physiques par frappe pour tous les alliés pendant 3 tours, une fois par repos collectif",
  5
 ],
 [
  "Étincelle d'inspiration",
  "1 PI maximum",
  0
 ],
 [
  "Mélodie encourageante",
  "Don libre de PI personnels. Chant pour 1 PM · +1 PI à un autre aventurier sur réussite, une tentative par repos collectif",
  0
 ],
 [
  "Artiste ambulant",
  "Permet de gagner des PO grâce à une représentation",
  0
 ],
 [
  "Présence scénique",
  "+5 Charmer",
  0
 ],
 [
  "Inspiration supérieure",
  "2 PI maximum",
  0
 ],
 [
  "Langue d'argent",
  "+5 Bluff et Diplomatie",
  0
 ],
 [
  "Virtuose",
  "3 PI maximum",
  0
 ],
 [
  "Refrain de la destinée",
  "Chant pour 2 PM · +1 PI à chaque autre aventurier présent sur réussite, une tentative par repos collectif",
  0
 ],
 [
  "Inspiration légendaire",
  "4 PI maximum",
  0
 ],
 [
  "Maître des ménestrels",
  "5 PI maximum",
  0
 ]
];
 const names=['La Voix du tonnerre','Les Mélodies de vie','Les Hymnes de guerre','Les Cordes du destin'];
 const title='L’Art des Ménestrels';
 const node=(tag,text='',cls='')=>dcNode(tag,cls,text);
 function btn(label,fn){
   const b=node('button',label);
   b.type='button'; b.onclick=fn; return b;
 }
 function image(id){
   const art=node('img');art.alt='';art.loading='lazy';art.src='assets/bard/'+id+'.webp';return art;
 }
 async function rpc(h,g,cmd='read',d={}){
   const {data,error}=await db.rpc('bard_action',{h,g,cmd,d}).abortSignal(AbortSignal.timeout(15000));
   if(error)throw error;
   return data;
 }
 function sparks(s,master,act){
   const bar=node('div','','bard-pi');
   const count=Math.max(s.max,s.pi-(s.gifts||0))+(s.gifts||0);
   if(!count&&!master)return bar;
   for(let i=0;i<count;i++){
     const gift=i>=s.max;
     const star=node('span','✦',gift||i<s.pi-(s.gifts||0)?'lit':'');
     star.title=gift?'PI reçu':i>=s.max-(s.gearPi||0)?'Équipement · disponible au repos collectif':'Réserve personnelle';
     bar.append(star);
   }
   bar.append(node('strong',(s.pi-(s.gifts||0))+(s.max?' / '+s.max:'')+' PI'));
   if(s.gearPi)bar.append(node('small','+'+s.gearPi+' max équipement','gear-delta'));
   if(s.gifts)bar.append(node('small','+'+s.gifts+' PI reçus'));
   if(s.pi){
     const use=btn('−',()=>act('use',{n:1}));
     use.title='Dépenser 1 PI pour relancer manuellement un jet complet';
     use.setAttribute('aria-label',use.title);bar.append(use);
   }
   if(master)bar.append(btn('+',()=>act('plus')));
   return bar;
 }
 function meter(dest,h,master,session,refresh){
   if(!dest||!h.bard)return;
   const old=dest.querySelector('.bard-pi');
   if(old?.dataset.version===h.bard.version&&old.dataset.max===String(h.bard.max))return;
   const bar=sparks(h.bard,master,async(cmd,args)=>{
     bar.inert=true;
     try{
       await rpc(h.id,session?.id||null,cmd,{...args,version:h.bard.version});
       session?.clock.emit('vitals');
     }catch(e){window.alert(e.message);}
     finally{bar.inert=false;refresh();}
   });
   bar.dataset.version=h.bard.version;bar.dataset.max=h.bard.max;
   if(old)old.replaceWith(bar);
   else dest.querySelector('.movement-badge')?.before(bar);
 }
 function menu(label,items){
   const select=node('select');select.setAttribute('aria-label',label);
   for(const [key,name] of items)select.add(new Option(name,key));
   return select;
 }
 function branches(body,tab,s,prepare,choose){
     const ranks=s?[...s.ranks,s.rank]:[];
     const trees=node('div','',tab===5?'bard-trees':'');
     const auto=node('details','','bard-tree tree-3 bard-auto');
     if(tab===5)body.append(auto);
     body.append(trees);
     names.forEach((name,i)=>{
       if(tab!==5&&tab!==i)return;
       const tree=node('section','','bard-tree tree-'+i);
       const head=node(i===3?'summary':'h3');
       const label=node('span',name);
       const progress=node('span','','bard-track');
       if(s)for(let k=0;k<10;k++)progress.append(node('i','',k<ranks[i]?'earned':''));
       label.append(progress);
       head.append(image(40+i),label);
       if(i===3)head.append(node('small','Automatique'));
       if(s)head.append(node('b',ranks[i]+'/10'));
       if(i===3)auto.append(head,tree);
       else {tree.append(head);trees.append(tree);}
       songs.slice(i*10,i*10+10).forEach(([name,description,cost],j)=>{
         const id=i*10+j+1,locked=s&&j>=ranks[i];
         if(locked&&tab!==5)return;
         const line=node('article','',locked?'sealed':'');
         const words=node('div');
         const text=node('strong',(i===3?(50+5*j)+' % · ':'')+name+(cost?' · '+cost+' PM':''));
         const available=choose&&i<3&&j===ranks[i];
         if(available){
           line.className='bard-pick';
           const pick=btn('Choisir',()=>choose(i,name,pick));
           pick.setAttribute('aria-label','Choisir '+name);
           pick.setAttribute('aria-pressed','false');
           words.append(text,node('small',description),pick);
         }else if(tab===5&&i!==3){
           const toggle=btn(text.textContent,()=>{
             toggle.setAttribute('aria-expanded',toggle.getAttribute('aria-expanded')!=='true');
           });
           toggle.className='bard-info';
           toggle.lang='fr';
           toggle.setAttribute('aria-expanded','false');
           words.append(text,toggle,node('small',description));
         }else words.append(text,node('small',description));
         if(!available&&s&&j===ranks[i])words.prepend(node('small','Prochain rang'));
         line.append(image(id-1),words);
         tree.append(line);
         if(tab!==5&&!locked&&!s.master){
           const reason=s.spent.includes(id)?'Utilisé':s.request?'En attente du MJ':s.mp<cost?'PM insuffisants':'';
           const action=btn(reason||'Préparer',()=>prepare(id,line));
           action.disabled=!!reason;
           words.append(action);
         }
       });
       if(tab!==5&&!ranks[i])tree.append(node('p','Aucun chant acquis dans cette branche.'));
     });
 }
 function open(root,rows,session,room,pawns,changed,initial,preset){
   const g=session?.id||null;
   const who=menu('Aventurier',rows.map(x=>[x.id,x.name]));
   if(initial)who.value=initial;
   const status=node('p'),body=node('div'),page=node('section','','bard-page');
   status.setAttribute('role','status');
   if(rows.length>1)page.append(who);
   page.append(status,body);root.replaceChildren(page);
   let tab=g?0:5,aim,state,busy=false,pending=false;
   let revision=0,refreshing=false;
   const stop=()=>{aim?.stop();aim=null;};
   // Une lecture de fond ne doit ni neutraliser les boutons ni remplacer une visée.
   async function refresh(){
     if(!page.isConnected)return;
     if(busy||refreshing){pending=true;return}
     if(!state)return load();
     const stamp=revision,h=who.value;
     refreshing=true;
     try{
       const next=await rpc(h,g);
       if(stamp!==revision||!page.isConnected||who.value!==h||body.querySelector('.bard-aim'))return;
       if(JSON.stringify(state)!==JSON.stringify(next)){state=next;draw()}
     }catch(e){
       if(stamp===revision&&page.isConnected)status.textContent=e.message||'Actualisation interrompue';
     }finally{
       refreshing=false;
       if(!busy&&pending&&!body.querySelector('.bard-aim')){pending=false;refresh()}
     }
   }
   async function load(cmd='read',args={}){
     if(!page.isConnected)return;
     if(busy){if(cmd==='read')pending=true;return;}
     revision++;
     busy=page.inert=true;
     const feedback=body.querySelector('.bard-feedback')||status;
     if(cmd==='cast')feedback.textContent='Envoi du chant…';
     else if(cmd==='read')feedback.textContent='Chargement…';
     const h=who.value;
     let msg='';
     let sent=false;
     try{
       if(cmd!=='read'){
         const res=await rpc(h,g,cmd,{...args,version:state.version});
         sent=true;
         msg=res.result||(res.roll?'Chanter · '+res.roll.die+' / '+res.roll.threshold+(res.roll.success?' · Réussite':' · Échec'):'Enregistré');
         changed?.();
       }
       pending=false;
       state=await rpc(h,g);
       if(!page.isConnected)return;
       draw();
       if(cmd==='choose')page.querySelector('.bard-trees')?.classList.add('dawn-rise');
       status.textContent=msg;
       if(cmd==='cast')status.scrollIntoView({block:'nearest'});
     }catch(e){
       const text=sent?'Action enregistrée. Actualisez pour voir le résultat.':e.message||'Réponse incertaine. Actualisez avant de réessayer.';
       feedback.replaceChildren(node('span',text),btn('Actualiser',()=>load()));
       feedback.scrollIntoView({block:'nearest'});
       if(sent||!e.code||e.message?.includes('périmée')){
         const submit=body.querySelector('.bard-submit');
         if(submit)submit.disabled=true;
       }
     }
     finally{
       busy=page.inert=false;
       if(pending&&!page.querySelector('.bard-aim')){pending=false;refresh()}
     }
   }
   who.onchange=()=>load();
   function draw(){
     stop();
     const s=state;
     const nav=node('nav');
     body.replaceChildren(node('strong',s.mp+' PM'+(tab===5?'':' · Cordes du destin '+s.rank+'/10')),sparks(s,s.master,load),nav);
     ['Offensive','Soins','Soutien','Inspiration','Effets','Talents'].forEach((label,i)=>{
       if(!g&&i!==3&&i!==5)return;
       const b=btn(label,()=>{tab=i;draw();});
       b.setAttribute('aria-pressed',tab===i);nav.append(b);
     });
     nav.append(btn('Actualiser',()=>load()));
     if(s.master&&g){
       const req=s.request;
       if(req){
         const targets=s.roster.filter(t=>req.targets.includes(t.id)).map(t=>t.name);
         body.append(node('p',songs[req.n-1][0]+' · '+targets.join(', ')+(req.skill?' · '+s.skills[req.skill]:'')),
           btn('Valider les cibles',()=>load('accept')),btn('Refuser',()=>load('reject')));
       }
       if(['ask','pay'].includes(s.stage))body.append(node('p','Artiste ambulant'),
         btn(s.stage==='ask'?'Autoriser la représentation':'Verser '+s.award+' PO',()=>load(s.stage==='ask'?'allow':'pay')),
         btn('Refuser',()=>load('deny')));
     }else if(s.request)body.append(node('p','Chant en attente de validation du MJ.'));
     if(tab===3){
       body.append(node('p','Un PI pour tout le jet. Appuyez sur − puis relancez manuellement après annulation orale du MJ.'));
       if(!s.master&&g&&s.rank>=2){
         const present=s.friends.filter(x=>x.present);
         const target=menu('Destinataire du chant',present.map(x=>[x.id,x.name]));
         body.append(node('h3','Créer de l’Inspiration'),node('small','Jet de Chanter · PM et tentative consommés même en cas d’échec.'));
         if(present.length)body.append(target);
         else body.append(node('p','Aucun autre aventurier présent.'));
         for(const [n,cost,label] of [[32,1,'Mélodie encourageante · +1 PI à la cible'],[38,2,'Refrain de la destinée · +1 PI aux autres présents']]){
           if(s.rank<n-30)continue;
           const used=s.spent.includes(n);
           const cast=btn(label+' · '+cost+' PM'+(used?' · utilisé':''),
             ()=>load('inspire',{n,target:n===32?target.value:null}));
           cast.disabled=used||!present.length||s.mp<cost;
           body.append(cast);
         }
       }
       if(!s.master&&s.rank>=2&&s.reserve&&s.friends.length){
         const friend=menu('Bénéficiaire',s.friends.map(x=>[x.id,x.name]));
         const qty=menu('Quantité',Array.from({length:s.reserve},(_,i)=>[i+1,(i+1)+' PI']));
         body.append(node('h3','Donner de l’Inspiration'),node('small','Depuis votre réserve personnelle · sans jet ni PM'),friend,qty,btn('Donner',()=>load('give',{target:friend.value,n:+qty.value})));
       }
       if(!s.master&&g&&s.rank>=3){
         body.append(node('h3','Artiste ambulant'));
         if(!s.stage)body.append(btn('Demander une représentation',()=>load('ask')));
         else if(s.stage==='ready')body.append(btn('Jouer devant le public',()=>load('play')));
         else body.append(node('p',s.stage==='done'?'Tentative utilisée':s.stage==='pay'?s.award+' PO à valider':'Autorisation en attente'));
       }
       return;
     }
     if(tab===4){
       if(!s.effects.length)body.append(node('p','Aucun effet actif.'));
       for(const x of s.effects){
         const label=s.skills[x.kind]||({sleep:'Sommeil',rd:'RD',offense:'Attaque',strike:'Dégâts',steps:'Cases',discord:'Attaque ennemie'})[x.kind];
         const row=node('p',x.name+' · '+label+(x.kind==='discord'?' −':' +')+x.amount+' · '+x.turns+' tour(s)');
         if(s.master)row.append(btn('−1 tour',()=>load('tick',{target:x.id})),btn('Supprimer',()=>load('remove',{target:x.id})));
         body.append(row);
       }
       return;
     }
     let choose;
     if(tab===5&&!s.master&&s.chosen<Math.min(7,s.rank)){
       const hint=node('p','','bard-choice');
       hint.setAttribute('aria-live','polite');
       body.append(hint);
       const palier=50+s.chosen*5;
       let first=null;
       function select(next){
         first=next;
         hint.textContent='Palier '+palier+' % · '+(first?
           'Premier choix · '+first.name+'. Choisissez un second talent ou recliquez pour annuler.':
           'Cliquez sur deux talents dorés dans deux branches différentes.');
       }
       select(null);
       choose=(index,name,pick)=>{
         if(!first){
           pick.setAttribute('aria-pressed','true');
           pick.textContent='✓ Sélectionné';
           select({index,name});
         }else if(first.index===index){
           pick.setAttribute('aria-pressed','false');
           pick.textContent='Choisir';
           select(null);
         }else if(confirm('Palier '+palier+' % — Débloquer définitivement « '+first.name+' » et « '+name+' » ?')){
           // Le serveur attend le numéro (1 à 3) de la branche non retenue.
           load('choose',{n:6-(first.index+1)-(index+1)});
         }
       };
     }
     branches(body,tab,s,prepare,choose);
   }
   function prepare(n,line,pre){
     stop();body.querySelector('.bard-aim')?.remove();
     const box=node('div','','bard-aim');
     const feedback=node('p','','bard-feedback');
     feedback.setAttribute('role','status');
     box.append(node('strong',songs[n-1][0]),feedback);
     line.after(box);
     const bad=n<=10||[23,25].includes(n);
     const all=[17,18,20,28,29,30].includes(n);
     const roster=state.roster.filter(r=>r.enemy===bad&&(![16,20].includes(n)||!r.self));
     const skill=menu('Compétence',Object.entries(state.skills));
     if([21,28].includes(n))box.append(skill);
     if(!all){
       const host=node('div');
       box.append(host);
       aim=Spellcraft.targeting(host,pawns,room);
       const shape=[4,8].includes(n)?'cone':[6,10].includes(n)?'burst':'single';
       aim.setup('leadership',{roster,talents:[]},shape);
       if(pre)aim.preset(pre.id,pre.point);
     }else box.append(node('p',roster.map(r=>r.name).join(', ')));
     const submit=btn(all||[4,6,8,10,23].includes(n)?'Soumettre au MJ':'Chanter',()=>{
       const targets=all?roster.map(r=>r.id):aim.data()?.targets;
       if(targets?.length)load('cast',{n,targets,skill:[21,28].includes(n)?skill.value:null});
       else{
         feedback.textContent=!roster.length?'Aucune cible disponible.':all||[4,6,8,10].includes(n)?
           'Placez la zone sur au moins une cible.':'Choisissez une cible dans la liste ou sur le tableau.';
         feedback.scrollIntoView({block:'nearest'});
       }
     });
     submit.className='bard-submit';
     box.append(submit,btn('Annuler',()=>{draw();refresh()}));
     box.scrollIntoView({block:'nearest'});
   }
   if(preset){
     state=preset.state;tab=preset.branch;
     draw();
     prepare(preset.n,body.lastElementChild,preset);
   }else load();
   return {stop,refresh,current:()=>who.value,
     // Le résultat de la commande vient parfois d’être relu avant le signal.
     matches:h=>!busy && state && h?.bard && h.id===who.value && state.version===h.bard?.version &&
       state.mp===h.mp && state.pi===h.bard.pi && state.rank===h.bard.rank &&
       JSON.stringify(state.buffs)===JSON.stringify(h.bard.buffs)};
 }
 function tile(grid,rows,master=false){
   const list=rows.filter(h=>h.bard?.rank);
   if(!list.length&&!master)return;
   const b=btn('',()=>{
     const dlg=node('dialog','','inventory-dialog bard-dialog'),head=node('header'),body=node('div');
     head.append(node('strong',title),btn('Fermer',()=>dlg.close()));
     dlg.append(head,body);document.body.append(dlg);dlg.showModal();
     if(list.length){
       if(master&&list.length===1)head.firstChild.textContent+=' · '+list[0].name;
       open(body,list);
     }else{
       body.className='bard-page';
       body.append(node('p','Aucun aventurier n’a encore atteint 50 % en Chanter. Les quatre branches sont consultables ci-dessous.'));
       branches(body,5);
     }
     dlg.onclose=()=>dlg.remove();
   });
   b.className='dashboard-tile';
   b.append(image(43),node('strong',title));grid.append(b);
 }
 function mount(room,actions,session,pawns,mj,changed){
   if(!mj){
     const slot=node('div','','bard-slot');
     const button=btn('♫ '+title,()=>{
       if(!slot.hidden){close();return;}
       slot.hidden=false;
       button.setAttribute('aria-expanded','true');
       view=open(slot,heroes,session,room,pawns,changed);
     });
     let heroes=[],view;
     button.className='hero-tool bard-toggle';
     button.hidden=true;
     function close(){
       view?.stop();
       view=null;
       slot.replaceChildren();
       slot.hidden=true;
       button.setAttribute('aria-expanded','false');
     }
     close();
     let fromSheet;
     async function offensive(h,id){
       const state=await rpc(h.id,session.id);
       if(!state?.roster.some(r=>r.enemy&&r.id===id))return [];
       return songs.flatMap(([name,desc,cost],index)=>{
         const n=index+1,branch=Math.floor(index/10);
         if((n>10&&n!==23&&n!==25)||index%10>=state.ranks[branch])return [];
         return [[name+' · '+cost+' PM',point=>{
           close();slot.hidden=false;button.setAttribute('aria-expanded','true');
           view=open(slot,[h],session,room,pawns,changed,h.id,{state,n,id,point,branch});
         },state.spent.includes(n)?'Utilisé':state.request?'Demande en cours':state.mp<cost?'PM insuffisants':'']];
       });
     }
     return {stop:close,offensive,controls(hero,eligible){
       fromSheet=eligible?hero:null;
       // La fiche peut arriver avant vital_state. Le serveur reste maître des actions.
       if(!heroes.some(h=>h.id===hero.id)){
         if(!eligible)return [];
         heroes=[hero];
       }
       button.hidden=false;
       return [button,slot];
     },sync(rows){
       heroes=rows.filter(h=>h.bard?.rank || (h.id===fromSheet?.id && h.bard?.rank==null));
       button.hidden=!heroes.length;
       if(!heroes.length||view&&!heroes.some(h=>h.id===view.current()))close();
       else if(view&&!slot.querySelector('.bard-aim')&&!view.matches(heroes.find(h=>h.id===view.current())))view.refresh();
     }};
   }
   const frame=Combat.floating(room,actions,false,false,false,false,false,true);
   const {win,title:heading,toggle,body,show}=frame;
   heading.textContent=toggle.textContent=title;
   win.setAttribute('aria-label',title);
   const close=win.querySelector('header button:last-child');
   close.title='Fermer le livre des ménestrels';close.setAttribute('aria-label',close.title);
   let list=[],view;
   function start(id){
     view?.stop();show(true);
     view=open(body,list,session,room,pawns,changed,id);
   }
   toggle.remove();
   const watcher=new MutationObserver(()=>{if(win.hidden||win.classList.contains('compact'))view?.stop();});
   watcher.observe(win,{attributes:true,attributeFilter:['hidden','class']});
   return {controls(hero,eligible){
     if(!eligible&&!list.some(x=>x.id===hero.id))return [];
     const button=btn('♫ '+title,()=>{
       if(!list.some(x=>x.id===hero.id))list.push({id:hero.id,name:hero.first_name});
       start(hero.id);
     });
     button.className='hero-tool bard-toggle';
     return [button];
   },sync(rows){
     list=rows.filter(h=>h.bard?.rank||h.bard?.pending);
     toggle.hidden=!list.length;
     if(!list.length)show(false);
     if(mj)pawns.bardReviews?.(list.filter(h=>h.bard.pending),start);
     if(view&&!win.hidden&&!body.querySelector('.bard-aim'))view.refresh();
   },stop(){view?.stop();watcher.disconnect();frame.stop();}};
 }
 return {tile,mount,meter};
})();
