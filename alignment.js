window.AlignmentCreator = {
 // Frontispices en gravure, sans téléchargement externe.
 illustration(id){
   const motifs=[
     '<path d="M56 126L69 51H92L104 126ZM60 49L81 31L101 49Z M147 108H228L207 127H166Z M189 102V35L155 96Z M196 103V58L218 99Z"/><path fill="#ffe294" d="M72 54H90V66H72Z M90 54L270 20V54L90 66Z"/>',
     '<path d="M62 112L76 32L210 49L196 134Z" fill="#eed096"/><path d="M90 55l84 11m-87 4l68 9m-71 7l77 11m-79 4l42 6" stroke="#432518" stroke-width="3"/><circle cx="185" cy="106" r="18" fill="#922e23"/><path d="M160 95Q215 4 263 14Q241 72 192 69Z"/>',
     '<path d="M65 132V72L150 12L235 72V132M66 72H234M150 14L110 72V131M150 14L190 72V131M150 16V131" fill="none" stroke-width="5"/><path d="M139 130l8-40-35-27 34 15 13-38 2 38 38-25-37 40 4 37Z"/><g fill="#e58c40"><circle cx="105" cy="61" r="8"/><circle cx="193" cy="52" r="9"/><circle cx="169" cy="45" r="6"/></g>',
     '<path d="M0 66H129L110 87Q42 77 41 140H0ZM300 66H180L193 88Q262 77 257 140H300Z"/><path d="M103 65Q86 39 115 18L112 47L140 31L127 66ZM188 65Q209 52 187 26L177 49L163 38L171 65Z" fill="#e87932"/>',
     '<g fill="none" stroke-width="11" transform="rotate(-30 150 70)"><rect x="7" y="52" rx="19" width="70" height="38"/><rect x="59" y="52" rx="19" width="65" height="38"/><rect x="180" y="52" rx="19" width="65" height="38"/><rect x="228" y="52" rx="19" width="70" height="38"/></g><path d="M122 14L149 65L164 28L162 71L187 69L141 115L149 84Z" fill="#ffd574"/>',
     '<path d="M64 32Q150 74 236 32L219 96L168 121L150 138L132 121L81 96Z"/><path fill="#ffd67f" d="M90 59Q123 63 137 86Q101 87 90 59ZM210 59Q177 63 163 86Q199 87 210 59ZM145 47L153 77L142 92L154 131L149 92L160 74Z"/>',
     '<path d="M26 92Q151 122 274 92L250 127H52ZM92 100V58H153V100ZM164 100V77H211V98Z"/><path d="M103 64l39 31M103 95l39-31M234 25L199 132" fill="none" stroke="#965632" stroke-width="6"/><path d="M8 120Q30 101 60 120T120 120T180 120T240 120T300 120" stroke-width="6" fill="none"/>',
     '<path d="M0 109Q68 72 140 112T300 99V150H0ZM98 121Q89 66 66 42Q106 66 112 121Z M70 46Q30 27 9 78Q22 25 62 35Q25 2 12 23Q59 -1 72 31Q92 0 124 23Q99 18 82 40Q135 22 150 76Q119 40 70 46Z"/><path d="M109 124Q155 109 219 124L146 134Z" fill="#91dace"/>',
     '<path d="M49 138L94 90L92 15L137 53L165 53L208 14L204 84L246 138L178 115L151 142L122 115Z"/><path d="M102 68L136 82L116 85ZM198 68L164 82L184 85ZM135 108H165L150 121Z" fill="#ffd489"/>',
     [46,108,178,244].map((x,i)=>'<g transform="translate('+x+' '+(16+(i*29)%52)+')"><path d="M-19 6H19L15 41H-15Z" fill="#ffd678"/><path d="M-21 0H21V6H-21ZM-16 41H16V48H-16ZM0 48L4 63H-4Z"/></g>').join('')
   ];
   const scene=motifs[id-8101];
   if(!scene)return '';
   return `<svg class="dilemma-art" aria-hidden="true" viewBox="0 0 600 150">
    <defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#172638"/><stop offset=".68" stop-color="#d29058"/><stop offset="1" stop-color="#fed792"/></linearGradient></defs>
    <rect width="600" height="150" rx="8" fill="url(#dusk)"/>
    <circle cx="370" cy="57" r="42" fill="#ffdf96" opacity=".8"/>
    <path d="M0 100L60 43L97 88L157 60L227 103L324 110L399 83L468 42L509 76L568 24L600 62V150H0Z" fill="#503d40" opacity=".55"/>
    <path d="M0 67L104 107L190 93L244 119L410 112L528 77L600 98V150H0Z" fill="#261d24" opacity=".65"/>
    <g fill="#1c171d" stroke="#20171b" stroke-linejoin="round" transform="translate(150)">${scene}</g>
    <g fill="#151319">${[0,1,2,3,4,5,6,7,8].map(i=>[i*21,600-i*21].map(x=>`<path transform="translate(${x} 150) scale(${1.13-i*.095})" d="M0-110L-17-66H-9L-26-36H-14L-34 0H34L14-36H26L9-66H17Z"/>`).join('')).join('')}</g>
    <rect x="5" y="5" width="590" height="140" rx="6" fill="none" stroke="#d7ae6e"/><path stroke="#e5c27c" fill="none" d="M5 31L31 5M569 5L595 31M5 119L31 145M569 145L595 119"/>
   </svg>`;
 },
 choiceText(text,creator){
   const [action,...suite]=text.split('\n');
   if(!suite.length)return creator.escape(text);
   return `<div><strong>${creator.escape(action)}</strong><small>${creator.escape(suite.join(' '))}</small></div>`;
 },
 async open(client, character, container, onBack, creator) {
  const esc = v => creator.escape(v);
  const args = {p_character_id: character.id};
  const meanings = {'Loyal bon':['⚖️','Vous privilégiez la justice, la compassion et le devoir.'],'Neutre bon':['☀️','Vous privilégiez le bien des autres, indépendamment des conventions.'],'Chaotique bon':['🕊️','Vous défendez la liberté et la dignité, même contre les règles.'],'Loyal neutre':['📜','Vous accordez une place centrale aux principes et aux engagements.'],'Neutre absolu':['☯️','Vous recherchez un équilibre et jugez selon les circonstances.'],'Chaotique neutre':['🎭','Vous privilégiez votre indépendance et votre liberté de choix.'],'Loyal mauvais':['👑','Vous utilisez les règles et les hiérarchies pour servir vos ambitions.'],'Neutre mauvais':['🐍','Vous privilégiez vos intérêts sans attachement particulier aux règles.'],'Chaotique mauvais':['🔥','Vous poursuivez vos désirs sans vous soumettre aux conventions ni aux intérêts des autres.']};
  container.innerHTML = `<div class="character-creator">${creator.header(character.status==='active'?7:6,'⚖️',"La voie de l’âme",'Vos choix révèlent votre nature.','Alignement')}<div id="alignmentBody" aria-live="polite"></div></div>`;
  const root=container.firstElementChild, body=root.querySelector('#alignmentBody'), back=root.querySelector('#characterBack');
  let busy=false;
  back.onclick=()=>{if(!busy)onBack();};
  const lock=v=>{busy=v;back.disabled=v;};
  const fail=error=>{if(!root.isConnected)return;body.innerHTML='<p class="character-error"></p><button class="character-back" type="button">Réessayer / reprendre</button>';creator.showError(body.querySelector('p'),error);body.querySelector('button').onclick=load;};
  const reveal=data=>{
   const name=data.alignment; character.alignment=name;
   const [icon,description]=meanings[name]||['✧','Votre chemin moral est désormais défini.'];
   const titles=['La voie du juste','La lumière du cœur','L’esprit libre','Le gardien de l’ordre','La voie de l’équilibre','L’âme indomptable','La volonté de fer','L’ombre du désir','L’incarnation du chaos'];
   const title=titles[Object.keys(meanings).indexOf(name)]||'La voie de l’âme';
   const tone=name.endsWith('bon')?'good':name.endsWith('mauvais')?'evil':'neutral';
   const axis=name.startsWith('Loyal')?'lawful':name.startsWith('Chaotique')?'chaotic':'balanced';
   const runes=Array.from('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛋᛏᛒᛖᛗᛚᛜᛞᛟ').map((r,i)=>`<text x="130" y="23" transform="rotate(${i*15} 130 130)" text-anchor="middle" fill="currentColor" stroke="none" font-size="12">${r}</text>`).join('');
   body.innerHTML=`<section class="soul-ritual ${tone} ${axis}"><p>✦ LE JUGEMENT DU DESTIN ✦</p><div class="soul-stage"><svg class="soul-ring" viewBox="0 0 260 260" fill="none" stroke="currentColor"><circle cx="130" cy="130" r="124"/><circle cx="130" cy="130" r="112"/><circle cx="130" cy="130" r="92"/><path d="M130 6 L254 130 L130 254 L6 130 Z"/>${runes}</svg><svg class="soul-inner" viewBox="0 0 200 200" fill="none" stroke="currentColor"><circle cx="100" cy="100" r="96"/><circle cx="100" cy="100" r="82" stroke-dasharray="2 7"/><path d="M100 4 L183 148 L17 148 Z M100 196 L17 52 L183 52 Z"/><path class="soul-cracks" d="M100 4 L93 27 L108 38 L91 58 L100 74 M183 148 L155 139 L148 122 L129 125"/></svg><div class="soul-core">✧</div></div><p class="soul-hint">Dix épreuves. Dix décisions. Une seule âme.</p><button class="soul-confirm soul-play">✦ Révéler mon âme ✦</button><div class="soul-result" hidden><p>VOTRE ALIGNEMENT EST</p><h2>${esc(name)}</h2><h3>${esc(title)}</h3><p>${esc(description)}</p><p class="character-success">✓ Alignement sauvegardé</p><aside class="soul-secret"><h3>🔒 Le secret de votre âme</h3><p>Votre alignement restera secret aux yeux des autres joueurs. Seuls vous et le Maître du Jeu pourrez le consulter.</p><p><strong>Vous êtes seul maître de ce secret.</strong> Libre à vous de le révéler, de le dissimuler ou de laisser vos compagnons découvrir votre véritable nature au fil de vos aventures.</p></aside><button class="soul-confirm soul-review">Voir ma fiche</button><button class="character-back soul-return">Retour à mes aventures</button></div></section>`;
   const scene=body.querySelector('.soul-ritual'),stage=scene.querySelector('.soul-stage'),play=scene.querySelector('.soul-play'),hint=scene.querySelector('.soul-hint'),result=scene.querySelector('.soul-result');
   scene.querySelector('.soul-return').onclick=onBack;
   scene.querySelector('.soul-review').onclick=()=>window.CharacterSheet.open(client,character.id,container,onBack);
   play.onclick=()=>{play.hidden=true;scene.classList.add('charging');hint.textContent='Les runes anciennes rendent leur jugement…';const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;setTimeout(()=>{if(!scene.isConnected)return;scene.classList.remove('charging');scene.classList.add('revealed');scene.querySelector('.soul-core').textContent=icon;hint.hidden=true;result.hidden=false;if(!reduced){for(let i=0;i<80;i++){const particle=document.createElement('i');particle.className='soul-spark';const a=axis==='lawful'?i*Math.PI/40:Math.random()*Math.PI*2;const r=axis==='lawful'?150:60+Math.random()*150;particle.style.setProperty('--x',Math.cos(a)*r+'px');particle.style.setProperty('--y',(tone==='good'?-Math.abs(Math.sin(a)*r)-30:Math.sin(a)*r)+'px');stage.appendChild(particle);setTimeout(()=>particle.remove(),2200);}}},reduced?0:3000);};
  };
  if(character.status==='active'){reveal(character);return;}
  const review=()=>window.CharacterSheet.open(client,character.id,container,onBack,{review:true});
  const previous=dcButton('← Équipement',()=>{if(!busy)creator.renderMerchant(client,character,container,onBack);});
  back.after(previous);
  const render=data=>{if(!root.isConnected)return;if(data.completed){return review();}const q=data.question;let selected=null;body.innerHTML=`<div class="soul-progress">${Array.from({length:10},(_,i)=>`<span class="${i<data.answered?'done':i===data.answered?'current':''}"></span>`).join('')}</div><p class="soul-counter">Épreuve ${data.answered+1} sur 10</p><article class="soul-parchment">${this.illustration(q.id)}<h2>${esc(q.title)}</h2>${q.story.split(/\n\s*\n/).map(p=>`<p>${esc(p)}</p>`).join('')}</article><h2 class="soul-counter">Que décidez-vous ?</h2><div class="soul-choices">${q.choices.map((c,i)=>`<button type="button" class="soul-choice" data-index="${i}" aria-pressed="false"><span>${String.fromCharCode(65+i)}</span>${this.choiceText(c.text,creator)}</button>`).join('')}</div><p id="characterStatus" role="status"></p><button type="button" class="soul-confirm" disabled>Confirmer ma décision</button>`;
   const buttons=[...body.querySelectorAll('.soul-choice')], confirm=body.querySelector('.soul-confirm');buttons.forEach((b,i)=>b.onclick=()=>{if(busy)return;selected=i;buttons.forEach((x,j)=>x.setAttribute('aria-pressed',String(i===j)));confirm.disabled=false;});
   confirm.onclick=async()=>{if(busy||selected===null||!await window.confirmAction('Confirmer cette décision définitive ?'))return;lock(true);buttons.forEach(b=>b.disabled=true);confirm.disabled=true;try{const {data:result,error}=await client.rpc('submit_alignment_answer',{...args,p_question_id:q.id,p_choice_id:q.choices[selected].id});if(error)throw error;if(!root.isConnected)return;if(result.completed)await review();else await load();}catch(error){fail(error);}finally{lock(false);}};
  };
  async function load(){if(!root.isConnected)return;lock(true);body.textContent='Ouverture du registre des âmes…';try{const {data,error}=await client.rpc('get_alignment_question',args);if(error)throw error;render(data);}catch(error){fail(error);}finally{lock(false);}}
  await load();
 }
};
