window.Ambience=(()=>{
  const {rpc,button,bucket}=MusicLibrary;
  const n=(tag,text,cls)=>dcNode(tag,cls,text);
  let youtube;
  function official(){
    if(window.YT?.Player)return Promise.resolve(YT);
    if(!youtube)youtube=new Promise((resolve,reject)=>{
      const script=n('script');
      const fail=()=>{youtube=null;reject(Error('Lecteur YouTube inaccessible.'));};
      const timer=setTimeout(fail,15000);
      window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(YT);};
      script.onerror=()=>{clearTimeout(timer);fail();};
      script.src='https://www.youtube.com/iframe_api';
      document.head.append(script);
    });
    return youtube;
  }
  function mount(room,actions,campaign,game,mj,sync){
    const api=(action,data)=>rpc(campaign,game,action,data);
    const key='dc.audio.'+campaignUser.id;
    const prefs={music:55,fx:65,mute:false};
    try{Object.assign(prefs,JSON.parse(localStorage.getItem(key)));}catch{}
    let state,stamp=0,stopped=false,busy=false,current,library,sequence=0,epoch=0,ending=false;
    const sounds=new Set();
    let retryRead=false;
    const strip=n('div',undefined,'audio-strip'),name=n('span','Silence'),notice=n('small');
    const unlock=button('Activer le son',()=>{
      unlock.hidden=true;
      if(current?.yt && state?.playing)current.yt.playVideo();
      else if(current?.audio && state?.playing)play(current);
      else if(state?.playing)apply(state,true);
    });
    unlock.hidden=true;
    const mute=button('',()=>{prefs.mute=!prefs.mute;volume();});
    function volume(){
      try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}
      mute.textContent=prefs.mute?'🔇':'🔊';
      mute.title=prefs.mute?'Rétablir le son':'Couper le son';
      mute.setAttribute('aria-label',mute.title);
      for(const s of sounds)s.audio.volume=(prefs.mute?0:prefs[s.kind]/100)*s.gain;
      const yt=current?.yt;
      if(yt?.setVolume){yt.setVolume(prefs.music);if(prefs.mute)yt.mute();else yt.unMute();}
    }
    strip.append(name,mute);
    for(const [kind,text] of [['music','Musique'],['fx','Bruitages']]){
      const input=n('input'),label=n('label',kind==='music'?'♫':'✧');
      Object.assign(input,{type:'range',min:0,max:100,value:prefs[kind],title:text});
      input.setAttribute('aria-label','Volume · '+text);
      input.oninput=()=>{prefs[kind]=input.valueAsNumber;volume();};
      label.append(input);strip.append(label);
    }
    volume();
    strip.append(unlock,notice);
    actions.append(strip);
    const video=n('div',undefined,'music-video');
    const shift=button('⇄ Déplacer la vidéo',()=>video.classList.toggle('left'));
    const screen=n('div');
    video.append(shift,screen);
    video.hidden=true;room.append(video);
    const frame=mj?Combat.floating(room,actions,false,true):null;
    const seek=n('input'),mode=n('select'),pause=button('Pause',()=>command(state?.playing?'pause':'resume'));
    const tracks=n('div'),effects=n('div'),time=n('small'),caption=n('strong');
    const playlist=()=>library?.tracks.filter(t=>t.kind==='music')||[];
    function step(delta){
      const songs=playlist();
      const i=songs.findIndex(t=>t.id===state?.track?.id);
      if(songs.length)command('play',{id:songs[i<0?0:(i+delta+songs.length)%songs.length].id});
    }
    function renderLibrary(doc){
      library=doc;
      tracks.replaceChildren();effects.replaceChildren();
      for(const t of doc.tracks){
        if(t.kind==='fx')effects.append(button('✧ '+t.name,()=>command('fx',{id:t.id,request:crypto.randomUUID()})));
        else tracks.append(button(t.category+' · '+t.name,()=>command('play',{id:t.id})));
      }
    }
    async function reload(){
      try{renderLibrary(await api('library'));}catch(e){notice.textContent=e.message;}
    }
    if(frame){
      const tools=n('div',undefined,'audio-tools');
      Object.assign(seek,{type:'range',min:0,max:1,value:0,disabled:true});
      seek.setAttribute('aria-label','Position de lecture');
      seek.onchange=()=>command('seek',{seconds:seek.valueAsNumber});
      for(const [k,v] of [['stop','Arrêt à la fin'],['loop','Boucle'],['next','Enchaîner']])mode.add(new Option(v,k));
      mode.setAttribute('aria-label','Fin de piste');
      mode.onchange=()=>command('mode',{mode:mode.value,seconds:state?target():0});
      tools.append(button('◀ Précédente',()=>step(-1)),pause,button('Arrêt',()=>command('stop')),button('Suivante ▶',()=>step(1)),mode);
      frame.body.append(caption,tools,seek,time,button('Gérer la bibliothèque',()=>MusicLibrary.open(campaign,renderLibrary)),
        n('h3','Bruitages rapides'),effects,n('h3','Ambiances'),tracks);
      frame.toggle.addEventListener('click',()=>{if(!frame.win.hidden)reload();});
      reload();
    }
    const now=()=>performance.now()/1000;
    function position(){
      return state.seconds+(state.playing?Math.max(0,now()-stamp):0);
    }
    function length(){
      return current?.audio?.duration||current?.yt?.getDuration?.()||0;
    }
    function target(){
      const duration=length();
      return state.mode==='loop' && duration>0?position()%duration:position();
    }
    function discard(s){
      if(!s)return;
      s.dead=true;
      clearInterval(s.fade);
      if(s.audio){
        sounds.delete(s);
        s.audio.onended=s.audio.onerror=s.audio.onloadedmetadata=null;
        s.audio.pause();s.audio.removeAttribute('src');s.audio.load();
      }
      if(s.player)s.player.destroy();
    }
    function fade(s,end){
      clearInterval(s.fade);
      const start=now(),from=s.gain;
      s.fade=setInterval(()=>{
        const f=Math.min(1,(now()-start)/1.3);
        s.gain=from+(end-from)*f;
        s.audio.volume=(prefs.mute?0:prefs.music/100)*s.gain;
        if(f===1){clearInterval(s.fade);if(!end)discard(s);}
      },50);
    }
    function error(s,message){
      if(s.dead||stopped)return;
      notice.textContent=message;
      if(current===s){current=null;video.hidden=true;unlock.hidden=false;}
      discard(s);
    }
    function play(s){
      s.audio.play().catch(e=>{
        if(s.dead||e.name==='AbortError')return;
        if(e.name==='NotAllowedError'){
          unlock.hidden=false;
          if(s.kind==='fx')discard(s);
        }else error(s,'Audio indisponible.');
      });
    }
    function finish(s){
      if(s!==current||!state?.playing||ending||stopped||busy)return;
      if(state.mode==='loop'){align(true);return;}
      if(!mj)return;
      ending=true;
      if(state.mode==='next'&&playlist().length)step(1);
      else command('stop');
    }
    async function audio(s,track,cross=false){
      const issued=epoch;
      let url=track.src;
      if(track.type==='file'){
        const {data,error:err}=await bucket().createSignedUrl(track.src,3600);
        if(err)throw err;
        url=data.signedUrl;
      }
      if(stopped||s.dead||(s.kind==='fx' && issued!==epoch))return;
      const a=s.audio=new Audio();
      sounds.add(s);
      s.gain=cross?0:1;
      a.preload='metadata';
      a.onerror=()=>error(s,'Audio inaccessible ou format incompatible.');
      a.onended=()=>s.kind==='fx'?discard(s):finish(s);
      a.onloadedmetadata=()=>{
        if(s.kind==='music'&&s===current){align(true);if(cross)fade(s,1);}
      };
      volume();
      a.src=url;
      if(s.kind==='fx')play(s);
    }
    async function embed(s,track){
      const Y=await official();
      if(stopped||current!==s)return;
      const box=n('div');
      screen.replaceChildren(box);video.hidden=false;
      const player=new Y.Player(box,{videoId:track.src,width:'100%',height:'100%',
        playerVars:{playsinline:1,controls:1,origin:location.origin},
        events:{
          onReady:()=>{if(current!==s)return;s.yt=player;volume();align(true);},
          onAutoplayBlocked:()=>{if(current===s)unlock.hidden=false;},
          onError:()=>error(s,'Intégration YouTube refusée ou indisponible.'),
          onStateChange:e=>{if(e.data===0)finish(s);}
        }});
      s.player=player;
    }
    function align(force){
      const s=current;
      if(!s||!state.track)return;
      const t=target();
      if(s.audio?.readyState>=1){
        const a=s.audio;
        a.loop=state.mode==='loop';
        if(!a.loop && length()>0 && t>=length()){a.pause();finish(s);return;}
        if(force||Math.abs(a.currentTime-t)>2){
          if(t>2 && a.readyState>=3 && a.seekable.length && a.seekable.end(a.seekable.length-1)<t-1){
            notice.textContent='Position indisponible sur cette source.';
          }else a.currentTime=t;
        }
        if(!state.playing)a.pause();
        else if(a.paused && (force||unlock.hidden))play(s);
      }else if(s.yt){
        if(document.hidden){s.yt.pauseVideo();return;}
        if(force||Math.abs(s.yt.getCurrentTime()-t)>3)s.yt.seekTo(t,true);
        if(!state.playing||document.hidden)s.yt.pauseVideo();
        else if(force&&!document.hidden)s.yt.playVideo();
      }
    }
    function apply(doc,retry=false){
      if(stopped)return;
      const t=doc.track;
      const changed=retry||!current||current.id!==t?.id||current.src!==t?.src;
      name.textContent=caption.textContent=t?(doc.playing?'♫ ':'Ⅱ ')+t.name:'Silence';
      pause.disabled=!t;
      pause.textContent=doc.playing?'Pause':'Reprendre';
      mode.value=doc.mode;
      ending=false;
      room.toggleAttribute('data-playing',!!doc.playing);
      if(!doc.playing)for(const s of sounds)if(s.kind==='music'&&s!==current)discard(s);
      if(!changed){align(true);return;}
      notice.textContent='';
      unlock.hidden=true;
      const cross=t && doc.playing && t.type!=='youtube' && current?.audio && !current.audio.paused;
      if(cross)fade(current,0);
      else discard(current);
      video.hidden=true;
      current=null;
      if(!t)return;
      const s=current={id:t.id,src:t.src,kind:'music'};
      (t.type==='youtube'?embed(s,t):audio(s,t,cross)).catch(()=>error(s,'Chargement impossible.'));
    }
    function accept(doc,start,ticket){
      if(stopped||!doc||doc.revision<0||doc.revision<state?.revision)return;
      if(doc.revision===state?.revision&&ticket<sequence)return;
      const force=state?.revision!==doc.revision;
      stamp=(start+now())/2;
      state=doc;
      if(force)apply(doc);else align(false);
    }
    async function command(action,data={}){
      if(stopped||!mj||busy||!state)return;
      busy=true;
      const connection=epoch;
      const start=now(),ticket=++sequence;
      try{
        const doc=await api(action,{revision:state.revision,...data});
        if(connection!==epoch||stopped)return;
        if(action!=='fx')accept(doc,start,ticket);
        if(!stopped)sync();
      }catch(e){notice.textContent=e.message;ending=false;read();}
      finally{busy=false;}
    }
    async function read(events=[]){
      if(stopped)return;
      const start=now(),ticket=++sequence,connection=epoch;
      try{
        const doc=await api('read',{effects:events.map(e=>e.payload.fx)});
        if(stopped||connection!==epoch||!doc)return;
        retryRead=false;
        accept(doc,start,ticket);
        for(const e of events){
          if(doc.now-Date.parse(e.created_at)/1000>7)continue;
          const track=doc.effects.find(t=>t.id===e.payload.fx);
          if(track){
            const s={kind:'fx'};
            audio(s,track).catch(()=>error(s,'Bruitage indisponible.'));
          }
        }
      }catch(e){if(connection!==epoch||stopped)return;
        notice.textContent=e.message;
        if(e.code==='P0001'){suspend();return;}
        retryRead=true;}
    }
    function signal(rows,initial){
      const fx=initial?[]:rows.filter(r=>r.payload.fx);
      if(initial||retryRead||fx.length||rows.some(r=>r.payload.revision>(state?.revision??-1))){
        read(fx);
      }
    }
    function suspend(){
      epoch++;
      room.removeAttribute('data-playing');
      if(current?.player)discard(current);
      for(const s of sounds)discard(s);
      if(current)current.dead=true;current=null;state=null;video.hidden=true;
    }
    function visibility(){
      if(document.hidden){
        if(current?.yt)current.yt.pauseVideo();
        epoch++;
      }
      else if(!stopped){read();if(current?.yt&&state.playing)align(true);}
    }
    const timer=setInterval(()=>{
      if(!state)return;
      const duration=length();
      if(frame){
        seek.disabled=!duration||!Number.isFinite(duration);
        if(!seek.disabled&&!seek.matches(':active')){
          seek.max=duration;seek.value=target();
        }
        time.textContent=state.track?Math.floor(target())+' s / '+(Math.round(duration)||'…')+' s':'';
      }
      if(state.playing&&!document.hidden){
        align(false);
        if(mj && state.mode==='next' && current?.audio && !current.audio.paused &&
           duration>4 && duration-target()<=1.5 && !busy && !ending){
          const songs=playlist(), index=songs.findIndex(t=>t.id===current.id);
          const next=songs[(index+1)%songs.length];
          if(next && next.type!=='youtube' && next.id!==current.id)finish(current);
        }
      }
    },1000);
    window.addEventListener('offline',suspend);
    window.addEventListener('pagehide',suspend);
    const restore=e=>{if(e.persisted)read();};
    window.addEventListener('pageshow',restore);
    document.addEventListener('visibilitychange',visibility);
    return {signal,stop(){
      stopped=true;clearInterval(timer);suspend();frame?.stop();strip.remove();video.remove();
      window.removeEventListener('offline',suspend);
      window.removeEventListener('pagehide',suspend);
      window.removeEventListener('pageshow',restore);
      document.removeEventListener('visibilitychange',visibility);
    }};
  }
  return {mount};
})();
