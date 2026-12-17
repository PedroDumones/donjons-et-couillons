// Donjons & Couillons — portraits privés
window.CharacterPortrait = {
 async mount(client,c,host,editable=true){
  const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  host.className='portrait-widget';host.replaceChildren();
  const frame=make('div');frame.className='portrait-frame';tintHero(frame,c.journal_rank);const placeholder=make('span','👤');frame.append(placeholder);host.append(frame);
  const status=make('p');status.setAttribute('role','status');status.className='portrait-status';
  const bucket=client.storage.from('character-portraits');let path=c.portrait_url||null;let busy=false;
  const input=make('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;
  const upload=make('button','Importer mon portrait');upload.type='button';const remove=make('button','Supprimer le portrait');remove.type='button';
  function controls(){upload.disabled=busy;remove.disabled=busy;remove.hidden=!path;upload.textContent=path?'Changer mon portrait':'Importer mon portrait';}
  async function display(){frame.replaceChildren(placeholder);if(!path)return;const {data,error}=await bucket.createSignedUrl(path,3600);if(error)throw error;const img=make('img');img.alt='Portrait du personnage';img.src=data.signedUrl;frame.replaceChildren(img);}
  async function setPath(next){const {error}=await client.rpc('set_character_portrait',{p_character_id:c.id,p_path:next});if(error)throw error;path=next;c.portrait_url=next;}
  async function cleanup(old){if(!old)return;const {error}=await bucket.remove([old]);if(error)status.textContent='Portrait enregistré, mais ancien fichier non supprimé.';}
  upload.onclick=()=>input.click();
  input.onchange=async()=>{const file=input.files[0];input.value='';if(!file||busy)return;const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];if(!ext||file.size>5000000){status.textContent='Choisissez un JPG, PNG ou WebP de 5 Mo maximum.';return;}busy=true;controls();status.textContent='Importation…';const old=path;const next=`${c.id}/${crypto.randomUUID()}.${ext}`;let uploaded=false,committed=false;try{const {error}=await bucket.upload(next,file,{contentType:file.type,upsert:false});if(error)throw error;uploaded=true;await setPath(next);committed=true;status.textContent='Portrait sauvegardé.';await cleanup(old);await display();}catch(e){if(uploaded&&!committed)await bucket.remove([next]);status.textContent=e.message||'Importation impossible.';}finally{busy=false;controls();}};
  remove.onclick=async()=>{if(busy||!path||!await window.confirmAction('Supprimer votre portrait ?'))return;busy=true;controls();const old=path;try{await setPath(null);await display();status.textContent='Portrait supprimé.';await cleanup(old);}catch(e){status.textContent=e.message;}finally{busy=false;controls();}};
  if(editable){const actions=make('div');actions.className='portrait-actions';actions.append(upload,remove,input);host.append(actions,make('small','JPG, PNG ou WebP · 5 Mo maximum'));}host.append(status);controls();try{await display();}catch(e){status.textContent='Portrait indisponible : '+e.message;}
 }
};
