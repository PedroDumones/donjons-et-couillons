// Les prix, les modèles et les notes sont lus depuis la bibliothèque privée du MJ.
window.ItemArt=(()=>{
 const names=new Map();
 const starting=new Map([
   ['sword_short',16],['sword_long',19],['scimitar',22],['sword_bastard',35],
   ['greatsword',30],['halberd',32],['armor_chainmail',51],['shield_buckler',56],['shield_pavise',61],
   ['dagger_short',102],['dagger_telandil',103],['sword_two_handed',104],
   ['axe_short',105],['armor_besantine',106],['armor_layered',107],['shield_large',108],
   ['potion_energy',109],['potion_revigorating',110],['potion_vigor',111],
   ['potion_health',112],['potion_rejuvenation',113],['potion_miraculous',114],
   ['potion_divine',115],['potion_minor_healing',116],['potion_major_healing',117],
   ['axe_battle',17],['armor_leather',46],['armor_plate',55],['shield_heater',58]
 ]);
 const aliases=['Dague courte','Dague en acier de Télandil','Épée à deux mains',"Hache d'arme courte",
   'Besantine','Armure feuilletée','Grand bouclier','Énergie','Revigorante','Vigueur',
   'Santé','Rajeunissement','Miraculeuse','Divine','Soins mineurs','Soins majeurs'];
 aliases.forEach((name,index)=>names.set(name,102+index));
 for(const [name,tile] of [["Hache d'arme",17],['Armure de cuir',46],['Écu',58],['Arc',38],['Estoc',21]])names.set(name,tile);
 function thumbnail(item,tile){
   const key=item.relic?.art??item.relic?.tile??item.art??tile??starting.get(item.catalog_id||item.id)??names.get(item.name?.replaceAll('’',"'"));
   if(!Number.isInteger(key)||key<0)return null;
   const art=document.createElement('img');
   art.className='ware-art';
   art.alt='';
   art.loading='lazy';
   art.decoding='async';
   art.src='assets/gear/'+key+'.webp';
   art.title=[item.name,item.damage_formula,item.damage_reduction?'RD '+item.damage_reduction:'',
     item.dodge_bonus?'Esquive +'+item.dodge_bonus+' %':'',window.Trade?.bonuses(item),item.description].filter(Boolean).join(' · ');
   return art;
 }
 return thumbnail;
})();

window.GmPower=async function(cid,kind){
 async function request(extra={}){
   const {data,error}=await db.rpc('gm_balance',{cid,kind,...extra});
   if(error)throw error;
   return data;
 }
 const result=await request(), scores=kind==='gear'?result.scores:result;
 const key=i=>kind==='npc'?i.id:String(i.localId??i.tile??i.spec.name);
 const value=i=>scores[key(i)]??scores[i.tile]??1;
 function gauge(i){
   const label=document.createElement('label'), meter=document.createElement('meter'), input=document.createElement('input');
   label.className='gm-grade';
   input.type='number'; input.required=true;
   meter.min=input.min=1; meter.max=input.max=20;
   meter.value=input.value=value(i);
   label.append('Puissance ',meter,input,' / 20');
   input.onchange=async()=>{
     if(!input.reportValidity())return;
     input.disabled=true;
     try{
       const saved=await request({ref_key:key(i),score:input.valueAsNumber});
       scores[key(i)]=meter.value=saved;
       label.title='Enregistré';
     }catch(e){input.value=value(i);alert(e.message);}
     finally{input.disabled=false;}
   };
   return label;
 }
 function controls(host,draw){
   const order=document.createElement('select'), filter=document.createElement('select');
   filter.add(new Option('Toutes puissances',''));
   for(let p=1;p<=20;p++)filter.add(new Option(p+' / 20',p));
   order.add(new Option('Ordre initial',0));
   order.add(new Option('Puissance croissante',1));
   order.add(new Option('Puissance décroissante',-1));
   filter.onchange=order.onchange=draw;
   host.append(filter,order);
   return items=>items.filter(i=>!filter.value||value(i)===+filter.value)
     .sort((a,b)=>+order.value*(value(a)-value(b)));
 }
 return {items:result.items,gauge,controls};
};
