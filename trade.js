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
 function details(i){
   return [types[i.category],i.damage_formula&&((i.is_bow?'Tir':'Mêlée')+' '+i.damage_formula+' · '+i.hands+' main(s)'),
     i.healing_formula&&'Soin '+i.healing_formula,i.damage_reduction&&'RD '+i.damage_reduction,
     i.dodge_bonus&&'Esquive +'+i.dodge_bonus,i.description].filter(Boolean).join(' · ');
 }
 // Une seule planche par groupe de 36 vignettes. Les anciennes offres et
 // les objets revendus ne portent pas forcément l'identifiant de vignette.
 const byName=new Map(Wares.map(w=>[w.spec.name,w]));
 const byTile=new Map(Wares.map(w=>[w.tile,w]));
 function thumbnail(item){
   const ref=byTile.get(item.tile)||byName.get(item.spec.name);
   if(!ref || (item.icon && item.icon!==ref.icon))return null;
   const tile=ref.tile, sheet=Math.floor(tile/36), row=Math.floor(tile%36/6);
   const art=n('span',null,'ware-art');
   art.setAttribute('aria-hidden','true');
   art.style.backgroundImage='url("assets/wares-'+(sheet+1)+'.webp")';
   art.style.backgroundSize=sheet===2?'600% 500%':'600% 600%';
   art.style.backgroundPosition=(tile%6)*20+'% '+row*(sheet===2?25:20)+'%';
   return art;
 }
 function card(item,...controls){
   const row=n('article'),label=n('div');
   const art=thumbnail(item);
   if(art)row.append(art);
   label.append(n('strong',(art?'':(item.icon||'📦')+' ')+item.spec.name),n('small',details(item.spec)));
   row.append(label,...controls);return row;
 }
 function filters(parent,items,render){
   const search=n('input'),groups=select({'':'Toutes catégories',...Object.fromEntries(items.map(i=>[i.group,i.group]))});
   search.type='search';search.placeholder='Rechercher…';
   const list=n('div'),tools=n('nav');
   tools.append(search,groups);parent.append(tools,list);
   function draw(){
     list.replaceChildren();
     items.forEach((i,k)=>{
       if((!groups.value||groups.value===i.group)&&i.spec.name.toLowerCase().includes(search.value.trim().toLowerCase()))list.append(render(i,k));
     });
   }
   search.oninput=groups.onchange=draw;draw();
 }
 function edit(item,done){
   const {dlg,body}=popup('📜 Article');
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
   field(s,'name','Nom');field(i,'icon','Icône');field(i,'group','Rayon');
   field(s,'description','Description et effets narratifs');
   field(i,'level','Niveau',Object.fromEntries(tiers.map((x,j)=>[j+1,x])));
   field(i,'stock','Stock (vide = illimité)');field(i,'price','Vente en PO',null,1);field(i,'back','Rachat en PO',null,1);
   field(s,'category','Type',types);
   field(s,'hands','Mains (arme)',{1:'Une',2:'Deux'});
   field(s,'is_bow','Attaque',{false:'Mêlée',true:'Tir'});
   field(s,'damage_formula','Dégâts (arme)');field(s,'healing_formula','Soin (potion)');
   field(s,'damage_reduction','RD');field(s,'dodge_bonus','Esquive');
   form.append(n('button','Valider cet article'));body.append(form);
   form.onsubmit=event=>{
     event.preventDefault();
     const weapon=s.category==='weapon';
     s.hands=weapon?Number(s.hands)||1:s.category==='shield'?1:0;
     s.is_bow=weapon&&String(s.is_bow)==='true';
     s.damage_formula=weapon?s.damage_formula||'1D6':null;
     s.healing_formula=s.category==='potion'&&s.healing_formula||null;
     if(['misc','potion'].includes(s.category))s.damage_reduction=s.dodge_bonus=0;
     done(i);dlg.close();
   };
 }
 function portrait(src){
   if(!/^data:image\/webp;base64,/.test(src))return n('span','⚖','shop-face');
   const img=n('img',null,'shop-face');img.src=src;img.alt='';return img;
 }
 async function library(cid,session){
   const rpc=service(cid,session?.id),{dlg,body,info}=popup('⚖ Marchands',true);
   async function home(){
     const rows=await rpc('library');
     const model=select(Object.fromEntries(tiers.entries()));
     const tools=n('nav');
     tools.append(model,btn('Créer depuis le modèle',()=>prepare({doc:{name:tiers[model.value],items:structuredClone(Wares.filter(i=>i.level<=+model.value+1))}})),
       btn('＋ Personnalisé',()=>prepare({doc:{name:'',items:[]}})),
       btn('🔒 Historique des vols',async()=>{
         const list=(await rpc('audit')),view=popup('🔒 Vols · registre du MJ');
         if(!list.length)view.body.append('Aucune tentative.');
         for(const t of list)view.body.append(n('p',new Date(t.date).toLocaleString('fr-FR')+' · '+report(t)));
       }));
     body.replaceChildren(tools,n('h3','Échoppes de la campagne'));
     for(const row of rows){
       const box=n('article'),label=n('div');
       label.append(n('strong',row.doc.name+' · '+row.doc.items.length+' articles'),n('small',row.doc.description));
       box.append(portrait(row.doc.portrait),label,btn('Modifier',()=>prepare(structuredClone(row))),
         btn('Dupliquer',()=>prepare({doc:{...structuredClone(row.doc),name:row.doc.name+' (copie)'}})),
         btn('Supprimer',async()=>{if(await confirmAction('Supprimer '+row.doc.name+' ?')){await rpc('remove',{id:row.id});await home();}}));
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
     btn('＋ Objet',()=>edit({icon:'📦',group:'Aventure',price:1,back:1,stock:null,level:1,spec:{category:'misc',name:'',damage_reduction:0,dodge_bonus:0,description:''}},add)));
     body.replaceChildren(image,name,file,desc,tools,list);body.scrollTop=0;
     function show(catalog){
       list.replaceChildren(n('h3',catalog?'Catalogue prédéfini':'Mon offre · '+doc.items.length));
       filters(list,catalog?Wares:doc.items,(i,k)=>{
         const row=card(i,n('small',i.price+' PO · reprise '+i.back+' · stock '+(i.stock??'∞')+' · niv. '+i.level));
         if(catalog)row.append(btn('Ajouter',b=>{doc.items.push(structuredClone(i));b.textContent='✓ Ajouter encore';}));
         else row.append(btn('Modifier',()=>edit(i,v=>{doc.items[k]=v;show(false);})),btn('Retirer',()=>{doc.items.splice(k,1);row.remove();}));
         return row;
       });
     }
     show(false);
   }
   try{await home();}catch(e){info.textContent=message(e);}
 }
 function report(t){
   return t.name+' → '+t.target+' · Vol à la tire · D100 '+t.die+' / '+t.threshold+' · '+
    (t.success?'Réussite':t.criticalFailure?'Échec critique':'Échec')+' · '+t.formula+(t.dice?' ('+t.dice.join(' + ')+')':' non lancé')+' · '+t.amount+' PO';
 }
 async function pocket(rpc,after){
   const {body,info}=popup('🗝 Vol à la tire');
   try{
     const data=await rpc('pocket'),v=data.value;
     const choice=select({chest:'Trésor commun',...Object.fromEntries(data.targets.map(t=>[t.id,t.name]))});
     const submit=btn('Confirmer la tentative',async()=>{
       const result=await rpc('steal',{target:choice.value});
       body.replaceChildren(n('p',result.message||report(result)));after();
     });
     body.append(n('p','Maîtrise · '+v+' % — '+(v>=90?'5D10':v>=80?'3D10':v>=60?'2D10':v>=40?'1D10':'1D6')+' PO · dés doublés sur un 01–05 réussi.'),
       n('strong',data.available?'Disponible · une fois par repos collectif':'Tentative utilisée jusqu’au prochain repos collectif'),
       n('p','Tout échec révèle ton identité et ta cible à la table.','risk'),n('label','Cible '),choice);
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
   async function sync(force=false){
     if(stopped)return;
     const ticket=++epoch;
     try{
       const p=await rpc('pulse');
       if(stopped||ticket!==epoch)return;
       if(lastGold!==undefined&&lastGold!==p.gold)refresh();
       lastGold=p.gold;
       if(!p.shop){
         if(shop)alertShop('Boutique fermée');
         toggle.hidden=win.hidden=true;shop=revision=data=null;
         heading.replaceChildren();votes.replaceChildren();items.replaceChildren();
       }else if(force||revision!==p.revision||shop!==p.shop){
         const next=await rpc('view',{shop:p.shop,cached:shop});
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
     }catch(e){if(!stopped)status.textContent=message(e);}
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
         return send(selling?'sell':pay.value,{item:i.id,sku:k,qty:count,unit},
           (selling?'Vendre ':'Acheter ')+count+' × '+i.spec.name+' pour '+unit*count+' PO'+(selling?'':' · '+pay.selectedOptions[0].text)+' ?');
       }));
       return row;
     });
     const search=items.querySelector('input'),filter=items.querySelector('select');
     search.value=q||'';filter.value=group||'';search.oninput();body.scrollTop=scroll;
   }
   return {sync,pocket:fn=>pocket(rpc,fn),stop(){stopped=true;clearTimeout(timer);notice.remove();frame.stop();}};
 }
 return {library,mount,report};
})();
