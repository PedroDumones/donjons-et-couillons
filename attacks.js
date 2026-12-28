// Le serveur fournit les choix autorisés et les montants proposés.
// Aucun résultat de dé ni identifiant d’attaquant joueur n’est fourni par le client.
window.BattleActions=(()=>{
  const n=(tag,cls='',text)=>dcNode(tag,cls,text);
  const skills={armed_combat:'Combat armé',unarmed_combat:'Combat mains nues',archery:'Tir à l’arc'};
  function button(label,fn) {
    const b=n('button','',label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function fold(parent,label,open=false) {
    const section=n('details','strike');
    section.append(n('summary','',label));
    section.open=open;
    parent.append(section);
    return section;
  }
  function field(parent,title,input) {
    const label=n('label','',title);
    label.append(input);
    parent.append(label);
    return input;
  }
  function number(parent,title,value,min=0,max=2147483647) {
    const input=field(parent,title,n('input'));
    Object.assign(input,{type:'number',min,max,required:true,value});
    return input;
  }
  function dice(d) {
    if (!d) return 'Sans dégâts';
    return (d.critical?'Coup critique · ':'')+(d.formula?d.formula+' · ':'')+(d.dice.length?'['+d.dice.join(', ')+'] ':'')+
      (d.bonus>0?'+'+d.bonus:d.bonus||'')+' = '+d.total+' bruts';
  }
  function verdict(r) {
    return 'D100 · '+r.die+' / '+r.threshold+' · '+(r.success?'réussite':'échec');
  }
  function mount(send,selected=new Set()) {
    function choose(body,state) {
      body.append(n('p','','Choisissez une arme équipée pour vos talents. Ce choix sera verrouillé en combat.'));
      for (const w of state.weapons||[]) {
        const b=button((w.chosen?'✓ ':'')+w.label+' · '+w.formula,()=>send('choose',{weapon:w.id}));
        b.setAttribute('aria-pressed',String(w.chosen));
        b.disabled=w.chosen;
        body.append(b);
      }
    }
    function rotation(box,w,enemies,e){
        if (w.rotation && enemies.length>1) {
          const area=fold(box,w.dawn?'Cercle de l’Aurore':'Spéciale · Rotation · '+w.label);
          area.append(n('small','','Ennemis au contact · un jet commun après accord du MJ'));
          const targets=enemies.map(enemy=>{
            const input=field(area,enemy.name,n('input'));
            Object.assign(input,{type:'checkbox',value:enemy.id,checked:selected.has(enemy.id)});
            input.dataset.target='enemy';
            return input;
          });
          const propose=button('Proposer la rotation',()=>send('rotate',{
            weapon:w.id,token:w.token,targets:targets.filter(i=>i.checked).map(i=>i.value)
          }));
          propose.disabled=true;
          area.onchange=()=>{propose.disabled=targets.filter(i=>i.checked).length<2;};
          area.firstElementChild.onclick=()=>{
            if (!area.open && !selected.size && area.isConnected) {
              const first=targets.find(input=>input.value===e.id);
              first.checked=true;
              first.dispatchEvent(new Event('change',{bubbles:true}));
            }
          };
          area.append(propose);
        }
    }
    function weapons(box,state,e) {
      if(state.animals?.length)box.append(n('strong','','Attaques personnelles'));
      for (const w of state.weapons||[]) {
        const b=button('Attaquer · '+w.label+' · '+w.formula,()=>send('strike',{enemy:e.id,weapon:w.id,token:w.token}));
        b.title=skills[w.skill];
        box.append(b);
        if(w.dawn)continue;
        if (w.passives?.length) box.append(n('small','',w.passives.join(' · ')+' · ('+w.formula+' + '+w.fixed+') × '+w.factor));
        if (w.chain) box.append(n('small','',w.chain+' · un supplément par touche initiale réussie et validée'));
        rotation(box,w,state.enemies,e);
        for (const m of w.modes||[]) {
          const label=m.hits?'Multiple · '+m.hits+' jets':'Puissante · × '+m.power;
          box.append(button(m.name+' · '+label,()=>send('strike',{enemy:e.id,weapon:w.id,mode:m.id})));
        }
      }
      if(state.animals?.length){
        box.append(n('strong','','Alliés déployés'));
        for(const pet of state.animals){
          box.append(button('Attaquer avec '+pet.name,()=>send('pet',{id:pet.id,enemy:e.id,token:state.petToken})));
        }
      }
    }
    function requests(body,state) {
      if (state.iron>0) body.append(n('small','','Corps de fer · '+state.iron+' usage restant'));
      for (const q of state.threats||[]) {
        body.append(button('Corps de fer · '+q.name,()=>send('iron',{id:q.id})));
      }
      for (const q of state.requests||[]) {
        const call=n('article','battle-card evade');
        call.setAttribute('role','status');
        call.append(n('strong','','Esquive demandée · '+q.name),
          button('Lancer mon Esquive',()=>send('dodge',{id:q.id})));
        body.append(call);
      }
      if (state.active && !state.weapons?.length) body.append(n('small','','Aucune attaque équipée. Le MJ peut en préparer une.'));
    }
    function monster(box,state,e) {
      const area=fold(box,'Attaquer');
      const form=n('form','battle-editor');
      const targets=[];
      for (const h of [...(state.heroes||[]),...(state.companions||[]),
        ...state.enemies.filter(v=>v.visible&&!v.removed&&v.id!==e.id)]) {
        const cb=n('input');
        cb.type='checkbox';
        cb.value=h.id;
        cb.dataset.target='hero';
        targets.push(field(form,h.owner?h.name+' · '+h.owner:h.name,cb));
      }
      const unavoidable=field(form,'Attaque inesquivable',n('input'));
      unavoidable.type='checkbox';unavoidable.dataset.draft='skip-'+e.id;
      const bonus=number(form,'Modificateur secret',0,-100,100);
      bonus.dataset.draft='bonus-'+e.id;
      const launch=n('button','','Lancer l’attaque');
      launch.disabled=true;
      form.onchange=()=>{launch.disabled=!targets.some(i=>i.checked);};
      form.onsubmit=event=>{
        event.preventDefault();
        send('monster',{enemy:e.id,unavoidable:unavoidable.checked,targets:targets.filter(i=>i.checked).map(i=>i.value),bonus:bonus.valueAsNumber});
        unavoidable.checked=false;
      };
      form.append(launch);
      area.append(form);
    }
    function prepare(body,state) {
      const area=fold(body,'Préparer une attaque personnalisée');
      const form=n('form','battle-editor');
      const hero=field(form,'Aventurier',n('select'));
      for (const h of state.heroes||[]) hero.add(new Option(h.name,h.id));
      const skill=field(form,'Compétence',n('select'));
      for (const [k,v] of Object.entries(skills)) skill.add(new Option(v,k));
      const link=field(form,'Association aux talents',n('select'));
      function updateLink() {
        link.replaceChildren(new Option('Aucune',''));
        const item=state.heroes?.find(h=>h.id===hero.value)?.designated;
        if (item?.skill===skill.value) link.add(new Option(item.label,item.id));
      }
      hero.onchange=skill.onchange=updateLink;
      updateLink();
      const label=field(form,'Nom de l’attaque',n('input'));
      label.maxLength=100;
      const formula=field(form,'Formule de dégâts',n('input'));
      formula.placeholder='1D6+1';
      label.required=formula.required=hero.required=true;
      form.onsubmit=event=>{
        event.preventDefault();
        send('prepare',{hero:hero.value,linked_weapon:link.value||null,skill:skill.value,label:label.value,formula:formula.value});
      };
      form.append(n('button','','Mettre à disposition'));
      area.append(form);
      for (const w of state.options||[]) {
        const name=state.heroes?.find(h=>h.id===w.hero)?.name;
        area.append(button('Retirer · '+name+' · '+w.label,()=>send('forget',{id:w.id})));
      }
    }
    function summary(parent,a,archive=false) {
      if (a.status==='selecting') {
        const area=fold(parent,(a.effects?.weapon===a.attacker?'Cercle de l’Aurore':'Rotation')+' · '+a.source_name+' · '+a.weapon,true);
        area.dataset.author=a.attacker;
        area.append(n('p','','Confirmer le contact avec '+a.targets.map(t=>t.name).join(', ')+' ?'));
        const ref={id:a.id,version:a.version};
        const skip=n('input');skip.type='checkbox';
        if(!archive)field(area,'Rotation inesquivable',skip);
        if (!archive) area.append(button('Valider les cibles et lancer',()=>send('approve',{...ref,unavoidable:skip.checked})),
          button('Refuser la rotation',()=>send('cancel',ref)));
        return;
      }
      const pending=a.status==='pending';
      const narrative=['peace','sweep'].includes(a.effects?.dawn);
      const waiting=a.targets.some(t=>t.dodge==='asked');
      const status={pending:waiting?'Esquive attendue':'À valider',miss:'Échec',resolved:'Résolue',cancelled:'Annulée'}[a.status];
      const area=fold(parent,status+' · '+(a.roll?.attack_label?a.roll.attack_label.replace(/^Nº \d+ · /,'')+' · ':'')+a.source_name+' → '+a.targets.map(t=>t.name).join(', '),pending);
      area.classList.add(a.status);
      if(a.attacker)area.dataset.author=a.attacker;
      const command=(key,data={})=>send(key,{id:a.id,version:a.version,...data});
      function reroll(host,r,original,target) {
        if (archive || !r || (!pending && a.status!=='miss')) return;
        if (!original) host.append(button('Relancer',()=>command('retry',{target})));
        else if (r.original) host.append(button('Retenir le jet initial',()=>command('restore',{target})));
      }
      if (!a.roll?.die) {
        area.append(n('p','',a.reason||'Sans jet'));
        return;
      }
      area.append(n('p','', (a.weapon||'Attaque ennemie')+' · '+verdict(a.roll)),
        n('p','',(a.dice?.formula?'':a.formula+' · ')+dice(a.dice)));
      if (a.effects?.passives) area.append(n('small','',[a.effects.name,...a.effects.passives].filter(Boolean).join(' · ')));
      if (!a.attacker) area.append(n('small','','Modificateur secret · '+a.roll.bonus));
      if (a.original) area.append(n('small','','Autre jet · '+verdict(a.original.roll)+' · '+dice(a.original.dice)));
      if (a.reason) area.append(n('p','',a.reason));
      if (a.attacker) reroll(area,a.roll,a.original);
      const inputs=new Map();
      for (const t of a.targets) {
        const line=n('article','battle-card');
        if(!a.attacker)line.dataset.author=t.target;
        const dodge={none:'',asked:'Esquive demandée',passed:'Esquive réussie',failed:'Esquive échouée',
          waived:'Sans esquive',cancelled:'Dégâts annulés'}[t.dodge];
        line.append(n('strong','',t.name),n('small','',t.iron?'Corps de fer · protégé':dodge));
        if (t.roll) line.append(n('small','',verdict(t.roll)));
        if (t.original) line.append(n('small','','Autre jet · '+verdict(t.original)));
        if (a.dice) line.append(n('small','',a.dice.total+' bruts · RD '+t.reduction+' · '+t.proposed+' nets proposés'));
        if (t.applied!=null) line.append(n('p','',(t.final==null?'Annulé':'Validé · '+t.final)+' · PV perdus '+t.applied));
        if (pending && !archive && !t.iron && t.dodge!=='cancelled') {
          const tools=n('div','battle-tools');
          const act=(label,key)=>tools.append(button(label,()=>command(key,{target:t.target})));
          if (t.dodge==='none') act('Autoriser l’esquive','ask');
          if (t.dodge==='asked') {
            if (a.attacker) act('Lancer l’esquive secrète','evade');
            act('Accorder l’esquive','avoid');
            act('Sans esquive','waive');
          }
          if (!a.attacker&&!t.roll?.pet&&!t.roll?.npc) reroll(tools,t.roll,t.original,t.target);
          act('Annuler cette cible','exclude');
          line.append(tools);
          if (!narrative&&!['asked','passed'].includes(t.dodge)) {
            const final=number(line,'Dégâts finaux',t.proposed);
            final.dataset.draft=[a.id,t.target,t.proposed,t.dodge].join('/');
            inputs.set(t.target,final);
          }
        }
        area.append(line);
      }
      if (pending && !archive) {
        const tools=n('div','battle-tools');
        const validate=button(narrative?'Valider l’effet narratif':'Valider les dégâts',()=>{
          const values={};
          for (const [id,input] of inputs) {
            if (!input.reportValidity()) return;
            values[id]=input.valueAsNumber;
          }
          command('validate',{values});
        });
        validate.disabled=waiting;
        tools.append(validate,button('Annuler l’attaque',()=>command('cancel')));
        area.append(tools);
      }
    }
    function manage(body,state,onHistory) {
      // Garder les nœuds inchangés, notamment le formulaire en cours de saisie.
      const list=state.attacks||[];
      const current=new Map([...body.children].map(node=>[node.dataset.key,node]));
      const active=document.activeElement;
      const desired=[];
      function retain(key,signature,create) {
        const old=current.get(key);
        current.delete(key);
        if (old && old.signature===signature) { desired.push(old); return; }
        const fragment=document.createDocumentFragment();
        create(fragment);
        const row=fragment.firstChild;
        row.dataset.key=key;
        row.signature=signature;
        if (old) {
          if (old.tagName==='DETAILS') row.open=old.open;
          const fields=[...row.querySelectorAll('input,select')];
          old.querySelectorAll('input,select').forEach((input,i)=>{
            const match=input.dataset.draft?fields.find(f=>f.dataset.draft===input.dataset.draft):fields[i];
            if (!match || match.type!==input.type) return;
            if (match.tagName==='SELECT' && ![...match.options].some(o=>o.value===input.value)) return;
            match.value=input.value;
            if (match.tagName==='SELECT') match.onchange?.();
            if (active===input) row.focusField=match;
          });
          old.replaceWith(row);
        }
        desired.push(row);
      }
      const finished=list.filter(a=>['resolved','cancelled'].includes(a.status));
      // Les échecs restent accessibles pour une éventuelle relance.
      for (const status of [['pending','selecting'],['miss']]) {
        for (const a of list.filter(a=>status.includes(a.status)))
          retain(a.id,JSON.stringify(a),root=>summary(root,a));
      }
      retain('prepare',JSON.stringify([state.heroes,state.options]),root=>prepare(root,state));
      if (!list.length) retain('none','',root=>root.append(n('small','','Aucune attaque pour le moment.')));
      if (finished.length) retain('history',JSON.stringify(finished),root=>{
        const archive=n('details','action-history');
        archive.append(n('summary','','Historique · '+finished.length));
        // Éviter la reconstruction de toutes les cartes résolues à chaque validation.
        archive.ontoggle=()=>{
          if(!archive.open || !archive.isConnected)return;
          archive.ontoggle=null;
          history(archive,finished);
          onHistory?.();
        };
        root.append(archive);
      });
      for (const obsolete of current.values()) obsolete.remove();
      desired.forEach((row,i)=>{
        if (body.children[i]!==row) body.insertBefore(row,body.children[i]||null);
        row.focusField?.focus({preventScroll:true});
        delete row.focusField;
      });
    }
    function history(body,rows=[]) {
      for (const a of rows) summary(body,a,true);
    }
    return {choose,rotation,weapons,requests,monster,manage,history};
  }
  return {mount};
})();
