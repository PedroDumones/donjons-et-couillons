window.Modules=(()=>{
  const el=(tag,text,cls)=>dcNode(tag,cls,text);
  const name=h=>[h.first_name,h.last_name].filter(Boolean).join(' ');
  function button(text,run){
    const b=el('button',text);
    b.type='button';
    b.onclick=async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{await run();}
      catch(e){(b.closest('dialog')?.querySelector('[role=status]')||document.getElementById('dashboardStatus')).textContent=e.message;}
      finally{b.disabled=false;}
    };
    return b;
  }
  async function get(query){
    const {data,error}=await query;
    if(error)throw error;
    return data;
  }
  function page(title){
    const dlg=el('dialog',null,'codex-page'),header=el('header'),body=el('section'),status=el('p');
    status.setAttribute('role','status');
    header.append(el('h2',title),button('Fermer',()=>dlg.close()));
    dlg.append(header,status,body);
    document.getElementById('campaignDashboard').append(dlg);
    dlg.onclose=()=>dlg.remove();
    dlg.showModal();
    return {dlg,body,header,status};
  }
  function fold(host,title,text){
    const d=el('details');
    d.append(el('summary',title));
    if(text)d.append(el('p',text));
    host.append(d);
    return d;
  }
  async function company(cid,mj){
    const {body,header,dlg}=page('Ma compagnie');
    let revision=0;
    async function read(args={}){
      const ticket=++revision;
      const rows=await get(db.rpc('company_profiles',{cid,...args}));
      if(ticket!==revision||!dlg.open)return;
      body.replaceChildren();
      if(!rows.length)body.append(el('p','Aucun profil partagé.'));
      for(const h of rows){
        const d=fold(body,name(h)+(mj?(h.shared?' · partagé':' · privé'):''));
        if(mj)d.append(button(h.shared?'Rendre privé':'Partager ce profil',()=>read({target:h.id,visible:!h.shared})));
        const portrait=el('div'),meters=el('div',null,'hero-vitals');
        d.append(portrait,meters);
        CharacterPortrait.mount(db,h,portrait,false);
        TableView.updateMeters(meters,h);
        const items=h.worn.map((i,id)=>({...i,id})),gear=h.worn.map(({slot},inventory_id)=>({slot,inventory_id}));
        const {attributes,rd,dodge}=CharacterSheet.stats(items,gear,h.skills);
        d.append(TableView.defenses(rd,dodge));
        const stats=fold(d,'Caractéristiques et compétences');
        for(const [k,[,label]] of Object.entries(attributes))stats.append(el('b',label+' · '+h.attributes[k]));
        for(const s of h.skills)stats.append(el('div',s.skill_name+' · '+s.value+' %'));
        const talents=fold(d,'Talents');
        for(const t of h.talents)fold(talents,t.name,t.description);
        Inventory.equipment(fold(d,'Équipement porté').appendChild(el('div')),{items,gear});
      }
    }
    header.prepend(button('Actualiser',()=>read()));
    await read();
  }
  async function talents(h){
    const [skills,all,owned]=await Promise.all([
      get(db.from('character_skills').select('skill_key,skill_name,value').eq('character_id',h.id).order('skill_name')),
      get(db.from('talent_catalog').select('id,skill_key,name,description,threshold').order('threshold')),
      get(db.from('character_talents').select('talent_id').eq('character_id',h.id).eq('active',true))
    ]);
    const {body}=page('Mes talents');
    for(const s of skills){
      const group=fold(body,s.skill_name+' · '+s.value+' %');
      const list=all.filter(t=>t.skill_key===s.skill_key);
      if(!list.length)group.append(el('p','Aucun talent au catalogue.'));
      for(const t of list){
        const active=owned.some(a=>a.talent_id===t.id);
        fold(group,(active?'✓ Acquis':'🔒 Verrouillé')+' · '+t.threshold+' % · '+t.name,t.description).className=active?'earned':'locked';
      }
    }
  }
  async function launch(title,cid,mj){
    if(title==='Ma compagnie')return company(cid,mj);
    const h=await get(db.from('characters').select('id,first_name,last_name').eq('campaign_id',cid).eq('user_id',campaignUser.id).eq('status','active').maybeSingle());
    if(!h)throw Error('Finalisez votre personnage pour ouvrir ce module.');
    if(title==='Mon inventaire')return Inventory.open(document.getElementById('campaignDashboard'),h,()=>{},false);
    if(title==='Mes talents')return talents(h);
    return library(cid,h);
  }
  return {launch,button,get,fold,page};
})();
