// DONJONS & COUILLONS — Tableau de bord v29g
let activeCampaign = null;
let dashboardRequest = 0;
let detailVitals,cancelSummary,portalPowers;
function sheetPowers(c){
    return activeCampaign?.id===c.campaign_id ? portalPowers?.find(h=>h.id===c.id) : null;
}
function stopDetail(){
    detailVitals?.stop();
    detailVitals=null;
}
async function openCampaign(campaignId) {
    if(activeCampaign)closeCampaign();
    const request = ++dashboardRequest;
    const {data: campaign,error} = await db.from('campaigns').select('id,name,description,owner_id,created_at').eq('id',campaignId).single();
    if(request !== dashboardRequest) return;
    if(error){campaignStatus(error.message,'error');return;}
    activeCampaign=campaign;
    window.SessionNetwork?.portal?.();
    const isOwner=campaign.owner_id===campaignUser.id && campaignProfile.role==='mj';
    document.getElementById('campaignDashboard')?.remove();
    const dashboard=document.createElement('section');
    dashboard.id='campaignDashboard';
    dashboard.innerHTML=`<div class="dashboard-header"><button id="backToCampaigns">← Mes campagnes</button><div class="dashboard-emblem">🏰</div><h2 id="dashboardTitle"></h2><p id="dashboardSubtitle" class="subtitle"></p><p id="dashboardDescription"></p></div><div id="dashboardHome"><div class="dashboard-stats"><div class="dashboard-stat"><strong id="memberCount">...</strong><span>Joueurs</span></div><div class="dashboard-stat"><strong id="dashboardCharacterCount">—</strong><span>Personnages</span></div><div class="dashboard-stat"><strong id="sharedGold">—</strong><span>Or commun</span></div></div><div class="dashboard-panel"><h3 class="company-title">👥 La compagnie</h3><div id="dashboardMembers">Chargement...</div></div><h3>Espace de jeu</h3><div id="dashboardModules" class="dashboard-grid"></div></div><div id="dashboardDetail" hidden></div><p id="dashboardStatus" role="status"></p>`;
    document.getElementById('logoutButton').before(dashboard);
    document.getElementById('dashboardTitle').textContent=campaign.name;
    document.getElementById('dashboardDescription').textContent=campaign.description;
    document.getElementById('dashboardSubtitle').textContent=isOwner?'Quartier général du Maître du Jeu':'Votre aventure commence ici.';
    document.getElementById('campaignPortal').classList.add('hidden');
    document.querySelector('.container').classList.add('dashboard-mode');
    document.getElementById('backToCampaigns').addEventListener('click',closeCampaign);
    HeroColors.mount(campaign.id,dashboard.querySelector('#dashboardHome'),isOwner);
    const result=readPortal(campaign.id,dashboard);
    renderDashboardModules(isOwner,result);
    GameTable.mount(dashboard,campaign,isOwner);
    if(isOwner) dashboard.querySelector("#dashboardHome").append(campaignRemoval(campaign));
    await loadDashboardMembers(campaign.id,result);
    if(dashboard.isConnected) window.scrollTo(0,0);
}
async function readPortal(cid,host){
    let failures=0;
    while(host.isConnected && activeCampaign?.id===cid){
        const q=db.rpc('portal_summary65',{cid});
        const result=await (q.abortSignal?.(AbortSignal.timeout(12000))||q);
        if(!result.error || !host.isConnected || !(result.status===0 || result.status>=500 || result.status===429 || result.error.code==='57014'))return result;
        const ms=Math.min(30000,2000*2**Math.min(5,failures++)*(.85+.3*Math.random()));
        await new Promise(resolve=>{
            const timer=setTimeout(resolve,ms);
            cancelSummary=()=>{clearTimeout(timer);resolve()};
        });
        if(!host.isConnected)return {};
        cancelSummary=null;
    }
    return {};
}
function closeCampaign(){
    portalPowers=null;
    ++dashboardRequest;
    activeCampaign=null;
    cancelSummary?.();cancelSummary=null;
    stopDetail();
    GameTable.stop();
    HeroColors.stop();
    window.SessionNetwork?.closePortal?.();
    window.CharacterPortrait?.cache?.clear();
    const decision=document.getElementById('decisionText');
    if(decision)decision.textContent='';
    for(const dlg of document.querySelectorAll('dialog')){
        if(dlg.open)dlg.close();
        if(dlg.id!=='decision')dlg.remove();
    }
    document.getElementById('campaignDashboard')?.remove();
    document.getElementById('campaignPortal')?.classList.remove('hidden');
    document.querySelector('.container')?.classList.remove('dashboard-mode');
}
async function loadDashboardMembers(campaignId,summary=db.rpc("portal_summary65",{cid:campaignId})){
    const list=document.getElementById('dashboardMembers');
    // Pas de registre des transactions ni de contenu des sacs.
    const [members,party,funds]=await Promise.all([
        db.rpc('get_campaign_members',{cid:campaignId}).select('joined_at'),
        summary,
        db.rpc('economy_action',{p_campaign:campaignId,p_action:'read',p_data:{summary:true}})
    ]);
    if(!list?.isConnected || activeCampaign?.id!==campaignId)return;
    if(members.error || party.error || !Array.isArray(party.data?.heroes)){
        list.textContent='Liste de la compagnie indisponible.';
        return;
    }
    const names=party.data.heroes.map(hero=>hero.name.trim() || 'Personnage sans nom');
    if(!funds.error)document.getElementById('sharedGold').textContent=funds.data.balance+' PO';
    document.getElementById('memberCount').textContent=members.data.length;
    document.getElementById("dashboardCharacterCount").textContent=names.length;
    list.replaceChildren();
    if(!members.data.length){list.textContent='Aucun joueur dans la compagnie.';return;}
    if(!names.length){list.textContent="Aucun personnage finalisé.";return;}
    const gallery=dcNode('div','company-gallery');
    const frames=names.map(name=>{
        const card=dcNode('figure');
        const frame=dcNode('div','company-face','👤');
        frame.setAttribute('aria-hidden','true');
        card.append(frame,dcNode('figcaption','',name));
        gallery.append(card);
        return frame;
    });
    list.append(gallery);
    // Le résumé public ne contient que les noms. Respecter les lignes visibles par RLS.
    try{
        const {data}=await db.from('characters').select('id,first_name,last_name,portrait_url')
            .eq('campaign_id',campaignId).eq('status','active').order('first_name').order('id');
        if(!data?.length||!gallery.isConnected||activeCampaign?.id!==campaignId)return;
        const labels=data.map(c=>[c.first_name,c.last_name].filter(v=>v!=null).join(' ').trim()||'Personnage sans nom');
        const sameOrder=labels.length===names.length&&labels.every((label,i)=>label===names[i]);
        const paths=names.map((name,i)=>{
            // Ne pas attribuer une image au mauvais homonyme sur une liste partielle.
            if(!sameOrder&&(names.indexOf(name)!==names.lastIndexOf(name)||labels.indexOf(name)!==labels.lastIndexOf(name)))return;
            const c=data[sameOrder?i:labels.indexOf(name)];
            if(c?.portrait_url?.startsWith(c.id+'/'))return c.portrait_url;
        });
        const urls=CharacterPortrait.signedGroup(db,campaignId,paths.filter(Boolean));
        paths.forEach((path,i)=>{
            if(!path)return;
            urls.get(path).then(({data})=>{
                if(!data?.signedUrl||!gallery.isConnected)return;
                const img=new Image();
                img.alt='';
                img.onload=()=>frames[i].replaceChildren(img);
                img.src=data.signedUrl;
            }).catch(()=>{}); // Conserver la silhouette si la signature échoue.
        });
    }catch{ /* La galerie reste lisible hors connexion. */ }
}
function renderDashboardModules(isOwner,summary){
    function deferred(button,pack,open){
        button.onclick=async()=>{
            if(button.disabled)return;
            button.disabled=true;
            try{
                await loadAssets(pack);
                if(button.isConnected)open();
            }catch(e){if(button.isConnected)document.getElementById('dashboardStatus').textContent=e.message;}
            finally{button.disabled=false;}
        };
    }
    const modules=isOwner?[["👥","Personnages"],["🛡️","Ma compagnie"],["⚔️","Bibliothèque de personnages"],["📋","Approbations MJ"],["⚙️","Paramètres"]]:[["👤","Mon personnage"],["🏅","Mes talents"],["🔮","Mon grimoire"],["🎒","Mon inventaire"],["📔","Journal de bord"],["👥","Ma compagnie"]];
    const grid=document.getElementById('dashboardModules');grid.replaceChildren();
    if(isOwner){
        const merchants=dcNode('button','dashboard-tile');
        merchants.append(dcNode('span','tile-icon stall-icon',''),dcNode('strong','','Marchands'),dcNode('small','','Échoppes et registre privé'));
        merchants.onclick=()=>Trade.library(activeCampaign.id);
        grid.append(merchants);
    }
    const atlas=dcNode("button","dashboard-tile");
    atlas.type="button";
    atlas.append(dcNode("span","tile-icon","🗺️"),dcNode("strong","","Atlas"),dcNode("small","","Cartes et lieux"));
    deferred(atlas,'atlas',()=>Atlas.open(activeCampaign.id,isOwner));
    const book=dcNode('button','dashboard-tile');
    book.type='button';
    book.append(dcNode('span','tile-icon','📚'),dcNode('strong','','Encyclopédie'),dcNode('small','','Manuscrits de la compagnie'));
    book.onclick=()=>Encyclopedia.open(activeCampaign.id,isOwner);
    const catalogue=dcNode('button','dashboard-tile');
    catalogue.type='button';
    catalogue.append(dcNode('span','tile-icon equipment-emblem',''),dcNode('strong','','Catalogue des équipements'),
        dcNode('small','',isOwner?'Découvertes de la compagnie':'Objets découverts'));
    deferred(catalogue,'gear',()=>EquipmentBook.open(activeCampaign.id,isOwner));
    grid.append(atlas,book,catalogue);
    {
        const cid=activeCampaign.id;
        summary.then(result=>{
            const data=result.data?.powers;
            if(!grid.isConnected||!book.isConnected||activeCampaign?.id!==cid)return;
            portalPowers=data;
            if(data)Bard.tile(grid,data,isOwner);
            if(data?.some(h=>h.nature))Nature.tile(grid,cid);
            if(data?.some(h=>h.rogue))Rogue.tile(grid,cid);
            if(data?.some(h=>h.dawn))Dawn.tile(grid,cid);
        });
    }
    if(window.Economy){
        const campaign=activeCampaign.id,stat=document.getElementById('sharedGold');
        const update=()=>Economy.summary(campaign,stat);
        const tile=dcNode('button','dashboard-tile');
        tile.type='button';
        tile.append(dcNode('span','tile-icon','💰'),dcNode('strong','','Bourse et trésor'),dcNode('small','','Transferts et historique'));
        tile.onclick=()=>Economy.open(document.getElementById('campaignDashboard'),campaign,update);
        grid.append(tile);
    }
    if(isOwner){
        const maps=dcNode('button','dashboard-tile');
        maps.type='button';
        maps.append(dcNode('span','tile-icon','📜'),dcNode('strong','','Tableaux'),dcNode('small','','Préparer les scènes'));
        deferred(maps,'board',()=>Whiteboard.prepare(activeCampaign));
        grid.append(maps);
        const music=dcNode('button','dashboard-tile');
        music.type='button';
        music.append(dcNode('span','tile-icon','♫'),dcNode('strong','','Bibliothèque musicale'),dcNode('small','','Pistes et ambiances'));
        deferred(music,'music',()=>MusicLibrary.open(activeCampaign.id));
        grid.append(music);
    }
    for(const [icon,title] of modules){
        if(title==='Bibliothèque de personnages'){
            const tile=dcNode('button','dashboard-tile');
            tile.append(dcNode('span','tile-icon','♞'),dcNode('strong','',title),dcNode('small','','Fiches, portraits et catégories'));
            deferred(tile,'library',()=>NpcLibrary.open(activeCampaign.id));
            grid.append(tile);continue;
        }
        if(title==='Approbations MJ'){
            const tile=dcNode('button','dashboard-tile');
            tile.dataset.approvals='';
            tile.append(dcNode('span','tile-icon',icon),dcNode('strong','','Approbations'),dcNode('small','','…'));
            grid.append(tile);continue;
        }
        if(["Ma compagnie","Mes talents","Mon inventaire","Mon grimoire","Journal de bord"].includes(title)){
            const b=Modules.button("",()=>Modules.launch(title,activeCampaign.id,isOwner));
            b.className="dashboard-tile";
            if(title==="Journal de bord")b.classList.add("travel-tile");
            b.append(dcNode("span","tile-icon",icon),dcNode("strong","",title));grid.append(b);continue;
        }
        const enabled=isOwner?title==='Personnages':title==='Mon personnage';const b=dcNode('button','dashboard-tile');b.type='button';b.append(dcNode('span','tile-icon',icon),dcNode('strong','',title),dcNode('small','',enabled?(isOwner?'Fiches et registre des âmes':'Consulter / créer'):'À venir'));b.onclick=()=>{if(enabled){if(isOwner)openMjCharacters();else openCharacterCreation(activeCampaign.id); }else document.getElementById('dashboardStatus').textContent=title+' : module en construction.';};grid.append(b);}
}
function dcNode(tag,cls='',value){const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function dcButton(label,action){const b=dcNode('button','soul-mj-button',label);b.type='button';b.onclick=action;return b;}
function dcIsMj(){return activeCampaign?.owner_id===campaignUser?.id&&campaignProfile?.role==='mj';}
function dcDetail(){stopDetail();const detail=document.getElementById('dashboardDetail');if(!detail||!dcIsMj())return null;document.getElementById('dashboardHome').hidden=true;detail.hidden=false;detail.replaceChildren();document.getElementById('dashboardStatus').textContent='';return detail;}
function dcHome(){stopDetail();const d=document.getElementById('dashboardDetail');if(!d)return;d.replaceChildren();d.hidden=true;document.getElementById('dashboardHome').hidden=false;}
async function cleanupRetiredPortraits(cid,panel){
    try{
        const {data,error}=await db.rpc('retired_files',{p_campaign:cid});
        if(error)throw error;
        if(!data.length)return;
        const result=await db.storage.from('character-portraits').remove(data);
        if(result.error)throw result.error;
        const remaining=await db.rpc('retired_files',{p_campaign:cid});
        if(remaining.error||remaining.data.length)throw Error();
    }catch{
        if(panel.isConnected)panel.append(dcNode('p','character-error','Nettoyage des portraits non confirmé. Rouvrez Personnages pour réessayer.'));
    }
}
function deleteCharacterButton(cid,c,row){
    const name=[c.first_name,c.last_name].filter(Boolean).join(' ').trim()||'Personnage sans nom';
    const button=dcButton('Supprimer',async()=>{
        if(button.disabled)return;
        button.disabled=true;
        const label=c.status==='draft'?'le brouillon':'le personnage';
        try{
            if(!await window.confirmAction('Supprimer définitivement '+label+' « '+name+' » (réf. '+c.id.slice(0,8)+') ? La fiche, son portrait, son inventaire et son or seront perdus. Le compte du joueur et les historiques collectifs seront conservés. Cette action est irréversible.'))return;
            if(!row.isConnected||activeCampaign?.id!==cid)return;
            const {error}=await db.rpc('delete_campaign_character',{p_campaign:cid,p_character:c.id,p_updated:c.updated_at});
            if(error)throw error;
            if(!row.isConnected||activeCampaign?.id!==cid)return;
            HeroColors.rosterChanged();
            loadDashboardMembers(cid);
            await openMjCharacters('Suppression effectuée · '+name);
        }catch(e){
            let error=row.querySelector('.character-error');
            if(!error){error=dcNode('p','character-error');row.firstElementChild.append(error);}
            error.textContent=e.message;
        }finally{button.disabled=false;}
    });
    button.classList.add('delete-character');
    return button;
}
async function openMjCharacters(message){
    const detail=dcDetail();if(!detail)return;
    const cid=activeCampaign.id;const panel=dcNode('div','dashboard-panel soul-mj');detail.append(panel);panel.append(dcButton('← Tableau de bord',dcHome),dcNode('h3','','👥 Personnages de la campagne'),dcNode('p','soul-muted','Registre confidentiel du Maître du Jeu'));
    if(typeof message==='string')panel.append(dcNode('p','character-success',message));
    cleanupRetiredPortraits(cid,panel);
    detailVitals=Vitals.mount(panel,cid,true);
    const list=dcNode('div','','Chargement…');panel.append(list);
    const {data,error}=await db.from('characters').select('id,campaign_id,first_name,last_name,portrait_url,journal_rank,status,creation_step,alignment,updated_at').eq('campaign_id',cid).order('created_at');
    if(!panel.isConnected)return;
    if(error){list.textContent=error.message;return;}
    list.replaceChildren();if(!data.length){list.textContent='Aucun personnage pour le moment.';return;}
    for(const c of data){
        const row=dcNode('div','soul-character-row');
        const info=dcNode('div','soul-identity'),portrait=dcNode('div');
        const name=dcNode('strong','', [c.first_name,c.last_name].filter(Boolean).join(' ')||'Personnage sans nom');
        if(c.status==='active')tintHero(name,c.journal_rank);
        info.append(portrait,name,
            dcNode('small','soul-muted',c.status==='draft'?`Création en cours — étape ${c.creation_step}/7`:'Personnage créé'),
            dcNode('small','soul-muted',(c.alignment||'Alignement non déterminé')+' · réf. '+c.id.slice(0,8)));
        row.append(info,dcButton('Consulter la fiche',()=>{
            const d=dcDetail();if(d)window.CharacterSheet.open(db,c.id,d,openMjCharacters);
        }),dcButton('Consulter le registre',()=>openMjSoul(c.id)),deleteCharacterButton(cid,c,row));
        list.append(row);
        CharacterPortrait.mount(db,c.status==='active'?c:{...c,journal_rank:null},portrait,false);
    }
}
const dcAlignments=['Loyal bon','Neutre bon','Chaotique bon','Loyal neutre','Neutre absolu','Chaotique neutre','Loyal mauvais','Neutre mauvais','Chaotique mauvais'];
function dcAlignmentColor(a){return a?.endsWith('bon')?'#65e59a':a?.endsWith('mauvais')?'#ef4e48':'#efca55';}
function dcAxis(title,left,right,value){const wrap=dcNode('div','soul-axis');wrap.append(dcNode('strong','',title+' : '+(value>0?'+':'')+value));const track=dcNode('div','soul-axis-track');const marker=dcNode('span','soul-axis-marker');marker.style.left=Math.max(0,Math.min(100,(Number(value)+20)*2.5))+'%';track.append(marker);const labels=dcNode('div','soul-axis-labels');labels.append(dcNode('span','',left),dcNode('span','','0'),dcNode('span','',right));wrap.append(track,labels);return wrap;}
async function openMjSoul(id){
    const detail=dcDetail();if(!detail)return;const panel=dcNode('div','dashboard-panel soul-mj');detail.append(panel);panel.append(dcButton('← Personnages',openMjCharacters),dcNode('h3','','📜 Le registre des âmes'));const body=dcNode('div','','Chargement…');panel.append(body);
    const {data:r,error}=await db.rpc('get_mj_alignment_report',{p_character_id:id});if(!panel.isConnected)return;if(error){body.textContent=error.message;return;}body.replaceChildren();
    body.append(dcNode('h2','',`${r.first_name||''} ${r.last_name||''}`.trim()||'Personnage sans nom'),dcNode('p','soul-muted',`${r.answered}/${r.total} réponses — confidentiel MJ`));
    const cards=dcNode('div','soul-alignment-cards');for(const [label,a] of [['Alignement initial',r.initial_alignment],['Alignement actuel',r.current_alignment]]){const card=dcNode('div','soul-alignment-card');const name=dcNode('strong','',a||'Non déterminé');name.style.color=dcAlignmentColor(a);card.append(dcNode('small','soul-muted',label),name);cards.append(card);}body.append(cards,dcAxis('Loi / Chaos','Chaotique','Loyal',r.law_score),dcAxis('Bien / Mal','Mauvais','Bon',r.good_score));
    if(r.answered<r.total)body.append(dcNode('p','soul-muted','Scores provisoires : questionnaire incomplet.'));
    if(r.initial_alignment){const edit=dcNode('div','soul-edit');const label=dcNode('label','','Modifier l’alignement actuel');const select=dcNode('select');select.id='mjSoulAlignment';label.htmlFor=select.id;for(const a of dcAlignments){const o=dcNode('option','',a);o.value=a;select.append(o);}select.value=r.current_alignment;const status=dcNode('p','soul-muted');status.setAttribute('role','status');const save=dcButton('Enregistrer la modification',async()=>{if(!await window.confirmAction('Modifier l’alignement actuel sans changer les réponses historiques ?'))return;save.disabled=true;select.disabled=true;try{const {error}=await db.rpc('set_mj_character_alignment',{p_character_id:id,p_alignment:select.value});if(!panel.isConnected)return;if(error)throw error;await openMjSoul(id);}catch(e){if(panel.isConnected){status.textContent=e.message;select.disabled=false;save.disabled=false;}}});save.disabled=true;select.onchange=()=>save.disabled=select.value===r.current_alignment;edit.append(label,select,save,status,dcNode('small','soul-muted','Les réponses et l’alignement initial restent inchangés.'));body.append(edit);}
    body.append(dcNode('h3','','Les décisions du personnage'));for(const [i,a] of (r.answers||[]).entries()){const d=dcNode('details','soul-answer');d.append(dcNode('summary','',`${i+1}. ${a.title}`),dcNode('p','soul-story',a.story),dcNode('small','soul-muted','Réponse choisie'),dcNode('p','soul-chosen',a.answer),dcNode('p','soul-muted',`Loi / Chaos : ${a.law_score>0?'+':''}${a.law_score} · Bien / Mal : ${a.good_score>0?'+':''}${a.good_score}`));body.append(d);}if(!r.answers?.length)body.append(dcNode('p','soul-muted','Aucune réponse enregistrée.'));
}

// Même rang public pour le journal, le portrait et le pion. Aucun tri local.
const enemyColor = (() => {
    const colors = ['#ED4545','#E87B30','#D4BD40','#8EAE40','#36B8B4','#6979E5','#DC559E','#B4B4B4',
        '#63B9FF','#BE80F5','#41CE76','#F4A492','#DBEF75','#B89465'];
    return slot => {
        if (!Number.isSafeInteger(slot) || slot < 1) return null;
        return colors[slot-1] || 'hsl('+Math.round((slot*137.508)%360)+' 80% 65%)';
    };
})();

function tintHero(element,slot){
    const color=heroColor(slot);
    if(color)element.style.setProperty('--hero-ink',color);
    else element.style.removeProperty('--hero-ink');
    element.classList.toggle('hero-ink',!!color);
}

// Les données sont supprimées en transaction. Les fichiers restent dans la file
// privée du MJ jusqu’à confirmation de leur disparition par Storage.
async function cleanupCampaignFiles(){
    try{
        let previous;
        while(true){
            const {data,error}=await db.rpc('campaign_cleanup');
            if(error)throw error;
            if(!data.length)return;
            const key=JSON.stringify(data);
            if(key===previous)throw Error();
            previous=key;
            for(const bucket of new Set(data.map(f=>f.bucket))){
                const paths=data.filter(f=>f.bucket===bucket).map(f=>f.path);
                const result=await db.storage.from(bucket).remove(paths);
                if(result.error)throw result.error;
            }
        }
    }catch{
        campaignStatus('Nettoyage des fichiers non confirmé. Il sera relancé à la prochaine connexion du MJ.','error');
    }
}

function campaignRemoval(campaign){
    const footer=dcNode('div','campaign-removal');
    const trigger=dcButton('Supprimer la campagne',()=>{
        if(!dcIsMj() || activeCampaign.id!==campaign.id)return;
        const dialog=dcNode('dialog','inventory-dialog');
        const title=dcNode('h3','','Supprimer « '+campaign.name+' » ?');
        dialog.setAttribute('aria-label',title.textContent);
        const warning=dcNode('p','','Suppression définitive pour tous les membres. Les personnages, inventaires, sessions, journaux, trésor, tableaux, atlas, encyclopédie et fichiers de cette campagne seront supprimés. Les comptes seront conservés.');
        const label=dcNode('label','','Recopiez le nom exact de la campagne pour confirmer.');
        const input=dcNode('input');
        input.autocomplete='off';
        label.append(input);
        const status=dcNode('p','character-error');
        status.setAttribute('role','alert');
        const cancel=dcButton('Annuler',()=>dialog.close());
        const confirm=dcButton('Supprimer définitivement',async()=>{
            if(confirm.disabled || !dcIsMj() || activeCampaign.id!==campaign.id)return;
            confirm.disabled=cancel.disabled=input.disabled=true;
            try{
                const {error}=await db.rpc('delete_campaign',{p_campaign:campaign.id,p_name:input.value});
                if(error)throw error;
            }catch(error){
                status.textContent=error.message||'Suppression non confirmée. Actualisez la liste des campagnes.';
                cancel.disabled=input.disabled=false;
                input.value='';
                return;
            }
            if(!dialog.isConnected)return;
            dialog.close();
            closeCampaign();
            await refreshCampaigns();
            campaignStatus('Campagne supprimée.','success');
            await cleanupCampaignFiles();
        });
        confirm.disabled=true;
        input.oninput=()=>{confirm.disabled=input.value!==campaign.name;};
        dialog.oncancel=e=>{if(input.disabled)e.preventDefault();};
        dialog.onclose=()=>dialog.remove();
        dialog.append(title,warning,label,status,cancel,confirm);
        footer.append(dialog);
        dialog.showModal();
        input.focus();
    });
    footer.append(trigger);
    return footer;
}
