window.EquipmentBook=(()=>{
 const text=(tag,label,cls='')=>dcNode(tag,cls,label);
 const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('’',"'");
 const groups={armor:'Armures',shield:'Boucliers',weapon:'Armes',potion:'Consommables et potions'};
 const slots={armor:'Torse',shield:'Main gauche',boots:'Pieds',helmet:'Tête',ring:'Un doigt',necklace:'Cou'};
 function category(i){return groups[i.spec.category]||i.group;}
 function condition(s){
   if(s.category==='weapon')return s.hands===2?'Deux mains libres':'Une main libre';
   return slots[s.fit||s.category]||(s.category==='accessory'?'Emplacement accessoire':'Utilisation depuis le sac');
 }
 function open(cid,mj){
   const {dlg,body,info}=Trade.popup('Catalogue des équipements',true);
   dlg.classList.add('gear-book');
   const tools=text('nav'),bulk=text('nav'),grid=text('div',null,'gear-pages'),count=text('small');
   const selected=new Set();
   let rows=[],filtered=[],busy=false,refresh=false,channel,timer;
   function button(label,fn){
     const el=text('button',label);
     el.type='button';el.onclick=fn;
     return el;
   }
   function select(label,values=[]){
     const el=text('select');
     el.setAttribute('aria-label',label);
     el.add(new Option(label,''));
     for(const value of values)el.add(new Option(value,value));
     el.onchange=()=>{selected.clear();draw();};
     return el;
   }
   const query=text('input');
   query.type='search';query.placeholder='Nom, effet, description…';
   query.setAttribute('aria-label','Rechercher un équipement');
   query.oninput=()=>{selected.clear();draw();};
   const group=select('Toutes les catégories');
   const special='Enchantements et artefacts';
   const rare=i=>i.special;
   const visibility=select('Toute visibilité',['Révélés','Masqués']);
   const score=select('Toute puissance',Array.from({length:20},(_,i)=>i+1));
   const key='dc.gear.layout';
   let list=false;
   try{list=localStorage.getItem(key)==='list';}catch{}
   const cardsMode=button('Cartes',()=>layout(false));
   const listMode=button('Liste',()=>layout(true));
   function layout(value){
     list=value;
     try{localStorage.setItem(key,list?'list':'cards');}catch{}
     draw();
     body.scrollTop=0;
   }
   tools.append(cardsMode,listMode,query,group);
   if(mj)tools.append(score,visibility);
   const order=select('Tri du catalogue');
   order.options[0].text='Ordre initial';
   const compare=new Intl.Collator('fr',{numeric:true,sensitivity:'base'}).compare;
   const sorts=new Map();
   function addSort(key,label,cmp,asc='croissante',desc='décroissante'){
     order.add(new Option('Trier par '+label+' · '+asc,key));
     order.add(new Option('Trier par '+label+' · '+desc,'-'+key));
     sorts.set(key,cmp);
     sorts.set('-'+key,(a,b)=>cmp(b,a));
   }
   addSort('price','valeur',(a,b)=>a.price-b.price);
   if(mj)addSort('score','puissance',(a,b)=>a.score-b.score);
   addSort('group','catégorie',(a,b)=>compare(category(a),category(b)),'A → Z','Z → A');
   order.onchange=()=>{draw();body.scrollTop=0;};
   tools.append(order);
   tools.append(button('Actualiser',()=>load()),count);
   const reveal=button('Révéler la sélection',()=>load([...selected],true));
   const hide=button('Masquer la sélection',()=>load([...selected],false));
   const toggle=button('Tout sélectionner',()=>{
     const add=selected.size!==filtered.length;
     selected.clear();
     if(add)for(const i of filtered)selected.add(i.tile);
     draw();
   });
   if(mj)bulk.append(toggle,reveal,hide);
   body.before(tools,bulk);
   body.append(grid);
   function update(){
     count.textContent=filtered.length+' fiche(s)'+(mj?' · '+selected.size+' sélectionnée(s)':'');
     reveal.disabled=hide.disabled=!selected.size;
     toggle.disabled=!filtered.length;
     toggle.textContent=selected.size&&selected.size===filtered.length?'Désélectionner':'Sélectionner les résultats';
   }
   // Ne garder que les cartes actuellement affichées dans ce dialogue.
   let rendered=new Map();
   function draw(){
     grid.classList.toggle('gear-list',list);
     listMode.setAttribute('aria-pressed',String(list));
     cardsMode.setAttribute('aria-pressed',String(!list));
     const q=fold(query.value.trim());
     filtered=rows.filter(i=>(!group.value||category(i)===group.value||(group.value===special&&rare(i)))
       &&(!visibility.value||i.shown===(visibility.value==='Révélés'))
       &&(!score.value||i.score===+score.value)
       &&fold(i.spec.name+' '+Trade.details(i.spec,i.tile)).includes(q));
     const sort=sorts.get(order.value);
     if(sort)filtered.sort((a,b)=>sort(a,b)||compare(a.spec.name,b.spec.name));
     const next=new Map();
     const cards=filtered.map(i=>{
       const previous=rendered.get(i.tile);
       const signature=JSON.stringify(i);
       if(previous && previous.list===list && previous.signature===signature){
         if(mj)previous.card.querySelector('input').checked=selected.has(i.tile);
         next.set(i.tile,previous);
         return previous.card;
       }
       const card=text('article'),s=i.spec;
       const stats=Trade.details({...s,description:''},i.tile);
       const name=text('strong',s.name),price=text('b',i.price+' PO'),groupName=text('small',category(i));
       const description=text('p',s.description);
       if(list){
         const entry=text('details'),line=text('summary');
         line.append(name,groupName,text('small',stats),price);
         entry.append(line,description,text('small',category(i)+' · '+stats+' · '+condition(s)));
         card.append(entry);
       }else{
         const head=text('header'),art=ItemArt(s,i.tile),title=text('div');
         if(art)head.append(art);
         title.append(groupName,name,price);
         head.append(title);
         card.append(head,description,text('small',stats+' · '+condition(s)));
       }
       if(mj){
         const bar=text('footer'),label=text('label',i.shown?'Révélé':'Masqué'),tick=text('input');
         tick.type='checkbox';tick.checked=selected.has(i.tile);
         tick.setAttribute('aria-label','Sélectionner '+s.name);
         tick.onchange=()=>{if(tick.checked)selected.add(i.tile);else selected.delete(i.tile);update();};
         label.prepend(tick);
         const meter=text('meter');meter.min=1;meter.max=20;meter.value=i.score;
         meter.setAttribute('aria-label','Puissance');
         bar.append(button('Modifier',()=>Trade.workshop(cid,{model:i.tile},()=>load())),label,meter,text('span',i.score+'/20'),button(i.shown?'Masquer':'Révéler',()=>load([i.tile],!i.shown)));
         card.append(bar);
       }
       next.set(i.tile,{signature,list,card});
       return card;
     });
     rendered=next;
     if(!cards.length)grid.replaceChildren(text('p','Aucune fiche à afficher.'));
     else{
       for(const [k,card] of cards.entries()){
         const at=grid.children[k];
         if(at!==card)grid.insertBefore(card,at||null);
       }
       while(grid.children.length>cards.length)grid.lastElementChild.remove();
     }
     update();
   }
   // Une écriture n'attend pas une lecture lente. Son résultat rend la lecture caduque.
   let writing=false,generation=0,uncertain=false;
   async function load(selection=null,shown=null){
     if(!dlg.open)return;
     if(writing && selection){
       info.textContent='Enregistrement en cours · commande supplémentaire non envoyée.';
       return;
     }
     if(writing || (!selection && busy)){refresh=true;return;}
     const ticket=++generation;
     if(selection)writing=body.inert=bulk.inert=true;
     else busy=true;
     info.textContent=selection?'Enregistrement…':rows.length?'':'Lecture du registre…';
     try{
       const q=db.rpc('equipment_book',{cid,selection,shown});
       const {data,error}=await (q.abortSignal?.(AbortSignal.timeout(15000))||q);
       if(ticket!==generation)return;
       if(error)throw error;
       if(!dlg.open)return;
       rows=data;
       if(selection)selected.clear();
       const current=group.value;
       group.length=1;
       for(const name of [...new Set(rows.map(category))].sort((a,b)=>a.localeCompare(b,'fr')))group.add(new Option(name,name));
       if(rows.some(rare))group.add(new Option(special,special));
       group.value=current;
       if(group.selectedIndex<0)group.selectedIndex=0;
       draw();
       if(selection)uncertain=false;
       info.textContent=uncertain?'Résultat incertain · vérifiez la visibilité avant de recommencer.':'';
     }catch(e){
       if(ticket!==generation || !dlg.open)return;
       if(selection)uncertain=true;
       info.textContent=selection?'Résultat incertain · actualisez avant de recommencer.':e.message||'Lecture impossible. Réessayez.';
     }finally{
       if(selection)writing=body.inert=bulk.inert=false;
       else busy=false;
       if(refresh&&!busy&&!writing){refresh=false;load();}
     }
   }
   function invalidate(){
     if(!dlg.open)return;
     if(!mj){
       // Une édition peut retirer des droits. Écarter aussi la lecture en vol.
       ++generation;
       rows=[];filtered=[];rendered.clear();grid.replaceChildren();
       group.length=1;
       update();
     }
     resume();
   }
   function resume(){if(!document.hidden)load();}
   document.addEventListener('visibilitychange',resume);
   dlg.addEventListener('close',()=>{
     document.removeEventListener('visibilitychange',resume);
     rows=[];filtered=[];rendered.clear();grid.replaceChildren();
     clearTimeout(timer);
     if(channel)db.removeChannel(channel);
   });
   if(db.channel){
     timer=setTimeout(resume,1200);
     channel=db.channel('catalogue-'+cid+'-'+crypto.randomUUID())
       .on('postgres_changes',{event:'UPDATE',schema:'public',table:'gear_editions',filter:'campaign=eq.'+cid},invalidate)
       .subscribe(state=>{
         clearTimeout(timer);
         if(state==='SUBSCRIBED')invalidate();
         else if(dlg.open)timer=setTimeout(resume,1500);
       });
   }else load();
 }
 return {open};
})();
