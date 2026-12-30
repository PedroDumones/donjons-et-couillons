window.Dawn=(()=>{
 const title="L’Art du Poing de l’Aurore";
 const talents=[
 ['Poings du tanneur','Dégâts à mains nues · 1D4'],
 ['Pieds du pèlerin','+1 case par tour'],
 ['Balayage monastique','Faire tomber au lieu de blesser, selon le MJ','sweep'],
 ['Réflexes monastiques','+5 en Esquive'],
 ['Paume du pardon','Désarmer sans blesser, selon le MJ','peace'],
 ['Serment de Clément','+10 à la première esquive si le MJ confirme que vous n’avez pas engagé les hostilités'],
 ['Double frappe','Deux jets indépendants','double'],
 ['Poings entraînés','Dégâts à mains nues · 1D6'],
 ['Riposte de Clément','Après une esquive réussie, contre l’attaquant au contact · une fois par combat','counter'],
 ['Pas de l’Aurore','+2 cases par tour'],
 ['Triple frappe','Trois jets indépendants','triple'],
 ['Corps insaisissable','+10 en Esquive'],
 ['Cercle de l’Aurore','Un jet commun contre les ennemis au contact après accord du MJ','circle'],
 ['Poings d’acier','Dégâts à mains nues · 1D8'],
 ['Quadruple frappe','Quatre jets indépendants','quad'],
 ['Pas du soleil levant','+4 cases par tour'],
 ['Poings de l’Aurore','Dégâts à mains nues · 1D10'],
 ['Coup-de-Soleil','+1D8 solaire sur une frappe réussie · 1 PM','sun'],
 ['Poing du grand maître','Dégâts à mains nues · 1D12'],
 ['Courroux de Sarenraé','2D10 solaires sans RD · 2 PM · une fois par repos','wrath']
 ];
 const threshold=i=>50+5*Math.floor(i/2);
 const el=(tag,text,cl='')=>dcNode(tag,cl,text);
 const image=(id,cl)=>{const a=el('img',null,cl);a.alt='';a.loading='lazy';a.src='assets/aurore/'+id+'.webp';return a};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
 async function read(cid,g=null,cmd='read',d={}){
   const {data,error}=await db.rpc('dawn_book',{cid,g,cmd,d});
   if(error)throw error;
   return data;
 }
 async function tile(grid,cid){
   const b=button('',()=>open(cid));b.className='dashboard-tile';
   b.append(image('sun','tile-icon wild-icon dawn-icon'),el('strong',title));grid.append(b);
 }
 async function open(cid,g=null,slot=null,after=()=>{},tab=g&&slot?0:2,holder){
  const scope=typeof dashboardRequest==='undefined'?null:dashboardRequest;
   let s;
   try{s=await read(cid,g,'read',{holder})}catch(e){alert(e.message);return}
  if(scope!==null&&scope!==dashboardRequest)return;
   if(!s?.own&&!s?.master)return;
   const panel=el(slot?'div':'dialog',null,'wild-book dawn'+(slot?' wild-inline':''));
   const head=el('header'),body=el('section'),message=el('div',null,'wild-status');
   panel.append(head,message,body);
   if(slot){slot.replaceChildren(panel);slot.hidden=false}
   else{document.body.append(panel);panel.onclose=()=>panel.remove();panel.showModal()}
   let busy=false;
   async function act(cmd,data={}){
     if(busy)return;
     busy=true;epoch++;
     try{
       const d={token:s.token,fight:s.fight,...data};
       if(cmd==='strike'||cmd==='rotate'){
         const {data:result,error}=await db.rpc('attack_action',{p_session:g,p_request:crypto.randomUUID(),p_action:cmd,p_data:{...d,weapon:s.hero}});
         if(error)throw error;
         after(result.rolls||[]);
       }else{
         await read(cid,g,cmd,{...d,holder:s.hero});after([]);
       }
       message.textContent='Décision enregistrée';
     }catch(e){message.textContent=e.message}
     finally{
       try{s=await read(cid,g,'read',{holder:s?.hero});render()}catch(e){message.textContent=e.message}
       busy=false;
     }
   }
   let epoch=0,reading=false,again=false;
   async function refresh(){
     if(busy||!panel.isConnected||slot?.hidden)return;
     if(reading){again=true;return}
     reading=true;
     const id=++epoch;
     try{
       const next=await read(cid,g,'read',{holder:s?.hero});
       if(id!==epoch||busy||!next)return;
       if(JSON.stringify(s)!==JSON.stringify(next)){
         s=next;render();
       }
     }catch(e){if(id===epoch)message.textContent=e.message}
     finally{
       reading=false;
       if(again){again=false;refresh()}
     }
   }
   if(slot)slot.refresh=refresh;
   function render(){
     head.replaceChildren();body.replaceChildren();
     Nature.holders(head,s,async holder=>{
       if(busy)return;
       busy=true;++epoch;
       try{s=await read(cid,g,'read',{holder});render()}finally{busy=false}
     });
     if(g)['Techniques martiales','Pouvoirs solaires','Talents'].forEach((t,i)=>{
       const b=button(t,()=>{tab=i;render();refresh()});b.classList.toggle('chosen',tab===i);head.append(b);
     });
     head.append(button('↻ Actualiser',refresh),
       button('Fermer',()=>{if(slot)slot.hidden=true;else panel.close()}));
     const hero=el('div',null,'wild-banner');
     hero.append(el('h2',title),el('small','« Une main qui sait frapper sait aussi arrêter un coup. » — Père Clément'));
     if(!s.own&&!s.master)hero.append(el('p','Arbre réservé à Ambroise'));
     if(s.own||s.master){
       hero.append(el('p','Combat à mains nues · '+s.level+' %   ✦   '+s.mp+' PM'));
       hero.append(el('div',!s.compatible?'Suspendu · transformation ou matériau incompatible à vérifier':!s.free?'Passifs actifs · libérez vos mains pour frapper':'Équipement compatible · mains libres'));
       for(const w of s.gear){
         const row=el('div',w.name+' · '+(w.metal==null?'à vérifier':w.metal?'métal':'sans métal'));
         if(s.master)for(const metal of [true,false])row.append(button(metal?'Métal':'Non métallique',()=>act('metal',{item:w.id,metal})));
         hero.append(row);
       }
       if(g&&s.master&&s.fight&&s.level>=60&&!s.used&&s.compatible)
         hero.append(button(s.vow?'Retirer le serment':'Confirmer les hostilités adverses (+10)',()=>act('vow')));
     }
     const grid=el('div',null,'wild-grid');
     body.append(hero,grid);
     if(tab===2&&(s.own||s.master))hero.append(el('div','Courroux · '+(s.wrath?'0':'1')+'/1 par repos'+(s.fight?'   ✦   Riposte · '+(s.countered?'0':'1')+'/1 par combat':'')));
     if(tab===2)hero.append(el('p','Seul le meilleur palier compte, Marathonien compris. Arme, bouclier ou armure métallique suspendent les talents.'));
     talents.forEach(([name,desc,key],i)=>{
       if(tab!==2&&(!key||tab!==Number(['sun','wrath'].includes(key))))return;
       const card=el('article'),min=threshold(i);
       const locked=s.level==null||s.level<min;
       const surpassed=s.level>=({0:65,1:70,3:75,7:80,9:85,13:90,16:95}[i]||Infinity);
       const why=locked?'Verrouillé':surpassed?'Palier remplacé':s.compatible===false?'Équipement incompatible':key&&!s.free?'Mains occupées':
         key==='wrath'&&s.wrath?'Utilisé · repos requis':key==='counter'&&s.countered?'Utilisée ce combat':
         i===5&&s.used?'Première esquive passée':key&&g&&!s.fight?'Combat requis':
         key==='sun'&&!s.hits?.length?'Aucune frappe à renforcer':key==='counter'&&!s.counter?.length?'Esquive réussie requise':
         s.mp<({sun:1,wrath:2}[key]||0)?'PM insuffisants':'';
       card.className=locked?'locked':why&&s.level!=null?'paused':'';
       card.append(image(i,'wild-face'),el('small',min+' %'+(s.level!=null&&why?' · '+why:'')),el('h3',name),el('p',desc));
       grid.append(card);
       if(why||!s.own||tab===2)return;
       const choices=key==='sun'?s.hits:s.enemies.filter(e=>key!=='counter'||s.counter.includes(e.id));
       if(!choices.length){card.append(el('small','Aucune cible visible'));return}
       if(key==='circle'){
         const checks=choices.map(e=>{
           const label=el('label'),input=el('input');input.type='checkbox';input.value=e.id;
           label.append(input,e.name);card.append(label);return input;
         });
         const propose=button('Proposer le cercle',()=>act('rotate',{targets:checks.filter(x=>x.checked).map(x=>x.value)}));
         propose.disabled=true;card.onchange=()=>propose.disabled=checks.filter(x=>x.checked).length<2;
         card.append(el('small','Deux cibles minimum'),propose);
       }else{
         const select=el('select');select.setAttribute('aria-label',name);
         choices.forEach(x=>select.add(new Option(x.label||x.name,x.id)));
         card.append(select,button(key==='sun'?'Renforcer':'Lancer',()=>key==='sun'?
            act(key,choices[select.selectedIndex]):act('strike',{enemy:select.value,mode:key})));
       }
     });
   }
   render();
 }
 return {tile,open,read,threshold};
})();
