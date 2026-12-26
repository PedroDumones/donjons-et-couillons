// Le serveur filtre les soldes, objets et opérations avant leur envoi.
window.Economy=(()=>{
  const el=(tag,text)=>dcNode(tag,'',text);
  const rpc=async(campaign,action='read',args={})=>{
    const {data,error}=await db.rpc('economy_action',{p_campaign:campaign,p_action:action,p_data:args})
      .abortSignal(AbortSignal.timeout(15000));
    if(error)throw error;
    return data;
  };
  function button(label,fn){
    const b=el('button',label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  async function summary(id,node){
    try{node.textContent=(await rpc(id,'read',{summary:true})).balance+' PO';}
    catch{node.textContent='—';}
  }
  // Seul le libellé déjà autorisé est disponible. Garder l’original, y compris pour les anciens formats.
  function transaction(row,owners,master){
    const mj=row.label.startsWith('Correction MJ · ');
    const text=row.label.replace(/^Correction MJ · /,'');
    let who=row.shared?'Trésor commun':'Bourse',kind=text,amount='',item=false,m;
    const people=[];
    if((m=text.match(/^(.+?) → (.+?) · (.+)$/))){
      const [,from,to,value]=m;
      people.push(from,to);
      who=from+' → '+to;
      item=!/^\d+ PO$/.test(value);
      kind=item?'Transfert d’objet':'Don';
      amount=item?'📦 × '+(value.match(/ × (\d+)$/)?.[1]||'—'):
        (!master&&owners.some(h=>h.name===to)?'+':'−')+value;
    }else if((m=text.match(/^(.+) (dépose dans le trésor|retire du trésor) · (\d+ PO)$/))){
      people.push(who=m[1]);
      const deposit=m[2].startsWith('dépose');
      kind=deposit?'Dépôt au trésor':'Retrait du trésor';
      amount=(deposit?'+':'−')+m[3];
    }else if((m=text.match(/^(.+) · (ajout|retrait) personnel ([+−]\d+ PO)$/))){
      people.push(who=m[1]);
      kind=m[2]==='ajout'?'Ajout personnel':'Retrait personnel';
      amount=m[3];
    }else if((m=text.match(/^(Trésor|Retrait du trésor) ([+−]\d+ PO)$/))){
      kind=m[1]==='Trésor'?'Ajout':'Retrait';
      amount=m[2];
    }else if((m=text.match(/^(.+) (vend|achète) (\d+ × .+) pour (\d+ PO)( avec le trésor commun)?\.?$/))){
      people.push(who=m[1]);
      kind=(m[2]==='vend'?'Vente':'Achat')+' · '+m[3];
      amount=(m[2]==='vend'?'+':'−')+m[4];
    }
    const line=el('details'),summary=el('summary'),date=new Date(row.date);
    const privacy=el('span',row.shared?'👥':'🔒');
    privacy.title=row.shared?'Trésor commun':'Bourse personnelle';
    const value=el('b',amount);
    if(amount&&!item)value.className=amount.startsWith('+')?'income':'expense';
    summary.append(privacy,el('time',date.toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})),
      el('span',who),el('span',kind),value);
    const detail=el('div');
    detail.append(el('strong',date.toLocaleString('fr-FR')+' · '+privacy.title));
    if(mj||people.length)detail.append(el('div','Auteur · '+(mj?'MJ':people[0])+(people.length>1?' · Destinataire · '+people[1]:'')));
    detail.append(el('div',row.label));
    line.append(summary,detail);
    return {line,people,shared:row.shared};
  }
  function open(host,campaign,changed,initialOperation,trade){
    const dlg=el('dialog'),head=el('header'),info=el('p'),box=el('section'),history=el('section');
    dlg.className='inventory-dialog economy';
    dlg.setAttribute('aria-label','Bourse et trésor');
    info.setAttribute('role','status');
    const close=button('Fermer',()=>dlg.close()),reload=button('Actualiser',()=>load());
    head.append(el('strong','Bourse et trésor'),reload,close);
    const panel=el('details'),filters=el('div'),scope=el('select'),hero=el('select');
    panel.className='larcins';
    panel.hidden=true;
    panel.append(el('summary','✋ Larcins'));
    panel.ontoggle=async()=>{
      if(!panel.open||panel.querySelector('button:disabled'))return;
      const body=el('div'),status=el('p'),wrap=el('div');
      wrap.className='trade';
      status.setAttribute('role','status');
      wrap.append(status,body);
      panel.replaceChildren(panel.firstChild,wrap);
      if(data.master){
        try{await Trade.audit(campaign,body);}catch(e){status.textContent=e.message;}
      }else if(trade)await trade.pocket(()=>{load();changed?.();},{body,info:status});
      else body.textContent='Rejoignez une session pour tenter un vol à la tire.';
    };
    filters.className='ledger-filters';
    history.className='ledger';
    scope.setAttribute('aria-label','Transactions');
    hero.setAttribute('aria-label','Filtrer par aventurier');
    for(const [id,title] of Object.entries({all:'Tout',private:'Bourse personnelle',shared:'Trésor commun'}))scope.add(new Option(title,id));
    filters.append(el('h3','Registre des transactions'),scope,hero);
    filters.hidden=true;
    const entries=[],empty=el('p','Aucune transaction dans les lignes chargées.');
    function filter(){
      let visible=0;
      for(const entry of entries){
        entry.line.hidden=(scope.value!=='all'&&entry.shared!==(scope.value==='shared'))||
          (data.master&&!!hero.value&&!entry.people.includes(hero.value));
        if(!entry.line.hidden)visible++;
      }
      empty.hidden=visible>0;
    }
    scope.onchange=hero.onchange=filter;
    dlg.append(head,info,box,panel,filters,history);
    host.append(dlg);
    dlg.showModal();
    let data,selected,busy=false;
    dlg.oncancel=e=>{if(busy)e.preventDefault();};
    dlg.onclose=()=>{dlg.remove();if(host.isConnected)changed?.();};
    function lock(value){
      busy=panel.inert=box.inert=history.inert=reload.disabled=close.disabled=value;
    }
    function appendHistory(rows){
      const owners=data.heroes.filter(h=>h.items);
      for(const row of rows){
        const entry=transaction(row,owners,data.master);
        entries.push(entry);
        history.append(entry.line);
      }
      filter();
      if(rows.length===30){
        const more=button('Plus anciennes',async()=>{
          if(busy)return;
          lock(true);
          try{
            const next=await rpc(campaign,'read',{before:rows.at(-1).cursor});
            more.remove();
            appendHistory(next.history);
          }catch(e){info.textContent=e.message;}
          finally{lock(false);}
        });
        history.append(more);
      }
    }
    async function load(action,args){
      if(busy)return;
      lock(true);
      info.textContent='Chargement…';
      let message='';
      try{
        if(action)message=(await rpc(campaign,action,args)).message;
        data=await rpc(campaign);
        if(!dlg.isConnected)return;
        draw();
        entries.length=0;
        history.replaceChildren(empty);
        filters.hidden=panel.hidden=false;
        hero.hidden=!data.master;
        const previous=hero.value;
        hero.replaceChildren(new Option('Tous les aventuriers',''));
        if(data.master)for(const h of data.heroes)hero.add(new Option(h.name,h.name));
        hero.value=previous;
        if(hero.selectedIndex<0)hero.selectedIndex=0;
        appendHistory(data.history);
        info.textContent=message;
        dlg.scrollTop=0;
      }catch(e){
        // Ne pas renouveler un reçu après un délai réseau incertain.
        box.replaceChildren();
        info.textContent=(message||e.message||'Réponse incertaine')+' · Actualisez et vérifiez l’historique.';
      }finally{lock(false);}
    }
    function draw(){
      box.replaceChildren();
      const owners=data.heroes.filter(h=>h.items);
      const form=el('form'),areas=el('div'),heading=el('strong');
      areas.className='purse-areas';
      function card(title,privacy,level){
        const area=el('section'),art=el('div'),balance=el('b');
        art.innerHTML=treasureArt(level);
        area.append(el('strong',title),el('small',privacy),art,balance);
        areas.append(area);
        return {area,balance};
      }
      const personal=card('Bourse personnelle','🔒 Privé',3);
      const chest=card('Trésor commun','👥 Partagé',6);
      const gold=value=>Number(value).toLocaleString('fr-FR')+' PO';
      chest.balance.textContent=gold(data.balance);
      const source=el('select');
      source.setAttribute('aria-label','Aventurier concerné');
      for(const h of owners)source.add(new Option(h.name,h.key));
      if(owners.some(h=>h.key===selected))source.value=selected;
      if(data.master&&owners.length)personal.area.append(source);
      form.hidden=true;
      form.append(heading);
      box.append(areas,form);
      function field(title,tag='select'){
        const label=el('label',title),control=el(tag);
        control.required=true;
        label.append(control);
        form.append(label);
        return control;
      }
      const target=field('Destinataire'),
        item=field('Objet déséquipé'),detail=el('small');
      form.append(detail);
      const amount=field('Montant en PO','input'),submit=el('button','Valider');
      submit.type='button';
      amount.type='number';amount.min=1;amount.step=1;amount.max=2147483647;
      form.append(submit,button('Annuler',()=>openOperation('')));
      const ops=owners.length?{give:'Donner des PO',item:'Transférer un objet',deposit:'Déposer dans le trésor',withdraw:'Retirer des PO'}:{};
      if(data.master){
        if(owners.length)Object.assign(ops,{add:'Ajouter des PO personnels',subtract:'Retirer des PO personnels'});
        Object.assign(ops,{credit:'Ajouter au trésor',debit:'Retirer du trésor'});
      }
      const menus=[];
      function menu(area,ids){
        const select=el('select');
        select.setAttribute('aria-label','Actions · '+area.firstChild.textContent);
        select.add(new Option('Actions',''));
        for(const id of ids)if(ops[id])select.add(new Option(area===chest.area&&id==='deposit'?'Déposer des PO':ops[id],id));
        select.disabled=select.length===1;
        select.onchange=()=>openOperation(select.value,select);
        menus.push(select);
        area.append(select);
      }
      menu(personal.area,['give','item','deposit','add','subtract']);
      menu(chest.area,['deposit','withdraw','credit','debit']);
      let operation='';
      const owner=()=>owners.find(h=>h.key===source.value);
      function visible(input,on){
        input.disabled=input.parentNode.hidden=!on;
      }
      function describe(){
        const selected=owner()?.items.find(x=>x.id===item.value);
        detail.textContent=selected?CharacterSheet.stats([],[],[]).effects(selected):'';
        amount.max=selected?.quantity??2147483647;
      }
      function update(){
        selected=source.value;
        personal.balance.textContent=owner()?gold(owner().gold):'—';
        const op=operation,transfer=op==='item'||op==='give';
        visible(target,transfer);
        visible(item,op==='item');
        target.replaceChildren();
        item.replaceChildren();
        if(transfer)for(const h of data.heroes)if(h.key!==source.value)target.add(new Option(h.name,h.key));
        if(op==='item')for(const i of owner().items)item.add(new Option(i.name+' × '+i.quantity,i.id));
        amount.parentNode.firstChild.textContent=op==='item'?'Quantité':'Montant en PO';
        amount.value='';
        describe();
        submit.disabled=false;
        if(transfer&&!target.length){detail.textContent='Aucun compagnon disponible.';submit.disabled=true;}
        else if(op==='item'&&!item.length){detail.textContent='Aucun objet disponible. Déséquipez-le dans le sac.';submit.disabled=true;}
        submit.textContent=data.master?'Enregistrer la correction':ops[op];
      }
      function openOperation(id,menu){
        operation=id;
        for(const select of menus)if(select!==menu)select.value='';
        form.hidden=!id;
        heading.textContent=ops[id]||'';
        update();
        if(id)amount.focus();
      }
      dlg.syncTrade=p=>{
        if(!data.master&&owner()){
          owner().gold=p.gold;
          personal.balance.textContent=gold(p.gold);
        }
        data.balance=p.balance;
        chest.balance.textContent=gold(p.balance);
      };
      source.onchange=update;
      item.onchange=describe;
      submit.onclick=e=>{
        e.preventDefault();
        if(busy||submit.disabled||!form.reportValidity())return;
        if(!operation)return;
        load(operation,{request:crypto.randomUUID(),version:data.version,source:source.value,
          revision:owner()?.revision,target:target.value,item:item.value,amount:amount.valueAsNumber});
      };
      form.onsubmit=e=>{e.preventDefault();submit.click();};
      update();
      if(initialOperation && ops[initialOperation])openOperation(initialOperation);
      initialOperation=null;
    }
    load();
  }
  const tiers=[0,1,10,50,100,250,500,1000,2500,5000,10000];
  // Illustration locale. Seules les coordonnées calculées entrent dans le SVG.
  function treasureArt(level){
    let art='<ellipse cx="50" cy="55" rx="43" ry="5" fill="#100805" opacity=".7"/>';
    const stack=(x,y,n)=>{
      for(let i=0;i<n;i++,y-=3) art+=`<ellipse cx="${x}" cy="${y}" rx="7" ry="3" fill="#ae5912" stroke="#57280c"/>
        <ellipse cx="${x}" cy="${y-1.6}" rx="6.8" ry="2.6" fill="#ffca42" stroke="#ffed95" stroke-width=".8"/>
        <path d="M${x-4} ${y-2}h6" stroke="#d88a19"/>`;
    };
    if(level<5){
      art+=`<g transform="translate(${level<2?50:40} 54) scale(${[.78,.52,.78,1,1.2][level]} ${level ? .95 : .36})">
        <path d="M-8-30L-14-43L-4-40L2-45L13-42L8-30Q37 2 0 0Q-36 1-8-30Z" fill="#783a1d" stroke="#e1a15a" stroke-width="2"/>
        <path d="M-8-26Q-24-5-5-4L-1-25L-8-10Z" fill="#ba6732"/>
        <path d="M7-26Q27-3 0-3L6-8Z" fill="#411e12"/>
        <path d="M-10-30H10M-10-27H10Q20-34 16-23L21-15" stroke="#ffcc68" stroke-width="2.6" fill="none"/></g>`;
      if(level)stack(level===1?60:63,53,[0,1,2,5,8][level]);
      if(level>=3)stack(22,54,level===3?1:4);
    }else{
      if(level<9){
        art+='<path d="M21 32V16Q21 5 31 5H69Q79 5 79 16V32Z" fill="#59261a" stroke="#e8aa45" stroke-width="3"/><path d="M26 26V14H74V26" fill="#250f0b"/>';
        for(let i=0;i<5;i++) stack(26+i*12,32,level-4+[0,1,2,1,0][i]);
        art+='<path d="M20 31H80L77 53H23Z" fill="#863918" stroke="#ffcf66" stroke-width="3"/><path d="M31 32V52M69 32V52" stroke="#e5a436" stroke-width="5"/><path d="M44 31H56V42L50 46L44 42Z" fill="#ffd165"/><circle cx="50" cy="37" r="2" fill="#4a2410"/>';
      }
      if(level>=6)stack(84,54,level===6?3:7);
      if(level>=7)stack(15,54,level===7?4:9);
      if(level>=8){
        const heights=level===8?[1,2,3,1,2,4,2]:level===9?[4,6,9,10,7,5,4]:[5,9,12,16,12,9,5];
        heights.forEach((h,i)=>stack(11+i*13,55,h));
        [1,3,2,4,2,1].forEach((h,i)=>stack(18+i*13,57,h));
      }
      if(level===10)art+='<path d="M44 13L39 2L47 6L50 0L54 6L61 2L57 13Z" fill="#ffd65d" stroke="#c07717"/><circle cx="50" cy="9" r="2" fill="#b0201c"/>';
    }
    if(level>=4)art+='<path d="M82 4l2 8 6 2-6 2-2 8-2-8-6-2 6-2ZM13 18l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" fill="#fff4b6"/>';
    return '<svg aria-hidden="true" viewBox="0 0 100 62">'+art+'</svg>';
  }
  function personalGold(balance){
    const node=el('div');
    node.className='personal-gold';
    const level=tiers.findLastIndex(min=>balance>=min);
    node.dataset.tier=tiers[level];
    node.innerHTML=treasureArt(level);
    node.append(el('span','Bourse personnelle'),el('b',Number(balance).toLocaleString('fr-FR')+' PO'));
    return node;
  }
  function treasure(){
    const node=el('div');
    node.className='shared-treasure';
    node.append(el('div'),el('div','Trésor commun'));
    node.lastChild.append(el('strong','—'));
    let last,version=0;
    node.update=async (id,summary)=>{
      const ticket=++version;
      try{
        const {balance}=summary||await rpc(id,'read',{summary:true});
        if(ticket!==version)return;
        const level=tiers.findLastIndex(min=>balance>=min);
        if(last!==level)node.firstChild.innerHTML=treasureArt(level);
        last=level;
        node.dataset.tier=tiers[level];
        node.querySelector('strong').textContent=Number(balance).toLocaleString('fr-FR')+' PO';
      }catch{
        if(ticket!==version)return;
        last=undefined;
        node.firstChild.replaceChildren();
        node.querySelector('strong').textContent='—';
      }
    };
    return node;
  }
  return {open,summary,treasure,personalGold};
})();
