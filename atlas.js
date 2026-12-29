// Les originaux et le masque binaire ne quittent jamais le circuit MJ.
window.Atlas = (() => {
  let current;
  const {canvas,mask,path}=BoardArt;
  const clamp=(n,max)=>Math.max(0,Math.min(max,n));
  const encode=bits=>{
    let s='';
    for(let i=0;i<bits.length;i+=8192) s+=String.fromCharCode(...bits.subarray(i,i+8192));
    return btoa(s);
  };
  function veil({w,h},bits){
    const c=canvas(w,h), ctx=c.getContext('2d'), pixels=ctx.createImageData(w,h);
    const stride=Math.ceil(w/8);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      if(!(bits?.[y*stride+(x>>3)] & (1<<(x%8)))) pixels.data[(y*w+x)*4+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    return c;
  }
  function flatten(image,shadow){
    const {width:w,height:h}=shadow, c=canvas(w,h), ctx=c.getContext('2d');
    ctx.drawImage(image,0,0);
    const data=ctx.getImageData(0,0,w,h), rgba=data.data;
    const alpha=shadow.getContext('2d').getImageData(0,0,w,h).data;
    const stride=Math.ceil(w/8), bits=new Uint8Array(stride*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(alpha[i+3]===0) bits[y*stride+(x>>3)]|=1<<(x%8);
      else {rgba[i]=23;rgba[i+1]=18;rgba[i+2]=15;rgba[i+3]=255;}
    }
    ctx.putImageData(data,0,0);
    return {bits:bits.some(Boolean)?encode(bits):null,c};
  }
  const webp=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Encodage impossible')),'image/webp',.94));

  function open(cid,mj){
    current?.dialog.close();
    const dialog=dcNode('dialog','atlas');
    dialog.innerHTML='<header><strong>✧ Atlas</strong><select aria-label="Carte"></select></header><nav></nav><section><canvas></canvas><aside hidden></aside></section><footer role="status"></footer>';
    document.body.append(dialog);
    const [bar,tools,stage,status]=dialog.children, [screen,info]=stage.children;
    const select=bar.querySelector('select'), pen=screen.getContext('2d');
    const storage=db.storage.from('campaign-atlas');
    let state, map, image, shadow, busy=false, gesture, tool='Explorer', selected, ticket=0;
    let cx,cy,zoom=1,scale=1, focusToken;
    const files=new Map();
    const app=current={dialog,cid,sync:()=>run(()=>refresh())};
    const active=()=>current===app && dialog.open;
    const say=text=>status.textContent=text;
    const rpc=async(action,data={})=>{
      const r=await db.rpc('atlas_action',{p_campaign:cid,p_action:action,p_data:{revision:state?.revision,...data}});
      if(r.error) throw r.error;
      return r.data;
    };
    async function run(fn){
      if(busy||gesture||!active()) return;
      busy=true;
      try{await fn();}
      catch(e){
        if(!active())return;
        if(!mj){clear();state=null;select.replaceChildren();}
        say(e.message||'Atlas indisponible');
      }finally{busy=false;}
    }
    function button(parent,text,fn){
      const b=dcNode('button','',text);
      b.type='button'; b.onclick=()=>run(fn);parent.append(b);return b;
    }
    function closeInfo(){annotations.cancel();ticket++;info.hidden=true;info.replaceChildren();selected=null;}
    function clear(){annotations.reset();map=image=shadow=null;files.clear();draw();}
    function bitmap(file){
      if(!files.has(file)) files.set(file,storage.download(file).then(({data,error})=>{
        if(error) throw error;
        return createImageBitmap(data);
      }).catch(e=>{files.delete(file);throw e;}));
      return files.get(file);
    }
    async function getMask(m){
      const value=await rpc('mask',{map:m.id});
      return value?Uint8Array.from(atob(value),s=>s.charCodeAt(0)):null;
    }
    async function refresh(id,reset=false){
      const response=await annotations.read(id||map?.id,state?.revision,!!id&&id!==map?.id);
      if(!active())return;
      const next=response.atlas;
      if(!next&&!id&&map&&image){
        annotations.apply(response.delta);
        if(response.delta?.put.length)positionNotes();
      }
      if(!active()||(!next&&!id&&(!map?.file||(image&&(!mj||shadow)))))return;
      if(next){
        state=next;
        select.replaceChildren(...state.maps.map(m=>new Option(m.name,m.id)));
        const allowed=new Set(state.maps.flatMap(m=>[m.file,...m.marks.map(a=>a.photo)]));
        for(const f of files.keys()) if(!allowed.has(f)) files.delete(f);
      }
      const focus=!mj && state.focus && state.focus.token!==focusToken ? state.focus:null;
      const m=state.maps.find(b=>b.id===(focus?.map||id||map?.id))||state.maps[0];
      if(!m){clear();say('Aucune carte révélée.');return;}
      const change=m.id!==map?.id;
      if(change)annotations.reset();
      if(!mj&&map&&map.file!==m.file)closeInfo();
      if(change||reset||focus){
        cx=focus?.x??m.w/2;cy=focus?.y??m.h/2;zoom=focus?.zoom||1;
        closeInfo();
      }else if(!mj&&selected)closeInfo();
      if(change||map?.file!==m.file){image=shadow=null;}
      if(map?.picture!==m.picture)shadow=null;
      map=m;select.value=m.id;
      if(response.map!==m.id)draw();
      const batch=response.map===m.id?response:await annotations.read(m.id,state.revision,true);
      if(!active())return;
      annotations.apply(batch.delta);
      draw();
      if(!m.file){say('Importez les originaux depuis votre ordinateur.');return;}
      if(!image) image=await bitmap(m.file);
      if(mj&&!shadow) shadow=veil(m,await getMask(m));
      if(focus) focusToken=focus.token;
      draw();say('Molette pour zoomer · Glisser pour explorer · Cliquer sur un repère');
    }
    async function save(action,data,oldFile){
      await rpc(action,data);
      closeInfo();
      if(oldFile && oldFile!==data.photo) storage.remove([oldFile]).catch(()=>{});
      await refresh();
    }
    async function upload(kind,blob){
      const file=cid+'/'+kind+'/'+crypto.randomUUID();
      const {error}=await storage.upload(file,blob,{cacheControl:'0'});
      if(error)throw error;
      return file;
    }
    async function publish(m,img,fog,original){
      const {bits,c}=flatten(img,fog);
      const data={map:m.id,bits,view:bits?await upload('view',await webp(c)):null};
      if(original){
        data.digest=m.digest;data.src=await upload('src',original);
        files.set(data.src,Promise.resolve(img));
      }
      await save(original?'import':'fog',data,m.picture);
    }
    function choose(multiple,fn){
      const input=dcNode('input'); input.type='file'; input.multiple=multiple;
      input.accept='image/png,image/webp,image/jpeg';
      input.onchange=()=>run(async()=>{
        for(const file of input.files){
          say('Import en cours…');
          if(file.size>16777216)throw Error('16 Mio maximum');
          await fn(file);
        }
        say('Import terminé.');
      });input.click();
    }
    async function original(file){
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const digest=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
      const m=state.maps.find(b=>b.digest===digest);
      if(!m)throw Error('PNG officiel non reconnu');
      if(m.file)return;
      const img=await createImageBitmap(file);
      if(img.width!==m.w||img.height!==m.h)throw Error('Dimensions inattendues');
      await publish(m,img,veil(m,await getMask(m)),file);
    }
    function positionNotes(){
      annotations.draw(map,screen.width/2-cx*scale,screen.height/2-cy*scale,scale);
    }
    function draw(){
      if(screen.width!==stage.clientWidth)screen.width=stage.clientWidth;
      if(screen.height!==stage.clientHeight)screen.height=stage.clientHeight;
      pen.clearRect(0,0,screen.width,screen.height);
      if(!image||!map)return;
      scale=Math.min(screen.width/map.w,screen.height/map.h)*zoom;
      pen.save();pen.translate(screen.width/2,screen.height/2);pen.scale(scale,scale);pen.translate(-cx,-cy);
      pen.drawImage(image,0,0);
      if(shadow){pen.globalAlpha=.46;pen.drawImage(shadow,0,0);pen.globalAlpha=1;}
      if(gesture?.points){
        path(pen,gesture.points);pen.closePath();pen.lineWidth=2/scale;pen.strokeStyle='#ffda78';pen.stroke();
      }
      for(const a of map.marks){
        const {x,y}=gesture?.mark===a&&gesture.moved?gesture.end:a;
        pen.beginPath();pen.arc(x,y,9/scale,0,2*Math.PI);
        pen.fillStyle=a.kind==='compagnie'?'#21605a':a.shown===false?'#292323':'#812b21';pen.fill();
        pen.strokeStyle=selected===a.id?'white':'#ffce72';pen.lineWidth=1.6/scale;pen.stroke();
        pen.fillStyle='#ffe9b0';pen.textAlign='center';pen.font=12/scale+'px serif';
        pen.fillText(a.kind==='compagnie'?'⚑':a.shown===false?'·':'✦',x,y+4/scale);
      }
      pen.restore();positionNotes();
    }
    function details(a){
      closeInfo();selected=a.id;info.hidden=false;draw();
      const request=ticket, revision=state.revision;
      function checkRevision(){
        if(revision!==state.revision)throw Error('Atlas modifié. Rouvrez ce repère avant de continuer.');
      }
      if(a.photo) bitmap(a.photo).then(img=>{
        if(ticket!==request)return;
        const c=canvas(img.width,img.height);c.getContext('2d').drawImage(img,0,0);info.prepend(c);
      }).catch(()=>say('Illustration indisponible'));
      button(info,'Fermer',()=>{closeInfo();draw();});
      if(!mj||a.kind==='compagnie'){
        info.append(dcNode('h3','',a.name),dcNode('small','',a.kind),dcNode('p','',a.description||''));
      }else{
        const field=(title,type,value)=>{
          const label=dcNode('label','',title), n=dcNode(type);n.value=value||'';label.append(n);info.append(label);return n;
        };
        const name=field('Nom','input',a.name),kind=field('Catégorie','select');
        for(const k of ['ville','village','port','lieu remarquable','donjon','quête','lieu personnalisé'])kind.add(new Option(k,k));
        kind.value=a.kind||'ville';
        const description=field('Description publique','textarea',a.description),notes=field('Notes du MJ','textarea',a.notes);
        const shown=field('Révélé (hors brouillard)','input');shown.type='checkbox';shown.checked=!!a.shown;
        const file=field('Illustration','input');file.type='file';file.accept='image/png,image/webp,image/jpeg';
        const remove=field('Retirer l’image','input');remove.type='checkbox';
        button(info,'Enregistrer',async()=>{
          checkRevision();
          if(!name.value.trim())throw Error('Nom requis');
          let photo=remove.checked?null:a.photo;
          if(file.files.length){
            const img=await createImageBitmap(file.files[0]), ratio=Math.min(1,800/Math.max(img.width,img.height));
            const c=canvas(Math.max(1,img.width*ratio),Math.max(1,img.height*ratio));
            c.getContext('2d').drawImage(img,0,0,c.width,c.height);photo=await upload('photo',await webp(c));
          }
          await save('mark',{map:map.id,id:a.id,x:a.x,y:a.y,name:name.value,kind:kind.value,
            description:description.value,notes:notes.value,shown:shown.checked,photo},a.photo);
        });
      }
      if(mj&&a.id)button(info,'Supprimer',()=>{checkRevision();return save('delete',{map:map.id,id:a.id},a.photo);});
    }
    function point(e){
      const r=screen.getBoundingClientRect();
      return {x:Math.floor(cx+(e.clientX-r.left-screen.width/2)/scale),y:Math.floor(cy+(e.clientY-r.top-screen.height/2)/scale)};
    }
    const inside=p=>p.x>=0&&p.x<map.w&&p.y>=0&&p.y<map.h;
    function hit(p){return map.marks.findLast(a=>Math.hypot(a.x-p.x,a.y-p.y)*scale<13);}
    function magnify(ratio,p={x:cx,y:cy}){
      if(!image||gesture)return;
      const old=zoom;zoom=Math.max(.5,Math.min(16,zoom*ratio));
      cx=clamp(p.x+(cx-p.x)*old/zoom,map.w);cy=clamp(p.y+(cy-p.y)*old/zoom,map.h);draw();
    }
    screen.onwheel=e=>{e.preventDefault();if(image)magnify(e.deltaY<0?1.2:1/1.2,point(e));};
    screen.onpointerdown=e=>{
      if(!image||(mj&&!shadow)||busy||gesture||e.button!==0)return;
      const p=point(e);
      screen.setPointerCapture(e.pointerId);
      gesture={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,end:p,
        mark:!annotations.placing&&tool==='Explorer'&&hit(p),points:['Révéler','Masquer'].includes(tool)?[[p.x,p.y]]:null};
    };
    screen.onpointermove=e=>{
      const g=gesture;
      if(!g||g.id!==e.pointerId)return;
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      g.end=point(e);g.moved||=Math.hypot(dx,dy)>3;
      if(g.points)g.points.push([g.end.x,g.end.y]);
      else if(tool==='Explorer'&&!g.mark){cx=clamp(g.cx-dx/scale,map.w);cy=clamp(g.cy-dy/scale,map.h);}
      draw();
    };
    screen.onpointercancel=()=>{gesture=null;draw();};
    screen.onpointerup=e=>{
      const g=gesture;
      if(!g||e.pointerId!==g.id)return;
      gesture=null;draw();
      run(async()=>{
        const p=point(e), data={map:map.id,...p};
        if(g.points&&g.points.length>=3){
          const c=canvas(map.w,map.h),ctx=c.getContext('2d');ctx.drawImage(shadow,0,0);
          mask(ctx,{items:[{type:'zone',outline:g.points,reveal:tool==='Révéler'}]});
          await publish(map,image,c);
        }else if(inside(p)){
          if(annotations.placing){
            if(!g.moved)annotations.click(p,map);
            return;
          }
          if(tool==='Repère')details(p);
          if(tool==='Compagnie')await save('party',data);
          if(tool==='Rassembler')await save('focus',{...data,zoom});
          if(g.mark){
            if(mj&&g.moved)await save(g.mark.kind==='compagnie'?'party':'mark',{...g.mark,...data});
            else details(g.mark);
          }else if(tool==='Explorer'&&!g.moved)closeInfo();
        }
      });
    };
    select.onchange=()=>{const id=select.value;select.value=map?.id||'';run(()=>refresh(id,true));};
    button(bar,'−',()=>magnify(.8));button(bar,'+',()=>magnify(1.25));
    button(bar,'Recentrer',()=>{if(map){cx=map.w/2;cy=map.h/2;zoom=1;draw();}});
    button(bar,'Plein écran',()=>dialog.classList.toggle('wide'));
    dialog.setAttribute('aria-label','Atlas de campagne');
    const exit=dcNode('button','','Quitter');exit.onclick=()=>dialog.close();bar.append(exit);
    if(mj){
      const picker=dcNode('select');picker.setAttribute('aria-label','Outil');
      for(const name of ['Explorer','Révéler','Masquer','Repère','Compagnie','Rassembler'])picker.add(new Option(name,name));
      picker.onchange=()=>{
        if(gesture){picker.value=tool;return;}
        if(annotations.placing)closeInfo();
        tool=picker.value;screen.style.cursor=tool==='Explorer'?'grab':'crosshair';
        say(['Révéler','Masquer'].includes(tool)?'Dessinez un contour fermé.':'Cliquez sur la carte · Explorer pour déplacer les repères');
      };
      tools.append(picker);
      for(const reveal of [true,false])button(tools,reveal?'Tout révéler':'Tout masquer',()=>{
        if(!image)return;
        tools.querySelector('.confirm-atlas')?.remove();
        const id=map.id,revision=state.revision;
        const b=button(tools,reveal?'Confirmer la révélation':'Confirmer le masquage',()=>{
          b.remove();
          if(map?.id===id&&revision===state.revision)return publish(map,image,reveal?canvas(map.w,map.h):veil(map));
        });
        b.className='confirm-atlas';
        setTimeout(()=>b.remove(),4500);
      });
      button(tools,'Importer les originaux',()=>choose(true,original));
      button(tools,'Nouvelle carte',()=>{
        closeInfo();info.hidden=false;
        const name=dcNode('input');name.placeholder='Nom de la carte';info.append(name);
        button(info,'Choisir un fichier',()=>choose(false,async file=>{
          const {width:w,height:h}=await createImageBitmap(file);
          if(!name.value.trim()||Math.max(w,h)>4096)throw Error('Nom requis · 4096 px maximum');
          await save('add',{name:name.value,w,h,src:await upload('src',file)});
        }));
        button(info,'Fermer',closeInfo);
      });
    }
    const annotations=AtlasNotes({cid,mj,stage,tools,info,closeInfo,refresh:app.sync,say,active,
      explore(){
        tool='Explorer';screen.style.cursor='grab';
        if(mj)tools.querySelector('select').value=tool;
      }
    });
    window.addEventListener('online',app.sync);
    dialog.showModal();
    const observer=new ResizeObserver(draw);observer.observe(stage);
    dialog.onclose=()=>{window.removeEventListener('online',app.sync);observer.disconnect();files.clear();dialog.remove();if(current===app)current=null;};
    app.sync();
  }
  return {open,close:()=>current?.dialog.close(),sync:cid=>{if(cid===current?.cid)current.sync();}};
})();
