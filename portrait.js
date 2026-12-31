// Donjons & Couillons — portraits privés
window.CharacterPortrait = {
 cache:new Map(),
 signedGroup(client,cid,paths){
  const missing=[], requests=new Map();
  // Seules les signatures absentes du cache rejoignent le lot.
  let batch;
  for(const path of new Set(paths)){
   requests.set(path,this.signed(client,cid,path,()=>{
    const index=missing.push(path)-1;
    batch??=Promise.resolve().then(()=>client.storage.from('character-portraits').createSignedUrls(missing,3600));
    return batch.then(({data,error})=>({data:data?.[index],error:error||data?.[index]?.error}));
   }));
  }
  return requests;
 },
 signed(client,cid,path,sign=()=>client.storage.from('character-portraits').createSignedUrl(path,3600)){
  const user=typeof campaignUser==='undefined'?null:campaignUser?.id;
  if(!user||!cid)return sign();
  const key=JSON.stringify([user,cid,path]), cache=this.cache, now=Date.now();
  for(const [k,v] of cache)if(v.until<=now)cache.delete(k);
  if(cache.has(key))return cache.get(key).request;
  const entry={until:now+55*60000};
  function discard(){if(cache.get(key)===entry)cache.delete(key)}
  entry.request=sign().then(result=>{
   if(!result.data?.signedUrl||result.error)discard();
   return result;
  },error=>{discard();throw error});
  cache.set(key,entry);
  return entry.request;
 },
 async mount(client,c,host,editable=true){
  const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  host.className='portrait-widget';host.replaceChildren();
  const frame=make('div');frame.className='portrait-frame';tintHero(frame,c.journal_rank);const placeholder=make('span','👤');frame.append(placeholder);host.append(frame);
  const status=make('p');status.setAttribute('role','status');status.className='portrait-status';
  const bucket=client.storage.from('character-portraits');let path=c.portrait_url||null;let busy=false;
  const input=make('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;
  const upload=make('button','Importer mon portrait');upload.type='button';const remove=make('button','Supprimer le portrait');remove.type='button';
  function controls(){upload.disabled=busy;remove.disabled=busy;remove.hidden=!path;upload.textContent=path?'Changer mon portrait':'Importer mon portrait';}
  async function display(){frame.replaceChildren(placeholder);if(!path)return;const {data,error}=await CharacterPortrait.signed(client,c.campaign_id,path);if(error)throw error;const img=make('img');img.alt='Portrait du personnage';img.src=data.signedUrl;frame.replaceChildren(img);}
  async function setPath(next){const {error}=await client.rpc('set_character_portrait',{p_character_id:c.id,p_path:next});if(error)throw error;path=next;c.portrait_url=next;}
  async function cleanup(old){if(!old)return;const {error}=await bucket.remove([old]);if(error)status.textContent='Portrait enregistré, mais ancien fichier non supprimé.';}
  upload.onclick=()=>input.click();
  input.onchange=async()=>{const file=input.files[0];input.value='';if(!file||busy)return;const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];if(!ext||file.size>5000000){status.textContent='Choisissez un JPG, PNG ou WebP de 5 Mo maximum.';return;}busy=true;controls();status.textContent='Importation…';const old=path;const next=`${c.id}/${crypto.randomUUID()}.${ext}`;let uploaded=false,committed=false;try{const {error}=await bucket.upload(next,file,{contentType:file.type,upsert:false});if(error)throw error;uploaded=true;await setPath(next);committed=true;status.textContent='Portrait sauvegardé.';await cleanup(old);await display();}catch(e){if(uploaded&&!committed)await bucket.remove([next]);status.textContent=e.message||'Importation impossible.';}finally{busy=false;controls();}};
  remove.onclick=async()=>{if(busy||!path||!await window.confirmAction('Supprimer votre portrait ?'))return;busy=true;controls();const old=path;try{await setPath(null);await display();status.textContent='Portrait supprimé.';await cleanup(old);}catch(e){status.textContent=e.message;}finally{busy=false;controls();}};
  if(editable){const actions=make('div');actions.className='portrait-actions';actions.append(upload,remove,input);host.append(actions,make('small','JPG, PNG ou WebP · 5 Mo maximum'));}host.append(status);controls();try{await display();}catch(e){status.textContent='Portrait indisponible : '+e.message;}
 }
};
