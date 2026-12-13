// DONJONS & COUILLONS — Tableau de bord v29g
let activeCampaign = null;
let dashboardRequest = 0;
async function openCampaign(campaignId) {
    const request = ++dashboardRequest;
    const {data: campaign,error} = await db.from('campaigns').select('*').eq('id',campaignId).single();
    if(request !== dashboardRequest) return;
    if(error){campaignStatus(error.message,'error');return;}
    activeCampaign=campaign;
    const isOwner=campaign.owner_id===campaignUser.id && campaignProfile.role==='mj';
    document.getElementById('campaignDashboard')?.remove();
    const dashboard=document.createElement('section');
    dashboard.id='campaignDashboard';
    dashboard.innerHTML=`<div class="dashboard-header"><button id="backToCampaigns">← Mes campagnes</button><div class="dashboard-emblem">🏰</div><h2 id="dashboardTitle"></h2><p id="dashboardSubtitle" class="subtitle"></p><p id="dashboardDescription"></p></div><div id="dashboardHome"><div class="dashboard-stats"><div class="dashboard-stat"><strong id="memberCount">...</strong><span>Joueurs</span></div><div class="dashboard-stat"><strong id="dashboardCharacterCount">—</strong><span>Personnages</span></div><div class="dashboard-stat"><strong>—</strong><span>Or commun</span></div></div><div class="dashboard-panel"><h3>👥 La compagnie</h3><div id="dashboardMembers">Chargement...</div></div><h3>Espace de jeu</h3><div id="dashboardModules" class="dashboard-grid"></div></div><div id="dashboardDetail" hidden></div><p id="dashboardStatus" role="status"></p>`;
    document.getElementById('logoutButton').before(dashboard);
    document.getElementById('dashboardTitle').textContent=campaign.name;
    document.getElementById('dashboardDescription').textContent=campaign.description;
    document.getElementById('dashboardSubtitle').textContent=isOwner?'Quartier général du Maître du Jeu':'Votre aventure commence ici.';
    document.getElementById('campaignPortal').classList.add('hidden');
    document.querySelector('.container').classList.add('dashboard-mode');
    document.getElementById('backToCampaigns').addEventListener('click',closeCampaign);
    renderDashboardModules(isOwner);
    if(isOwner) refreshDashboardCharacterCount(campaign.id,dashboard);
    await loadDashboardMembers(campaign.id);
    if(dashboard.isConnected) window.scrollTo(0,0);
}
function closeCampaign(){++dashboardRequest;activeCampaign=null;document.getElementById('campaignDashboard')?.remove();document.getElementById('campaignPortal')?.classList.remove('hidden');document.querySelector('.container')?.classList.remove('dashboard-mode');}
async function loadDashboardMembers(campaignId){
    const list=document.getElementById('dashboardMembers');
    const {data,error}=await db.rpc('get_campaign_members',{cid:campaignId});
    if(!list?.isConnected || activeCampaign?.id!==campaignId)return;
    if(error){list.textContent=error.message;return;}
    document.getElementById('memberCount').textContent=data.length;
    list.replaceChildren();
    if(!data.length){list.textContent='Aucun joueur dans la compagnie.';return;}
    for(const member of data){const row=dcNode('div','member-row');const info=dcNode('div');info.append(dcNode('strong','',member.username),dcNode('small','','Membre de la compagnie'));row.append(dcNode('span','member-icon','👤'),info);list.append(row);}
}
function renderDashboardModules(isOwner){
    const modules=isOwner?[["👥","Personnages"],["🎲","Lancer une session"],["⚔️","Gestion des combats"],["📋","Approbations MJ"],["🗺️","Atlas du monde"],["📚","Encyclopédie"],["📜","Journal de quête"],["💰","Trésor commun"],["⚙️","Paramètres"]]:[["👤","Mon personnage"],["🏅","Mes talents"],["🔮","Mon grimoire"],["🎒","Mon inventaire"],["🎲","Rejoindre la session"],["🗺️","Atlas du monde"],["📚","Encyclopédie"],["📜","Journal de quête"],["👥","Ma compagnie"]];
    const grid=document.getElementById('dashboardModules');grid.replaceChildren();
    for(const [icon,title] of modules){const enabled=isOwner?title==='Personnages':title==='Mon personnage';const b=dcNode('button','dashboard-tile');b.type='button';b.append(dcNode('span','tile-icon',icon),dcNode('strong','',title),dcNode('small','',enabled?(isOwner?'Fiches et registre des âmes':'Consulter / créer'):'À venir'));b.onclick=()=>{if(enabled){if(isOwner)openMjCharacters();else openCharacterCreation(activeCampaign.id); }else document.getElementById('dashboardStatus').textContent=title+' : module en construction.';};grid.append(b);}
}
function dcNode(tag,cls='',value){const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function dcButton(label,action){const b=dcNode('button','soul-mj-button',label);b.type='button';b.onclick=action;return b;}
function dcIsMj(){return activeCampaign?.owner_id===campaignUser?.id&&campaignProfile?.role==='mj';}
async function refreshDashboardCharacterCount(cid,dashboard){const {count,error}=await db.from('characters').select('id',{count:'exact',head:true}).eq('campaign_id',cid);if(dashboard.isConnected&&!error)dashboard.querySelector('#dashboardCharacterCount').textContent=count;}
function dcDetail(){const detail=document.getElementById('dashboardDetail');if(!detail||!dcIsMj())return null;document.getElementById('dashboardHome').hidden=true;detail.hidden=false;detail.replaceChildren();document.getElementById('dashboardStatus').textContent='';return detail;}
function dcHome(){const d=document.getElementById('dashboardDetail');if(!d)return;d.replaceChildren();d.hidden=true;document.getElementById('dashboardHome').hidden=false;}
async function openMjCharacters(){
    const detail=dcDetail();if(!detail)return;
    const cid=activeCampaign.id;const panel=dcNode('div','dashboard-panel soul-mj');detail.append(panel);panel.append(dcButton('← Tableau de bord',dcHome),dcNode('h3','','👥 Personnages de la campagne'),dcNode('p','soul-muted','Registre confidentiel du Maître du Jeu'));
    const list=dcNode('div','','Chargement…');panel.append(list);
    const {data,error}=await db.from('characters').select('id,first_name,last_name,status,creation_step,alignment').eq('campaign_id',cid).order('created_at');
    if(!panel.isConnected)return;
    if(error){list.textContent=error.message;return;}
    list.replaceChildren();if(!data.length){list.textContent='Aucun personnage pour le moment.';return;}
    for(const c of data){const row=dcNode('div','soul-character-row');const info=dcNode('div');info.append(dcNode('strong','',`${c.first_name||''} ${c.last_name||''}`.trim()||'Personnage sans nom'),dcNode('small','soul-muted',c.status==='draft'?`Création en cours — étape ${c.creation_step}/7`:'Personnage créé'),dcNode('small','soul-muted',c.alignment||'Alignement non déterminé'));row.append(info,dcButton('Consulter la fiche',()=>{const d=dcDetail();if(d)window.CharacterSheet.open(db,c.id,d,openMjCharacters);}),dcButton('Consulter le registre',()=>openMjSoul(c.id)));list.append(row);}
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
    if(r.initial_alignment){const edit=dcNode('div','soul-edit');const label=dcNode('label','','Modifier l’alignement actuel');const select=dcNode('select');select.id='mjSoulAlignment';label.htmlFor=select.id;for(const a of dcAlignments){const o=dcNode('option','',a);o.value=a;select.append(o);}select.value=r.current_alignment;const status=dcNode('p','soul-muted');status.setAttribute('role','status');const save=dcButton('Enregistrer la modification',async()=>{if(!confirm('Modifier l’alignement actuel sans changer les réponses historiques ?'))return;save.disabled=true;select.disabled=true;try{const {error}=await db.rpc('set_mj_character_alignment',{p_character_id:id,p_alignment:select.value});if(!panel.isConnected)return;if(error)throw error;await openMjSoul(id);}catch(e){if(panel.isConnected){status.textContent=e.message;select.disabled=false;save.disabled=false;}}});save.disabled=true;select.onchange=()=>save.disabled=select.value===r.current_alignment;edit.append(label,select,save,status,dcNode('small','soul-muted','Les réponses et l’alignement initial restent inchangés.'));body.append(edit);}
    body.append(dcNode('h3','','Les décisions du personnage'));for(const a of r.answers||[]){const d=dcNode('details','soul-answer');d.append(dcNode('summary','',`${a.question_id}. ${a.title}`),dcNode('p','soul-story',a.story),dcNode('small','soul-muted','Réponse choisie'),dcNode('p','soul-chosen',a.answer),dcNode('p','soul-muted',`Loi / Chaos : ${a.law_score>0?'+':''}${a.law_score} · Bien / Mal : ${a.good_score>0?'+':''}${a.good_score}`));body.append(d);}if(!r.answers?.length)body.append(dcNode('p','soul-muted','Aucune réponse enregistrée.'));
}
