window.Trade=(()=>{
 const n=(tag,text,cls)=>dcNode(tag,cls||'',text);
 const tiers=['Marchand ambulant','Marchand de village','Marchand de ville','Grand marchand','Marchand royal'];
 const types={weapon:'Arme',armor:'Armure',shield:'Bouclier',accessory:'Accessoire',potion:'Consommable',misc:'Narratif'};
 const message=e=>e.message||'Connexion interrompue. Vérifiez le dernier état avant de recommencer.';
 const service=(cid,g=null)=>async(act,d={})=>{
   const {data,error}=await db.rpc('trade_action',{cid,g,act,d:{request:crypto.randomUUID(),...d}}).abortSignal(AbortSignal.timeout(20000));
   if(error)throw error;
   return data;
 };
 function btn(text,fn){
   const b=n('button',text);
   b.type='button';
   b.onclick=async()=>{
     if(b.disabled)return;
     b.disabled=true;
     try{await fn(b);}catch(e){b.closest('.trade')?.querySelector('[role=status]')?.replaceChildren(message(e));}
     finally{b.disabled=false;}
   };
   return b;
 }
 function select(values){
   const input=n('select');
   for(const [k,v] of Object.entries(values))input.add(new Option(v,k));
   return input;
 }
 function popup(name,large=false){
   const dlg=n('dialog',null,'trade '+(large?'trade-large':''));
   const bar=n('header'),info=n('p'),body=n('section');
   info.setAttribute('role','status');
   bar.append(n('strong',name),btn('Fermer',()=>dlg.close()));
   dlg.append(bar,info,body);
   document.body.append(dlg);
   dlg.onclose=()=>dlg.remove();
   dlg.showModal();
   return {dlg,info,body};
 }
 function bonuses(i){
   const names=Object.fromEntries((window.TalentCatalog?.attributes||[]).flatMap(a=>a.skills));
   Object.assign(names,{strength:'Force',dexterity:'Dextérité',constitution:'Constitution',intelligence:'Intelligence',power:'Pouvoir',charisma:'Charisme',spell:'Dégâts magiques',heal:'Soins magiques',pi:'PI max',song:'dégâts des chants',cure:'soins des chants',hp:'PV max',mp:'PM max',steps:'cases',damage:'dégâts',tracking:'Nature'});
   const req=i.requires||i.relic?.requires;
   return [req&&('Requis · '+names[req]+' '+(i.threshold??i.relic.threshold)+' %'),...Object.entries(i.magic||i.relic?.effects||{}).map(([k,v])=>(v>0?'+':'')+v+' '+(names[k]||k)),
     i.conditions||i.relic?.conditions].filter(Boolean).join(' · ');
 }
 function resource(i,tile){
   const model=i.relic?.tile??tile;
   return model>=229&&model<=233?'PM':'PV';
 }
 function details(i,tile){
   return [types[i.category],i.damage_formula&&((i.is_bow?'Tir':'Mêlée')+' '+i.damage_formula+' · '+i.hands+' main(s)'),
     i.healing_formula&&i.healing_formula+' '+resource(i,tile),i.damage_reduction&&'RD '+i.damage_reduction,
     i.dodge_bonus&&'Esquive +'+i.dodge_bonus+' %',bonuses(i),i.description].filter(Boolean).join(' · ');
 }
 function card(item,...controls){
   const row=n('article'),label=n('div');
   const art=ItemArt(item.spec,item.tile);
   if(art)row.append(art);
   label.append(n('strong',(art?'':(item.icon||'📦')+' ')+item.spec.name),n('small',details(item.spec,item.tile)));
   row.append(label,...controls);return row;
 }
 function filters(parent,items,render,power){
   const search=n('input'),groups=select({'':'Toutes catégories',...Object.fromEntries(items.map(i=>[i.group,i.group]))});
   search.type='search';search.placeholder='Rechercher…';
   const list=n('div'),tools=n('nav');
   tools.append(search,groups);parent.append(tools,list);
   const ranked=power?.controls(tools,draw);
   function draw(){
     list.replaceChildren();
     (ranked?ranked(items):items).forEach(i=>{
       if((!groups.value||groups.value===i.group)&&i.spec.name.toLowerCase().includes(search.value.trim().toLowerCase()))list.append(render(i,items.indexOf(i)));
     });
   }
   search.oninput=groups.onchange=draw;draw();
 }
 async function workshop(cid,ref,refresh){
   const rpc=async extra=>{
     const {data,error}=await db.rpc('gm_article',{cid,...ref,...extra});
     if(error)throw error;
     return data;
   };
   try{
     const {article,version,score}=await rpc({});
     edit({...article,score},async change_doc=>{
       if(!ref.instance&&!confirm('Modifier le modèle de cette campagne pour les futures offres ? Les inventaires et offres enregistrées resteront inchangés.'))return false;
       await rpc({change_doc,expected:version});
       await refresh();
     },ref.instance?'Exemplaire du sac':'Modèle de campagne');
   }catch(e){alert(message(e));}
 }
 function edit(item,done,title='Offre du marchand'){
   const {dlg,body,info}=popup(title,true);
   const form=n('form'),i=structuredClone(item),s=i.spec;
   function field(obj,key,title,options,min=0){
     const label=n('label',title),f=options?select(options):n('input');
     if(!options&&(typeof obj[key]==='number'||key==='stock')){
       f.type='number';f.min=min;f.required=key!=='stock';
     }
     if(key==='name')f.required=true;
     f.value=obj[key]??'';
     f.oninput=()=>{obj[key]=f.type==='number'?(f.value===''?null:+f.value):f.value;};
     label.append(f);form.append(label);return f;
   }
   const copy=title==='Exemplaire du sac';
   if(copy)form.append(n('small','Un seul exemplaire sera modifié. Changer de type, de mains ou d’emplacement le déséquipe.'));
   field(s,'name','Nom');
   if(!copy)field(i,'group','Rayon');
   if(i.score!=null)field(i,'score','Puissance MJ /20',null,1).max=20;
   const picture=n('img',null,'ware-art'),art=n('select');
   art.add(new Option('Illustration d’origine',''));
   for(let id=0;id<=248;id++)art.add(new Option('Illustration '+id,id));
   art.value=s.art??'';
   const preview=()=>{
     if(art.value==='')delete s.art;else s.art=+art.value;
     const id=s.art??i.tile;picture.hidden=id==null;
     if(!picture.hidden)picture.src='assets/gear/'+id+'.webp';
   };
   art.onchange=preview;preview();
   form.append(picture,art);
   const skills=Object.fromEntries(TalentCatalog.attributes.flatMap(a=>a.skills));
   skills.tracking='Nature';
   field(s,'requires','Compétence requise',{'':'Aucune',...skills});
   s.threshold??=1;
   field(s,'threshold','Seuil permanent (%)',null,1).max=100;
   field(s,'conditions','Conditions narratives (arbitrage MJ)').maxLength=500;
   field(s,'description','Description et effets narratifs');
   if(!copy)field(i,'level','Niveau',Object.fromEntries(tiers.map((x,j)=>[j+1,x])));
   if(!copy)field(i,'stock','Stock (vide = illimité)');
   field(i,'price','Valeur en PO',null,1);
   if(!copy)field(i,'back','Rachat en PO',null,1);
   field(s,'category','Type',types);
   field(s,'fit','Accessoire',{'':'Emplacement libre',ring:'Doigt',necklace:'Cou',helmet:'Tête',boots:'Pieds'});
   field(s,'hands','Mains (arme)',{1:'Une',2:'Deux'});
   field(s,'is_bow','Attaque',{false:'Mêlée',true:'Tir'});
   field(s,'damage_formula','Dégâts (arme)');field(s,'healing_formula','Restauration '+resource(s,i.tile)+' (potion)');
   field(s,'damage_reduction','RD');field(s,'dodge_bonus','Esquive');
   const effects=n('details'),fields=n('div','', 'bonus-grid'),magic={...s.magic};
   const names={strength:'Force',dexterity:'Dextérité',constitution:'Constitution',intelligence:'Intelligence',power:'Pouvoir',charisma:'Charisme',spell:'Dégâts magiques',heal:'Soins magiques',pi:'PI max',song:'Dégâts des chants',cure:'Soins des chants',hp:'PV maximum',mp:'PM maximum',steps:'Déplacement',damage:'Dégâts',
     ...Object.fromEntries(TalentCatalog.attributes.flatMap(a=>a.skills)),tracking:'Nature'};
   effects.append(n('summary','Bonus magiques et compétences'),fields);
   for(const [key,name] of Object.entries(names)){
     magic[key]??=0;
     const f=field(magic,key,name,null,['hp','mp','steps','pi','song','cure','damage'].includes(key)?0:-100);f.max=1000;f.required=false;
     fields.append(f.parentNode);
   }
   const save=n('button','Valider cet article');

   form.append(effects,save);body.append(form);
   form.onsubmit=async event=>{
     event.preventDefault();
     const weapon=s.category==='weapon';
     s.hands=weapon?Number(s.hands)||1:s.category==='shield'?1:0;
     s.is_bow=weapon&&String(s.is_bow)==='true';
     s.damage_formula=weapon?s.damage_formula||'1D6':null;
     s.healing_formula=s.category==='potion'&&s.healing_formula||null;
     if(['misc','potion'].includes(s.category))s.damage_reduction=s.dodge_bonus=0;
     if(!s.requires||['misc','potion'].includes(s.category)){delete s.requires;delete s.threshold;}
     if(!s.fit||s.category!=='accessory')delete s.fit;
     s.magic=Object.fromEntries(Object.entries(magic).filter(([,v])=>v));
     if(!Object.keys(s.magic).length||['misc','potion'].includes(s.category))delete s.magic;
     save.disabled=true;
     try{if(await done(i)!==false)dlg.close();}
     catch(e){info.textContent=message(e);}
     finally{save.disabled=false;}
   };
 }
 function portrait(src){
   if(!/^data:image\/webp;base64,/.test(src))return n('span','⚖','shop-face');
   const img=n('img',null,'shop-face');img.loading='lazy';img.decoding='async';img.src=src;img.alt='';return img;
 }
 async function library(cid,session){
   const rpc=service(cid,session?.id),{dlg,body,info}=popup('⚖ Marchands',true);
   let power,Wares;
   async function home(){
     const [ratings,rows]=await Promise.all([power??GmPower(cid,'gear'),rpc('library')]);
     if(!dlg.open)return;
     power=ratings;
     Wares=power.items;
     const model=select(Object.fromEntries(tiers.entries()));
     const tools=n('nav');
     tools.append(model,btn('Créer depuis le modèle',()=>prepare({doc:{name:tiers[model.value],items:structuredClone(Wares.filter(i=>i.level<=+model.value+1))}})),
       btn('Visibilité du catalogue',async()=>{
         await loadAssets('gear');
         if(dlg.open)EquipmentBook.open(cid,true);
       }),
       btn('＋ Personnalisé',()=>prepare({doc:{name:'',items:[]}})),
       btn('🔒 Historique des vols',async()=>{
         await audit(cid,popup('🔒 Vols · registre du MJ').body);
       }));
     body.replaceChildren(tools,n('h3','Échoppes de la campagne'));
     for(const row of rows){
       const box=n('article'),label=n('div');
       label.append(n('strong',row.doc.name+' · '+row.doc.items.length+' articles'),n('small',row.doc.description));
       box.append(portrait(row.doc.portrait),label,btn('Modifier',()=>prepare(structuredClone(row))),
         btn('Dupliquer',()=>prepare({doc:{...structuredClone(row.doc),name:row.doc.name+' (copie)'}})),
         btn('Supprimer',async()=>{if(await confirmAction('Supprimer '+row.doc.name+' ?')){await rpc('remove',{id:row.id,revision:row.revision});box.remove();}}));
       if(session)box.append(btn('Ouvrir en session',async()=>{
         await rpc('open',{id:row.id,revision:row.revision});dlg.close();session.sync(true);
       }));
       body.append(box);
     }
   }
   function prepare(row){
     const doc=row.doc;
     const name=n('input'),desc=n('textarea'),file=n('input'),image=n('span'),tools=n('nav'),list=n('div');
     image.append(portrait(doc.portrait));
     name.placeholder='Nom du marchand';name.value=doc.name;
     desc.placeholder='Description';desc.value=doc.description||'';
     file.type='file';file.accept='image/png,image/jpeg,image/webp';
     file.onchange=async()=>{
       try{
         const pic=await createImageBitmap(file.files[0]),canvas=n('canvas'),scale=Math.min(1,280/Math.max(pic.width,pic.height));
         canvas.width=pic.width*scale;canvas.height=pic.height*scale;
         canvas.getContext('2d').drawImage(pic,0,0,canvas.width,canvas.height);pic.close();
         doc.portrait=canvas.toDataURL('image/webp',.84);image.replaceChildren(portrait(doc.portrait));
       }catch{info.textContent='Image illisible';}
     };
     const add=i=>{doc.items.unshift(i);show(false);};
     tools.append(btn('‹ Bibliothèque',home),btn('Enregistrer',async()=>{
       doc.name=name.value.trim();doc.description=desc.value;
       await rpc('save',row);info.textContent='Marchand enregistré.';await home();
     }),btn('Mon offre',()=>show(false)),btn('Catalogue · '+Wares.length,()=>show(true)),
     btn('＋ Objet',()=>edit({localId:crypto.randomUUID(),icon:'📦',group:'Aventure',price:1,back:1,stock:null,level:1,spec:{category:'misc',name:'',damage_reduction:0,dodge_bonus:0,description:''}},add)));
     body.replaceChildren(image,name,file,desc,tools,list);body.scrollTop=0;
     function show(catalog){
       list.replaceChildren(n('h3',catalog?'Catalogue prédéfini':'Mon offre · '+doc.items.length));
       filters(list,catalog?Wares:doc.items,(i,k)=>{
         const row=card(i,n('small',i.price+' PO · reprise '+i.back+' · stock '+(i.stock??'∞')+' · niv. '+i.level));
         if(!catalog)i.localId??=crypto.randomUUID();
         row.append(power.gauge(i));
         if(Number.isInteger(i.tile))row.append(btn('Modifier le modèle',()=>workshop(cid,{model:i.tile},async()=>{
           power=await GmPower(cid,'gear');Wares=power.items;show(catalog);
         })));
         if(catalog)row.append(btn('Ajouter',b=>{doc.items.push(structuredClone(i));b.textContent='✓ Ajouter encore';}));
         else row.append(btn('Modifier',()=>edit(i,v=>{doc.items[k]=v;show(false);})),btn('Retirer',()=>{doc.items.splice(k,1);row.remove();}));
         return row;
       },power);
     }
     show(false);
   }
   try{await home();}catch(e){info.textContent=message(e);}
 }
 function report(t){
   return t.name+' → '+t.target+' · Vol à la tire · D100 '+t.die+' / '+t.threshold+' · '+
    (t.success?'Réussite':t.criticalFailure?'Échec critique':'Échec')+' · '+t.formula+(t.dice?' ('+t.dice.join(' + ')+')':' non lancé')+' · '+t.amount+' PO';
 }
 async function audit(cid,body){
   const list=await service(cid)('audit');
   if(!list.length)body.append('Aucune tentative.');
   for(const t of list)body.append(n('p',new Date(t.date).toLocaleString('fr-FR')+' · '+report(t)));
 }
 async function pocket(rpc,after,panel){
   const {body,info}=panel||popup('🗝 Vol à la tire');
   try{
     const data=await rpc('pocket'),v=data.value;
     if(data.rogue?.paused){body.append(n('p','Vol indisponible pendant la transformation.'));return}
     const choice=select({chest:'Trésor commun',...Object.fromEntries(data.targets.map(t=>[t.id,t.name]))});
     const submit=btn('Confirmer la tentative',async()=>{
       const result=await rpc('steal',{target:choice.value});
       body.replaceChildren(n('p','Tentative enregistrée'));after();
       Dice2D.later(()=>{if(body.isConnected)body.replaceChildren(n('p',result.message||report(result)))});
     });
     body.append(n('p','Maîtrise · '+v+' % — '+(v>=90?'5D10':v>=80?'3D10':v>=60?'2D10':v>=40?'1D10':'1D6')+(data.rogue?.loot?' + '+data.rogue.loot:'')+' PO · dés doublés sur un 01–05 réussi.'),
       n('strong',data.available?'Disponible · une fois par repos collectif':'Tentative utilisée jusqu’au prochain repos collectif'),
       n('p','Tout échec révèle ton identité et ta cible à la table.','risk'),n('span','Cible '),choice);
     choice.setAttribute('aria-label','Cible');
     if(data.available)body.append(submit);
   }catch(e){info.textContent=message(e);}
 }
 function mount(room,actions,cid,id,mj,refresh,broadcast){
   const rpc=service(cid,id),frame=Combat.floating(room,actions,false,false,false,true);
   const {toggle,body,title,status,win,show}=frame;
   win.classList.add('trade');
   let shop,revision,tab='buy',data,lastGold,epoch=0,stopped=false,busy=false;
   const votes=n('section'),items=n('section'),summary=n('strong'),heading=n('article'),tools=n('nav');
   status.setAttribute('role','status');
   if(mj)actions.append(btn('🏚️ Marchands',()=>library(cid,{id,sync:()=>{broadcast();sync(true);}})));
   toggle.onclick=()=>{notice.hidden=true;show(win.hidden||win.classList.contains('compact'));if(!win.hidden)sync(true);};
   const notice=n('button',null,'market-bell');
   notice.hidden=true;room.append(notice);
   let timer;
   notice.onclick=()=>{notice.hidden=true;if(shop)show(true);};
   function alertShop(text){
     clearTimeout(timer);notice.textContent=text;notice.hidden=false;
     timer=setTimeout(()=>notice.hidden=true,5500);
   }
   // Un signal reçu pendant la lecture impose au plus une relecture après celle-ci.
   let pending,repeat=false,forceNext=false;
   function sync(force=false,notice=false){
     if(stopped)return Promise.resolve();
     if(pending){
       repeat ||= force || notice;
       forceNext ||= force;
       return pending;
     }
     pending=(async()=>{
       let result;
       do{
         repeat=forceNext=false;
         result=await readShop(force);
         force=forceNext;
       }while(!stopped && repeat);
       return result;
     })().finally(()=>{pending=null;});
     return pending;
   }
   async function readShop(force){
     const ticket=++epoch;
     if(!shop)win.dataset.phase='loading';
     try{
       const p=await rpc('pulse');
       if(stopped||ticket!==epoch)return;
       win.dataset.phase=p.shop?'ready':'idle';
       if(lastGold!==undefined&&lastGold!==p.gold)refresh();
       lastGold=p.gold;
       if(!p.shop){
         if(shop)alertShop('Boutique fermée');
         toggle.hidden=win.hidden=true;
         if(shop){heading.replaceChildren();votes.replaceChildren();items.replaceChildren();}
         shop=revision=data=null;
       }else if(force||revision!==p.revision||shop!==p.shop){
         const next=await rpc('view',{shop:p.shop,cached:data?.edition});
         if(stopped||ticket!==epoch)return;
         if(!next.doc){
           next.doc=data.doc;
           next.doc.items.forEach((item,k)=>item.stock=next.stocks[k]);
         }
         const opening=shop!==p.shop;
         const fresh=next.votes.some(v=>v.canVote&&!data?.votes.some(old=>old.id===v.id));
         if(opening){body.scrollTop=0;items.replaceChildren();votes.replaceChildren();status.textContent='';tab='buy';alertShop('🏚️ '+next.doc.name+' ouvre ses portes');}
         if(fresh)alertShop('⚖ Achat commun · ton vote est attendu');
         shop=p.shop;revision=p.revision;data=next;
         toggle.hidden=false;
         const count=mj?data.offers.length:data.votes.filter(v=>v.canVote).length;
         toggle.textContent='🏚️ Boutique'+(count?' · '+count:'');
         title.textContent=data.doc.name;
         heading.replaceChildren(portrait(data.doc.portrait),n('div',data.doc.description));
         render();
       }
       summary.textContent=(mj?'':'Bourse · '+p.gold+' PO   ⁕   ')+'Trésor · '+p.balance+' PO';
       return p;
     }catch(e){if(!stopped&&ticket===epoch){win.dataset.phase='retry';status.textContent=message(e);}}
   }
   async function send(act,args={},question){
     if(busy||!shop)return;
     const current=shop;
     busy=true;
     try{
       if(question&&!await confirmAction(question))return;
       if(stopped||current!==shop)return;
       body.inert=true;
       const result=await rpc(act,{...args,shop:current});
       status.textContent=result.message||'Décision enregistrée.';
       broadcast();refresh();
     }catch(e){status.textContent=message(e);}
     finally{body.inert=busy=false;await sync(true);}
   }
   const buy=btn('Acheter',()=>{tab='buy';render();}),sell=btn('Vendre',()=>{tab='sell';render();});
   if(mj)tools.append(btn('Fermer la boutique',()=>send('close',{},'Fermer la boutique et annuler les votes en cours ?')));
   else tools.append(buy,sell);
   tools.append(btn('↻ Actualiser',()=>sync(true)));
   body.append(heading,summary,tools,votes,items);
   function number(max){
     const f=n('input');f.type='number';f.min=1;f.value=1;if(max!=null)f.max=max;f.required=true;f.setAttribute('aria-label','Quantité');return f;
   }
   function render(){
     const scroll=body.scrollTop;
     const drafts=new Map([...body.querySelectorAll('[data-draft]')].map(e=>[e.dataset.draft,e.value]));
     const [q,group]=[items.querySelector('input')?.value,items.querySelector('select')?.value];
     votes.replaceChildren();items.replaceChildren();
     for(const v of data.votes){
       const box=n('article');
       box.append(n('strong',v.buyer+' · '+v.quantity+' × '+v.item+' · '+v.price+' PO du trésor · '+v.accepted+'/'+v.total));
       if(v.canVote)box.append(btn('Accepter',()=>send('yes',{vote:v.id})),btn('Refuser',()=>send('no',{vote:v.id})));
       votes.append(box);
     }
     for(const o of data.offers){
       const price=number();price.dataset.draft=o.id;price.value=drafts.get(o.id)||1;price.setAttribute('aria-label','Prix unitaire en PO');
       votes.append(card(o,n('span',o.name+' · PO par unité'),price,btn('Proposer le rachat',()=>price.reportValidity()&&send('quote',{item:o.id,price:+price.value}))));
     }
     buy.setAttribute('aria-pressed',String(tab==='buy'));sell.setAttribute('aria-pressed',String(tab==='sell'));
     const selling=tab==='sell';
     const offerEdition=data.edition;
     const rows=selling?data.bag.map(x=>({...x,group:types[x.spec.category],stock:x.spec.quantity})):data.doc.items;
     if(!rows.length){items.append('Aucun article disponible.');return;}
     filters(items,rows,(i,k)=>{
       const unit=i.price,qty=number(i.stock);
       const row=card(i,n('small',(unit?unit+' PO · ':'')+'Stock '+(i.stock??'∞')));
       if(mj){row.append(n('small','Rachat '+i.back+' PO'));return row;}
       if(!unit){row.append(i.asked?'Devis demandé':btn('Demander un prix',()=>send('ask',{item:i.id})));return row;}
       if(i.stock===0)return row;
       const pay=select({buy:'Bourse personnelle',fund:'Trésor commun'});
       qty.dataset.draft=i.id||'qty'+k;
       qty.value=drafts.get(qty.dataset.draft)||1;
       pay.dataset.draft='pay'+k;
       pay.value=drafts.get(pay.dataset.draft)||'buy';
       row.append(qty);if(!selling)row.append(pay);
       row.append(btn(selling?'Vendre':'Acheter',()=>{
         if(!qty.reportValidity())return;
         const count=+qty.value;
         return send(selling?'sell':pay.value,{item:i.id,sku:k,edition:offerEdition,qty:count,unit},
           (selling?'Vendre ':'Acheter ')+count+' × '+i.spec.name+' pour '+unit*count+' PO'+(selling?'':' · '+pay.selectedOptions[0].text)+' ?');
       }));
       return row;
     });
     const search=items.querySelector('input'),filter=items.querySelector('select');
     search.value=q||'';filter.value=group||'';search.oninput();body.scrollTop=scroll;
   }
   return {sync,pocket:(fn,panel)=>pocket(rpc,fn,panel),stop(){stopped=true;clearTimeout(timer);notice.remove();frame.stop();}};
 }
 return {audit,library,mount,report,popup,details,workshop,bonuses,resource};
})();
