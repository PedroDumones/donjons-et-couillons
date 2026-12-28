window.Register=(()=>{
 const n=(tag,text,cls)=>dcNode(tag,cls,text);
 async function send(cmd,d){
   const {data,error}=await db.rpc('register_action',{cmd,d,request_id:crypto.randomUUID()});
   if(error)throw error;
   return data;
 }
 const keys=[4,6,8,12,20,100];
 function bar(roll){
   const box=n('div',null,'free-dice');
   keys.forEach((v,i)=>{
     const b=n('button');
     b.type='button';b.title='Lancer 1D'+v;
     b.append(Dice2D.icon(v),n("b","D"+v));
     b.onclick=()=>roll(v,b);box.append(b);
   });
   return box;
 }
 const parse=text=>Number(/^\/roll\s+1d(4|6|8|12|20|100)$/i.exec(text.trim())?.[1])||null;
 function feather(){return TableView.defenses(0,0).querySelector('.dodge svg')}
 // Sérialiser les clics d’un même navigateur. Le serveur applique des écarts, jamais une valeur périmée.
 let queue=Promise.resolve(),pending=0;
 function skill(hero,sk,refresh,bonus=''){
   const row=n('div',null,'gm-skill'),name=n('span',sk.skill_name);
   row.append(name);
   if(bonus)name.append(n('small',bonus));
   const value=n('b'),meter=n('b');
   function paint(data){
     value.textContent=data.value+' %';
     meter.textContent=data.usage_count+'/10';
     meter.style.setProperty('--uses',data.usage_count*10+'%');
   }
   paint({...sk,value:sk.effective??sk.value});
   for(const [field,display] of [['value',value],['usage',meter]]){
     const group=n('div');
     for(const delta of [-1,1]){
       const b=n('button',delta<0?'−':'+');
       b.type='button';
       b.title=sk.skill_name+' · '+(field==='value'?'Maîtrise':'Utilisations')+(delta<0?' −1':' +1');
       b.onclick=()=>{
         pending++;
         queue=queue.then(()=>send('skill',{hero,key:sk.skill_key,field,delta})).then(paint)
           .catch(e=>{name.textContent=e.message})
           .finally(()=>{if(!--pending)refresh()});
       };
       group.append(b);if(delta<0)group.append(display);
     }
     row.append(group);
   }
   return row;
 }
 function settings(state,game,refresh){
   const box=n('div',null,'defence-controls'),label=n('label'),check=n('input'),choice=n('select'),note=n('small');
   check.type='checkbox';check.checked=state.automatic;
   label.append(feather(),check,' Esquive automatique');
   choice.setAttribute('aria-label','Attaque inesquivable');
   choice.add(new Option('Exception · aucune',''));
   for(const h of state.heroes)choice.add(new Option('Inesquivable · prochaine attaque de '+h.name,h.id));
   choice.value=state.exception||'';
   async function run(cmd,d){
     check.disabled=choice.disabled=true;
     try{await send(cmd,{game,fight:state.fight,...d});await refresh(true)}
     catch(e){note.textContent=e.message;check.checked=state.automatic;choice.value=state.exception||''}
     finally{check.disabled=choice.disabled=false}
   }
   check.onchange=()=>run('auto',{enabled:check.checked});
   choice.onchange=()=>run('exception',{hero:choice.value||null});
   box.append(label,choice,note);return box;
 }
 return {send,bar,parse,feather,skill,settings};
})();
