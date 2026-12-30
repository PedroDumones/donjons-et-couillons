window.Whiteboard = (() => {
  const A = BoardArt;
  const uid = () => crypto.randomUUID();
  const clone = structuredClone.bind(window);
  const el = (tag, cls = '', text) => dcNode(tag, cls, text);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const origin = () => ({ x: 0, y: 0, z: 1 });
  async function read(query) {
    const { data, error, status } = await query;
    if (error) throw Object.assign(Error(error.message),{code:error.code,status});
    return data;
  }
  function mount(host, campaign, session, mj, close, pawns = {}) {
    host.classList.add('wb');
    const canvas = el('canvas'),
      ctx = canvas.getContext('2d');
    canvas.setAttribute('aria-label', 'Tableau de campagne');
    const nav = el('div', 'wb-nav'),
      tools = el('div', 'wb-tools'),
      props = el('div', 'wb-props');
    const note = el('span', 'wb-note'),
      name = el('button', 'wb-name');
    note.setAttribute('role', 'status');
    const ruler = el('div','wb-ruler'), label = el('span','wb-distance');
    const cell = Movement.cell;
    ruler.hidden = label.hidden = true;
    host.replaceChildren(canvas, ruler, label, nav, note);
    canvas.title = 'Mesurer sur le fond · glisser ou maintenir le doigt puis glisser. Caméra · clic droit ou deux doigts.';
    const images = new Map(),
      cameras = new Map();
    let data = null,
      scene = null,
      tiles = new Map(),
      camera = origin(),
      tool = 'pan',
      selected = null;
    let busy = false,
      loading = false,
      stopped = false,
      drag = null,
      dialog = null,
      version = 0;
    let undo = [],
      redo = [],
      historyButtons = [],
      pointers = new Map(),
      pinch = null;
    let color, weight;
    const params = { p_campaign: campaign.id, p_session: session?.id || null };
    const view = () => ({ board:data?.id, x:camera.x, y:camera.y });
    let switching=false, listing=false;
    function phase(value){
      host.dataset.phase=value;
      name.disabled=value==='loading';
      name.setAttribute('aria-busy',String(name.disabled));
      if(name.disabled)name.textContent='Tableaux…';
      else name.textContent=data?(data.active?'● ':'Préparation · ')+data.title:'Tableaux';
      pawns.boardChanged?.();
    }
    pawns.boardPending=()=>switching||host.dataset.phase==='loading'||host.dataset.phase==='retry';
    pawns.camera = () => data?.active ? view() : undefined;
    // Le serveur place les pions. Attendre la fin du geste ou de la lecture en cours.
    let revealTimer, pendingEnemy;
    function showEnemy() {
      if (stopped) return;
      if (busy || loading || drag) {
        revealTimer=setTimeout(showEnemy,80);
        return;
      }
      const id=pendingEnemy;
      pendingEnemy=null;
      // Les positions ont leur propre empreinte, indépendante de la scène.
      if (data?.active) refresh(data.id,false,false,id);
      else refresh(null,true,false,id);
    }
    if (mj) pawns.reveal = id => {
      pendingEnemy=id;
      clearTimeout(revealTimer);
      showEnemy();
    };
    pawns.refresh = () => { if (!stopped) refresh(); };
    const item = () => scene?.items.find((o) => o.id === selected);
    function notify(text = '') {
      delete note.dataset.network;
      note.textContent = text || warning;
    }
    function report(e) {
      if (!stopped) notify(e.message || 'Opération impossible');
    }
    function button(label, title, fn) {
      const b = el('button', '', label);
      b.type = 'button';
      b.title = title;
      b.setAttribute('aria-label', title);
      b.onclick = async () => {
        try {
          await fn();
        } catch (e) {
          report(e);
        }
      };
      return b;
    }
    function modal(title, build) {
      dialog?.close();
      const d = (dialog = el('dialog', 'wb-dialog'));
      d.setAttribute('aria-label', title);
      d.append(
        button('×', 'Fermer', () => d.close()),
        el('h3', '', title),
      );
      const error = el('p', 'wb-error');
      const act = (label, fn) =>
        button(label, label, async () => {
          try {
            await fn(d);
          } catch (e) {
            error.textContent = e.message;
          }
        });
      build(d, act);
      d.append(error);
      host.append(d);
      d.onclose = () => {
        d.remove();
        if (dialog === d) dialog = null;
      };
      d.showModal();
      return d;
    }
    function field(d, label, value = '', type = 'text') {
      const wrapper = el('label', '', label),
        input = el('input');
      input.type = type;
      input.value = value;
      wrapper.append(input);
      d.append(wrapper);
      return input;
    }
    function ask(label, value, fn) {
      modal(label, (d, act) => {
        const input = field(d, label, value);
        input.maxLength = 100;
        const submit = act('Valider', async () => {
          if (!input.value.trim()) throw Error('Saisissez un nom ou un texte.');
          d.close();
          await fn(input.value.trim());
        });
        input.onkeydown = (e) => {
          if (e.key === 'Enter') submit.click();
        };
        input.autofocus = true;
        d.append(submit);
      });
    }
    function screen(p) {
      const r = canvas.getBoundingClientRect();
      return [p.clientX - r.left - r.width / 2, p.clientY - r.top - r.height / 2];
    }
    const snap = (n) =>
      scene?.snap ? Movement.cellCenter(n) : Math.round(n * 10) / 10;
    function world(p, magnet = false) {
      const [x, y] = screen(p);
      const point = [camera.x + x / camera.z, camera.y + y / camera.z];
      return magnet ? point.map(snap) : point;
    }
    function zoom(factor, x = 0, y = 0) {
      const z = clamp(camera.z * factor, 0.04, 10);
      camera.x += x / camera.z - x / z;
      camera.y += y / camera.z - y / z;
      camera.z = z;
      draw();
    }
    function center() {
      const bounds = [];
      for (const o of scene?.items || []) {
        if (o.type === 'zone') continue;
        bounds.push([o.x - o.w / 2, o.y - o.h / 2, o.x + o.w / 2, o.y + o.h / 2]);
      }
      for (const key of tiles.keys()) {
        const [x, y] = key.split(',').map((n) => Number(n) * A.size);
        bounds.push([x, y, x + A.size, y + A.size]);
      }
      camera = origin();
      if (bounds.length) {
        const [l, t, r, b] = [0, 1, 2, 3].map((i) =>
          (i < 2 ? Math.min : Math.max)(...bounds.map((v) => v[i])),
        );
        camera = {
          x: (l + r) / 2,
          y: (t + b) / 2,
          z: clamp(0.8 * Math.min(canvas.clientWidth / (r - l), canvas.clientHeight / (b - t)), 0.04, 2),
        };
      }
      draw();
    }
    function transform(c) {
      const scale = (canvas.width / (canvas.clientWidth || 1)) * camera.z;
      c.setTransform(
        scale,
        0,
        0,
        scale,
        canvas.width / 2 - camera.x * scale,
        canvas.height / 2 - camera.y * scale,
      );
    }
    const veil = A.canvas(1, 1);
    // Surcouche locale : aucune sélection ni animation dans la scène transmise.
    let marks=new Set(), tap=null;
    const effects=new Map();
    const targetPawns=()=>mj?[...visiblePawns(),...(data.enemies||[]).filter(p=>p.permanent&&uncovered(p.x,p.y))]:visiblePawns();
    const pawnId=p=>p.type==='hero' ? (p.hero||p.id) : p.id;
    // Contrôle visuel supplémentaire au point cliqué, y compris au bord du voile.
    function uncovered(x,y) {
      if (mj) return true;
      for (let i=scene.items.length-1;i>=0;i--) {
        const zone=scene.items[i];
        if (zone.type!=='zone') continue;
        const path=new Path2D();
        for (const [px,py] of zone.outline) path.lineTo(px,py);
        path.closePath();
        ctx.save();
        ctx.resetTransform();
        const inside=ctx.isPointInPath(path,x,y,'evenodd');
        ctx.restore();
        if (inside) return zone.reveal;
      }
      return !scene.fog;
    }
    // Projection éphémère. Ne jamais enregistrer l’apparence dans la scène du MJ.
    function appearance(p){
      const skin=p.type==='hero' && data?.skins?.[p.id];
      return skin?{...p,w:skin.w,h:skin.w,portrait:Personal.face(skin.portrait)}:p;
    }
    function visiblePawns() {
      if (!data?.active || !scene) return [];
      return [...scene.items.filter(p=>p.type==='hero' && !p.hidden).map(appearance),...(data.enemies||[]).filter(p=>!p.pet&&!p.npc)].filter(p=>uncovered(p.x,p.y));
    }
    let highlighted=null;
    pawns.highlight=id=>{highlighted=id;draw();};
    pawns.piece=id=>{
      if(!id || mj || !data?.active || !scene)return;
      const p=data.enemies?.find(v=>v.id===id&&!v.pet&&!v.npc);
      if(!p||!uncovered(p.x,p.y))return;
      const bounds=canvas.getBoundingClientRect();
      return {x:p.x,y:p.y,board:data.id,bounds,radius:p.w*camera.z/2,
        cx:bounds.left+bounds.width/2+(p.x-camera.x)*camera.z,
        cy:bounds.top+bounds.height/2+(p.y-camera.y)*camera.z};
    };
    function attackAt(x,y){
      if(mj||!pawns.active||!data?.active||!scene||!uncovered(x,y))return;
      return data.enemies?.findLast(p=>!p.pet&&!p.npc&&Math.hypot(p.x-x,p.y-y)<=p.w/2&&uncovered(p.x,p.y)&&pawns.canAttack?.(p.id));
    }
    function positionEffects() {
      if (!effects.size) return;
      const visible=visiblePawns();
      for (const [id,badge] of effects) {
        const p=visible.find(o=>pawnId(o)===id);
        if (!p || badge.board!==data.id) {
          badge.remove();
          effects.delete(id);
          continue;
        }
        badge.style.left=canvas.clientWidth/2+(p.x-camera.x)*camera.z+'px';
        badge.style.top=canvas.clientHeight/2+(p.y-camera.y)*camera.z+'px';
        badge.style.setProperty('--diameter',clamp(p.w*camera.z+12,32,260)+'px');
      }
    }
    pawns.flash=(id,text,style)=>{
      if (stopped) return;
      if (/^[+−]/.test(text) || text==='Esquive') return pawns.impact?.(id,text,style);
      if (!visiblePawns().some(p=>pawnId(p)===id)) return;
      const badge=el('span','pawn-effect',text);
      badge.board=data.id;
      effects.get(id)?.remove();
      effects.set(id,badge);
      host.append(badge);
      positionEffects();
      setTimeout(()=>{
        if (effects.get(id)===badge) effects.delete(id);
        badge.remove();
      },1250);
    };
    pawns.threat=()=>{
      const mine=visiblePawns().find(p=>p.mine);
      if (mine) pawns.flash(mine.id,'Cible');
    };
    pawns.mark=ids=>{
      if (ids.size===marks.size && [...ids].every(id=>marks.has(id))) return;
      marks=new Set(ids);
      draw();
    };
    // Côté joueur, ne consulter que les pions de la projection active.
    // Les annonces publiques ne portent pas toujours d'identifiant. Ignorer les homonymes.
    pawns.event=({kind,payload})=>{
      if(payload.style && kind==='damage'){
        if(payload.enemy && !mj && payload.applied>0) pawns.flash(payload.enemy,'−'+payload.applied,'magic');
        if(payload.avoided){
          if(payload.enemy)pawns.flash(payload.enemy,'Esquive');
          else pawns.byName?.(payload.targetName,'Esquive',true);
        }
        if(!payload.enemy && mj && payload.applied>0)pawns.byName?.(payload.targetName,'−'+payload.applied,true);
        return;
      }
      if (mj || !['combat','damage','roll','reroll'].includes(kind)) return;
      if (kind==='combat' && payload.enemy) {
        if (payload.applied>0) pawns.flash(payload.enemy,'−'+payload.applied,payload.style);
        return;
      }
      const all=visiblePawns();
      const byName=(name,caption,hero)=>{
        if (caption==='Esquive' || caption.startsWith('−')) return pawns.byName?.(name,caption,hero);
        const matches=all.filter(p=>p.name?.trim()===name && (hero==null || (p.type==='hero')===hero));
        if (matches.length===1) pawns.flash(pawnId(matches[0]),caption);
      };
      if (payload.attack_label && payload.attack_label!=='Sort libre') byName(payload.name,'Attaque',true);
      const text=(payload.text||'').replace(/ · Coup critique$/,'').split(' · ').slice(-2).join(' · ');
      const strike=text.match(/^(.+) attaque (.+) avec .+ · (?:réussite|échec)/);
      if (strike) {
        byName(strike[1],'Attaque',true);
        byName(strike[2],'Cible',false);
      }
      const monster=text.match(/^(.+) attaque · (?:réussite|échec)/);
      if (monster && monster[1]!=='Un adversaire masqué') byName(monster[1],'Attaque',false);
      const damage=text.match(/^(.+) · ([1-9]\d*) dégâts appliqués$/);
      if (damage) byName(damage[1],'−'+damage[2],false);
      const direct=text.match(/^(.+) subit ([1-9]\d*) dégâts\.$/);
      if (direct) byName(direct[1],'−'+direct[2],false);
      if (text.endsWith(' esquive.') && !text.endsWith(' son esquive.')) byName(text.split(' · ').at(-1).slice(0,-' esquive.'.length),'Esquive');
    };
    pawns.redraw=()=>{
      if(!pawns.aim)canvas.style.cursor=tool==='pan'?'grab':tool==='select'?'default':'crosshair';
      draw();
    };
    let backdrop;
    function draw() {
      if (stopped || !canvas.width) return;
      positionEffects();
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!scene) return;
      const active=drag?.kind==='draw' && drawing(tool) ? drag.id : null;
      const fast=active || (previews.size && !drag) || drag?.kind==='enemy' || (drag?.kind==='move' && item()?.type==='hero');
      const key=fast && [canvas.width,canvas.height,camera.x,camera.y,camera.z,active].join('/');
      if(!fast)backdrop=null;
      if(key && backdrop?.key===key){
        ctx.drawImage(backdrop.img,0,0);
        transform(ctx);
      }else{
        transform(ctx);
        for(const [cellKey,img] of tiles){
          const [x,y]=cellKey.split(',').map(n=>Number(n)*A.size);
          ctx.drawImage(img,x,y,A.size,A.size);
        }
        if(mj)for(const o of scene.items){
          if(A.layer(o)!==0 || o.id===active)continue;
          ctx.globalAlpha=o.hidden?0.38:1;
          A.paint(ctx,o,images);
        }
        ctx.globalAlpha=1;
        if(key){
          const img=A.canvas(canvas.width,canvas.height);
          img.getContext('2d').drawImage(canvas,0,0);
          backdrop={key,img};
        }
      }
      if(active && scene.items.at(-1)?.id===active)A.paint(ctx,scene.items.at(-1),images);
      if(previews.has('ink'))A.paint(ctx,previews.get('ink').object,images);
      const sorted=scene.items;
      if (scene.grid && camera.z > 0.14) {
        const w = canvas.clientWidth / camera.z,
          h = canvas.clientHeight / camera.z;
        ctx.beginPath();
        ctx.strokeStyle = '#55381855';
        ctx.lineWidth = 1 / camera.z;
        for (let x = Math.floor((camera.x - w / 2) / cell) * cell; x < camera.x + w / 2; x += cell) {
          ctx.moveTo(x, camera.y - h / 2);
          ctx.lineTo(x, camera.y + h / 2);
        }
        for (let y = Math.floor((camera.y - h / 2) / cell) * cell; y < camera.y + h / 2; y += cell) {
          ctx.moveTo(camera.x - w / 2, y);
          ctx.lineTo(camera.x + w / 2, y);
        }
        ctx.stroke();
      }
      for (const o of sorted.filter((o) => o.type === 'hero')) {
        ctx.globalAlpha = o.hidden ? 0.38 : 1;
        const tint=HeroColors.canvas(mj?data?.hero_ranks?.[o.hero]:o.journal_rank);
        A.paint(ctx,{...appearance(tint?{...o,color:tint}:o),...previews.get(o.id)?.object,grey:data?.grey?.includes(o.id)},images);
      }
      ctx.globalAlpha = 1;
      // Calque indépendant : jamais dans scene, les tuiles, l’historique ou les copies.
      for (const enemy of data?.enemies || []) {
        const pos = drag?.enemy?.id === enemy.id ? drag.enemy : enemy;
        A.paint(ctx, { ...pos, type:'token', h:enemy.w, symbol:enemy.symbol||(enemy.npc?'♞':'☠'), color:enemy.pet?'#72cd93':enemy.color||enemyColor(enemy.journal_slot)||'#eb453c' }, images);
        if (mj && enemy.npc && selected===enemy.id) {
          ctx.save();
          ctx.strokeStyle='#00767b';
          ctx.lineWidth=3/camera.z;
          ctx.beginPath();
          ctx.arc(pos.x,pos.y,pos.w/2+3/camera.z,0,Math.PI*2);
          ctx.stroke();
          ctx.restore();
        }
        if(enemy.pet){
          ctx.save();
          ctx.fillStyle='#241a12';ctx.fillRect(pos.x-pos.w/2,pos.y+pos.w/2,pos.w,7);
          ctx.fillStyle='#73d58a';ctx.fillRect(pos.x-pos.w/2,pos.y+pos.w/2,pos.w*pos.hp/pos.cap,7);
          ctx.restore();
        }
      }
      if(data?.active) (pawns.aim||pawns.preview)?.draw(ctx,visiblePawns(),data.id,camera.z,uncovered);
      pawns.positionActions?.();
      if (marks.size || highlighted) {
        ctx.save();
        ctx.strokeStyle='#ffdd75';
        ctx.lineWidth=3/camera.z;
        ctx.setLineDash([9/camera.z,4/camera.z]);
        for (const p of targetPawns()) {
          if (!marks.has(pawnId(p)) && highlighted!==pawnId(p)) continue;
          ctx.beginPath();
          ctx.arc(p.x,p.y,p.w/2+5/camera.z,0,Math.PI*2);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (scene.fog || sorted.some((o) => o.type === 'zone')) {
        const v = veil.getContext('2d');
        v.resetTransform();
        v.clearRect(0, 0, veil.width, veil.height);
        transform(v);
        A.mask(v, scene);
        ctx.save();
        ctx.resetTransform();
        ctx.globalAlpha = mj ? 0.53 : 1;
        ctx.drawImage(veil, 0, 0);
        ctx.restore();
      }
      if (mj) {
        ctx.lineWidth = 1.5 / camera.z;
        ctx.setLineDash([6 / camera.z, 4 / camera.z]);
        for (const o of sorted) {
          if (o.type === 'zone') {
            ctx.strokeStyle = o.reveal ? '#297754' : '#922e25';
            A.path(ctx, o.outline);
            ctx.closePath();
            ctx.stroke();
          }
          if (o.id === selected || o.hidden) {
            ctx.save();
            ctx.translate(o.x, o.y);
            ctx.rotate(((o.angle || 0) * Math.PI) / 180);
            ctx.strokeStyle = o.id === selected ? '#00767b' : '#9a253c';
            ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
            ctx.restore();
          }
        }
        ctx.setLineDash([]);
      }
    }
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = veil.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = veil.height = Math.round(canvas.clientHeight * ratio);
      draw();
    });
    resize.observe(canvas);
    async function decodeBatch(keys, work) {
      let cursor = 0;
      async function worker() {
        while (!stopped && cursor < keys.length) await work(keys[cursor++]);
      }
      await Promise.all(Array.from({ length: Math.min(4, keys.length) }, worker));
    }
    // Les portraits ne sont ni des tuiles de brouillard ni des éléments du décor.
    // Ne jamais retenir la projection autorisée pour une illustration optionnelle.
    const decoding=new Set(), failedPortraits=new Set();
    function portraitsOf(items){
      const batch=[];
      for(const {portrait:src} of items){
        if(!src||images.has(src)||decoding.has(src)||failedPortraits.has(src))continue;
        decoding.add(src);batch.push(src);
      }
      if(!batch.length)return;
      decodeBatch(batch,async src=>{
        try{
          const img=await A.decode(src);
          if(!stopped)images.set(src,img);
        }catch{failedPortraits.add(src);}
        finally{decoding.delete(src);}
      }).then(()=>{if(!stopped){backdrop=null;draw();}});
    }
    async function loadImages(doc) {
      const ids = !mj ? [] : [...new Set(doc.items.map((o) => o.asset).filter((id) => id && !images.has(id)))];
      for (const id of ids) {
        const row = await read(
          db.from('board_assets').select('image').eq('campaign_id', campaign.id).eq('id', id).single(),
        );
        images.set(id, await A.decode(row.image));
      }
      portraitsOf(doc.items);
    }
    function focusPawn(focusEnemy) {
        const token=focusEnemy && data?.enemies?.find(e=>e.id===focusEnemy);
        if (token && (Math.abs(token.x-camera.x)*camera.z > canvas.clientWidth/2 ||
                      Math.abs(token.y-camera.y)*camera.z > canvas.clientHeight/2)) {
          camera.x=token.x;
          camera.y=token.y;
        }
    }
    // Une seule mutation en vol. Le canevas reste local, data.scene est la base acquittée.
    const queue = [];
    const drawing = type => ['pen','line','rect','circle','arrow'].includes(type);
    let sending=false, retryTimer, deferred, gap=false, failures=0, warning='';
    const health = state => session?.clock?.boardStatus?.(state);
    // Aperçus non fiables, jamais utilisés pour le ciblage, les collisions ou les écritures.
    const previews=new Map();
    let live, expiry, liveFrame, sent=-Infinity, sequence=0;
    const clearBoard=()=>data?.active && !scene.fog && !scene.items.some(o=>o.type==='zone');
    function preview(){
      if(live?.state!=='joined' || !drag || performance.now()-sent<85 || !clearBoard())return;
      const payload={board:data.id,revision:data.revision,seq:++sequence};
      if(mj && drag.kind==='draw' && drawing(tool)){
        const o=scene.items.at(-1);
        if(o?.id!==drag.id || o.hidden)return;
        const step=Math.ceil(o.points.length/96);
        Object.assign(payload,{type:o.type,x:o.x,y:o.y,w:o.w,h:o.h,color:o.color,weight:o.weight,
          points:o.points.filter((_,i)=>i%step===0 || i===o.points.length-1)});
      }else if(!mj && drag.kind==='move' && item()?.mine && !scene.locked && !item().locked){
        const {id,x,y}=item();
        Object.assign(payload,{type:'move',id,x,y,fromX:drag.fromX,fromY:drag.fromY});
      }else return;
      sent=performance.now();
      live.send({type:'broadcast',event:'gesture',payload}).catch(()=>{});
    }
    function repaintLive(){
      if(!moveFrame && !liveFrame)liveFrame=requestAnimationFrame(()=>{liveFrame=null;draw();});
    }
    function receive({payload:p}){
      session.clock?.event?.();
      if(stopped || !clearBoard() || p?.board!==data.id || !Number.isSafeInteger(p.seq) ||
         !Number.isSafeInteger(p.revision) || ![p.x,p.y].every(Number.isFinite))return;
      let key,object;
      if(p.type==='move'){
        const token=scene.items.find(o=>o.id===p.id && o.type==='hero');
        if(!token || token.hidden || token.locked || token.mine || scene.locked ||
           token.x!==p.fromX || token.y!==p.fromY || selected===p.id)return;
        key=p.id;
        object={x:p.x,y:p.y};
      }else{
        if(mj || !drawing(p.type) || p.revision<data.revision ||
           ![p.w,p.h,p.weight].every(n=>Number.isFinite(n)&&n>0&&n<=100000) ||
           !/^#[a-f0-9]{6}$/i.test(p.color) || !Array.isArray(p.points) ||
           p.points.length<2 || p.points.length>97 ||
           !p.points.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)))return;
        key='ink';
        object={type:p.type,x:p.x,y:p.y,w:p.w,h:p.h,angle:0,weight:Math.min(50,p.weight),color:p.color,points:p.points};
      }
      if(previews.get(key)?.seq>=p.seq)return;
      previews.set(key,{object,fromX:p.fromX,fromY:p.fromY,seq:p.seq,until:performance.now()+1400});
      repaintLive();
      if(!expiry)expiry=setTimeout(function expire(){
        for(const [id,p] of previews)if(p.until<=performance.now())previews.delete(id);
        expiry=previews.size?setTimeout(expire,200):null;
        if(!stopped)repaintLive();
      },1400);
    }
    if(session && db.channel)live=db.channel('dc-board:'+session.id,{config:{private:true,broadcast:{self:false}}})
      .on('broadcast',{event:'gesture'},receive).subscribe(state=>{
        if(!stopped)session.clock?.previewStatus?.(state);
      });
    function merging(){
      return drag && (mj ? drag.kind==='draw' && drawing(tool) : drag.kind==='move' && item()?.mine);
    }
    function deferRead(){
      if (deferred || stopped) return;
      deferred=setTimeout(()=>{
        deferred=null;
        if (busy || loading || (drag && !merging())) deferRead();
        else refresh(data?.id,gap);
      },90);
    }
    function pendingScene(){
      const local=clone(data.scene);
      for(const {change} of queue){
        if(change.stroke) local.items.push(change.stroke);
        else {
          const token=local.items.find(o=>o.id===change.id);
          if(token) Object.assign(token,{x:change.x,y:change.y});
        }
      }
      return local;
    }
    function enqueue(change){
      queue.push({board:data.id,change});
      busy=true;
      if(loading) { version++; loading=false; deferRead(); }
      draw();
      if(!retryTimer) drain();
      else notify(queue.length+' geste(s) en attente de connexion');
    }
    async function drain(){
      if(sending || stopped || !queue.length)return;
      clearTimeout(retryTimer);
      retryTimer=null;
      sending=true;
      health('sync');
      try{
        while(queue.length && !stopped){
          const {board,change}=queue[0], before=data.scene;
          const {stroke}=change;
          let payload=change, next;
          if(stroke){
            next={...before,items:[...before.items,clone(stroke)]};
            payload={stroke,pixels:data.pixels,tiles:A.tiles(before,next,images,stroke)||{}};
          }
          const call=db.rpc('board_gesture',{...params,p_board:board,p_revision:data.revision,p_data:payload});
          const {data:ack,error}=await (call.abortSignal?.(AbortSignal.timeout(9000))||call);
          if(stopped)return;
          if(error)throw error;
          if(ack.rebase){
            // Autre éditeur du fond : recalculer les tuiles sur sa dernière version.
            const fresh=await read(db.rpc('board_read',{...params,p_board:board}));
            if(!fresh?.active || fresh.id!==board)throw Error('Tableau inactif');
            await loadImages(fresh.scene);
            if(stopped)return;
            data=fresh;
            const held=drag?.kind==='draw' && scene.items.at(-1)?.id===drag.id ? scene.items.at(-1) : null;
            scene=pendingScene();
            if(held)scene.items.push(held);
            backdrop=null;
            undo=[]; redo=[];
            gap=true;
            continue;
          }
          queue.shift();
          failures=0;
          gap ||= ack.replay || ack.revision!==data.revision+1;
          data.revision=ack.revision;
          if(stroke){
            if(!ack.replay){undo.push(before);if(undo.length>35)undo.shift();}
            redo=[];
            data.decor=null;
            data.scene=next;
            data.pixels=ack.pixels;
          }else{
            // Conserver l'empreinte des tuiles réellement décodées par le joueur.
            gap ||= data.pixels!==ack.pixels;
            const token=before.items.find(o=>o.id===change.id);
            Object.assign(token,{x:ack.x,y:ack.y});
            if(!drag && !queue.length)Object.assign(scene.items.find(o=>o.id===change.id),{x:ack.x,y:ack.y});
          }
          session.clock?.emit('board');
        }
      }catch(e){
        if(stopped)return;
        if(e.code==='P0001'||e.code==='42501'||e.code==='PGRST202'||e.message==='Tableau inactif' ||
           /Trop de surface|Tuiles trop lourdes/.test(e.message)){
          warning='Non enregistré · '+queue.length+' geste(s) · '+e.message;
          queue.length=0;
          gap=true;
          cancel();
        }else{
          notify('En attente · '+queue.length+' geste(s) non enregistrés · '+e.message);
          health('error');
          retryTimer=setTimeout(drain,Math.min(15000,800*2**Math.min(5,failures++)));
        }
      }finally{
        sending=false;
        if(!stopped && !queue.length){
          busy=false;
          health('');
          notify();
          if(gap)deferRead();
          if(!drag){update();draw();}
        }
      }
    }
    function resync(){
      if(failedPortraits.size){
        failedPortraits.clear();
        portraitsOf([...(data?.enemies||[]),...(scene?.items||[])]);
      }
      if(queue.length)drain();
      deferRead();
    }
    function protect(e){
      if(queue.length){e.preventDefault();e.returnValue='';}
    }
    pawns.pending=()=>queue.length+Number(busy&&!queue.length);
    pawns.resync=resync;
    window.addEventListener('online',resync);
    window.addEventListener('beforeunload',protect);
    async function refresh(id = data?.id, force = false, afterWrite = false, focusEnemy = null) {
      if(stopped || (!force && (document.hidden || !navigator.onLine) && !focusEnemy))return;
      if(queue.length || (!force && (busy || loading || (drag && !merging()))))return deferRead();
      // Cette lecture couvre aussi les invalidations déjà en attente.
      clearTimeout(deferred);
      deferred=null;
      force ||= gap;
      const request = ++version;
      loading = true;
      try {
        const fetchBoard = async () => {
          const query=db.rpc(mj && session ? 'board_live_read' : 'board_read', {
            ...params,
            p_board: id || null,
            p_revision: force ? null : (data?.revision ?? null),
            p_pixels: data?.pixels || null,
            p_known: { ...data?.versions, enemyHash:data?.enemyHash, decor:data?.decor },
          });
          const row=await read(query.abortSignal?.(AbortSignal.timeout(12000))||query);
          if(row?.heroes && request===version){
            const heroes=new Map(row.heroes.map(o=>[o.id,o]));
            row.scene.items=data.scene.items.map(o=>o.type==='hero'?heroes.get(o.id):o);
            delete row.heroes;
          }
          return row;
        };
        let next = await fetchBoard();
        if (stopped || request !== version) return;
        // Après écriture, relire une seule fois sans rejouer la mutation.
        // Un autre tableau actif possède sa propre suite de révisions.
        const stale = (row) => row?.unchanged || (row && row.id === data?.id &&
          (!Number.isSafeInteger(row.revision) || row.revision <= data.revision));
        if (afterWrite && stale(next)) {
          next = await fetchBoard();
          if (stopped || request !== version) return;
          if (stale(next)) throw Error('Nouvelle révision indisponible. Actualisation nécessaire.');
        }
        if (focusEnemy && id && (!next || (!next.unchanged && !next.active)))
          return refresh(null,true,false,focusEnemy);
        if (next?.enemies) {
          if(data?.id===(next.id||id) && next.enemies.some(p=>p.pet && p.portrait==='assets/nature/a11.webp' && !data.enemies?.some(old=>old.id===p.id)))
            Nature.burst('assets/nature/a11.webp','roots');
          await loadImages({items:[...next.enemies,...Object.values(next.skins||{}).map(v=>({portrait:Personal.face(v.portrait)}))]});
          if (stopped || request !== version) return;
          if (drag && !merging()) return deferRead();
        }
        if (next?.unchanged) {
          if(data&&host.dataset.phase==='retry')phase('ready');
          if (next.enemies && data) {
            data.grey=next.grey;data.skins=next.skins;
            data.enemies=next.enemies;
            if (mj && selected && !item()) update();
            data.enemyHash=next.enemyHash;
          }
          if (next.enemies || focusEnemy) {
            focusPawn(focusEnemy);
            draw();
          }
          health('');
          if (note.dataset.network) notify();
          return;
        }
        const pictures = new Map();
        const hasTiles = !!next?.tiles;
        if (next) {
          if (!mj) {
            if (!hasTiles && (data?.id !== next.id || data.pixels !== next.pixels))
              throw Error('Projection incomplète, rechargement…');
            next.scene.items = next.scene.items.filter(
              (o) => o.type === 'zone' || (o.type === 'hero' && !o.hidden),
            );
            for (const o of next.scene.items) delete o.asset;
          }
          await loadImages(next.scene);
          if (next.tiles) {
            await decodeBatch(Object.keys(next.versions), async key => {
              if (request !== version) return;
              const src = next.tiles[key];
              const cached = data?.id === next.id && data.versions?.[key] === next.versions[key];
              if (!src && !(cached && tiles.has(key))) throw Error('Tuile absente, rechargement…');
              pictures.set(key, src ? await A.decode(src) : tiles.get(key));
            });
            delete next.tiles;
          } else next.versions = data?.versions;
        }
        if (stopped || request !== version) return;
        if (drag && !merging()) return deferRead();
        if (focusEnemy && !next) {
          notify('Activez un tableau pour y placer les ennemis révélés.');
          return;
        }
        gap=false;
        health('');
        const swapped = data?.id !== next?.id;
        // Intégrer le fond et les autres pions sans retirer le geste local.
        const local=merging() && !swapped && next?.active;
        const held=local && (mj ? scene.items.at(-1) : item());
        if(drag && !local){gap=true;return deferRead();}
        if (swapped) {
          for (const badge of effects.values()) badge.remove();
          effects.clear();
        }
        if (swapped && data) cameras.set(data.id, camera);
        if (hasTiles || swapped) tiles = pictures;
        const sameDecor=!swapped && next?.decor && next.decor===data?.decor;
        const heroes=doc=>doc.items.filter(o=>o.type==='hero');
        if (swapped || !(sameDecor ? same(heroes(next.scene),heroes(data.scene)) : same(next?.scene,data?.scene))) {
          if(!local)selected = null;
          undo = [];
          redo = [];
        }
        if (swapped) camera = cameras.get(next?.id) || origin();
        if (!mj && next?.framing && next.framing.key !== data?.framing?.key) {
          const frame = next.framing.camera;
          camera = {
            x: frame.x,
            y: frame.y,
            z: clamp(Math.min(canvas.clientWidth / frame.w, canvas.clientHeight / frame.h), 0.04, 10),
          };
        }
        if(swapped || next?.scene.fog || next?.scene.items.some(o=>o.type==='zone'))previews.clear();
        else for(const [id,p] of previews){
          if(id==='ink'){
            if(next?.pixels!==data?.pixels)previews.delete(id);
          }else{
            const token=next?.scene.items.find(o=>o.id===id);
            if(!token || token.hidden || token.locked || next.scene.locked ||
               token.x!==p.fromX || token.y!==p.fromY)previews.delete(id);
          }
        }
        // Les objets du décor local restent indépendants de la base acquittée.
        if(sameDecor && local && mj){
          const byId=new Map(heroes(next.scene).map(o=>[o.id,clone(o)]));
          scene={...next.scene,items:scene.items.slice(0,next.scene.items.length)
            .map(o=>o.type==='hero'?byId.get(o.id):o)};
        }else scene=clone(next?.scene || null);
        if(!sameDecor && (mj || swapped || hasTiles))backdrop=null;
        data = next;
        phase(data?"ready":"empty");
        if(local && mj && held?.id===drag.id)scene.items.push(held);
        if(local && !mj){
          const token=item();
          if(!token?.mine || token.locked || scene.locked ||
             token.x!==drag.fromX || token.y!==drag.fromY){
            drag=null;
            selected=null;
            warning='Déplacement annulé · position ou autorisation modifiée';
          }else Object.assign(token,{x:held.x,y:held.y});
        }
        if (swapped && next && !cameras.has(next.id) && (mj || !next.framing)) center();
        focusPawn(focusEnemy);
        if (!next) notify(mj ? 'Ouvrez le gestionnaire de tableaux.' : 'Aucun tableau actif');
        else notify();
        update();
        draw();
      } catch (e) {
        if (request !== version) {
          return;
        }
        if(!data||host.dataset.phase==='loading')phase('retry');
        health('error');
        const offline=!navigator.onLine || e.code==='57014' || e.status>=500 || e.status===429 || /offline|failed to fetch|networkerror|timeout|load failed|aborted/i.test(e.message);
        if(offline && !afterWrite){
          notify('Connexion interrompue · nouvelle tentative automatique');
          note.dataset.network='1';
          return;
        }
        if (!mj || afterWrite) {
          if(data)cameras.set(data.id,camera);
          // Ne pas laisser une projection périmée après un refus ou un décodage incomplet.
          drag = null;
          clearMeasure();
          pointers.clear();
          images.clear();
          scene = data = null;
          tiles.clear();
          update();
          draw();
        }
        report(e);
        note.dataset.network = '1';
      } finally {
        if (request === version) loading = false;
      }
    }
    async function rpc(action, payload) {
      // Une révision acquittée peut contenir un déplacement distant encore absent du canevas.
      if(gap && action==='save')throw Error('Version périmée');
      const result=await read(
        db.rpc('board_edit', {
          ...params,
          p_action: action,
          p_board: data?.id || null,
          p_revision: data?.revision ?? null,
          p_data: payload,
        }),
      );
      session?.clock?.emit('board');
      return result;
    }
    async function removeNpc(pawn) {
      if (!mj || busy || !pawn.npc || !pawn.stamp) return;
      const board=data.id, {id,stamp}=pawn;
      if (!await window.confirmAction('Retirer « '+pawn.name+' » du tableau ? Sa fiche restera dans la bibliothèque.')) return;
      if (stopped || busy || board!==data?.id) return;
      busy=true;
      version++;
      loading=false;
      try {
        await NpcLibrary.rpc(campaign.id,'remove',{board,id,stamp});
        selected=null;
        session?.clock?.emit('board');
        session?.clock?.emit('combat');
        await refresh(board,true);
        update();
        notify('Pion retiré du tableau');
      } catch (error) {
        await refresh(board,true).catch(report);
        report(error);
      } finally { busy=false; }
    }
    async function moveEnemy(payload) {
      busy=true;
      version++;
      loading=false;
      try {
        if(payload.npc){
          await NpcLibrary.rpc(campaign.id,'move',{...payload,board:data.id});
          session?.clock?.emit('board');
        }else await rpc(payload.pet?'pet_move':'enemy_move',payload);
        await refresh(data.id,true);
      } catch (e) {
        await refresh(data.id,true);
        report(e);
      } finally { busy=false; }
    }
    async function admin(action, payload = {}) {
      if (busy||stopped) return;
      switching=true;phase('loading');
      busy = true;
      version++;
      loading = false;
      try {
        const id = await rpc(action, payload);
        await refresh(id, true, true);
      } catch (e) {
        await refresh(null, true);
        report(e);
      } finally {
        switching=false;phase(data?'ready':'retry');
        busy = false;
      }
    }
    async function commit(next, mode = 'edit', move = null) {
      if (busy || !data || stopped) return;
      const before = data.scene;
      if (same(before, next)) return;
      busy = true;
      version++;
      loading = false;
      notify('Sauvegarde…');
      try {
        for (const o of next.items) if (o.type === 'zone' && mj) o.outline = A.outline(o);
        if (move) {
          await rpc('move', move);
          return await refresh(data.id, true, true);
        } else {
          await loadImages(next);
          const patch = A.tiles(before, next, images);
          await rpc('save', { scene: next, tiles: patch });
          if (mode === 'undo') {
            undo.pop();
            redo.push(before);
          } else {
            undo.push(before);
            if (undo.length > 35) undo.shift();
            if (mode === 'redo') redo.pop();
            else redo = [];
          }
          data.decor=null;
          data.scene = next;
          data.revision++;
          scene = clone(next);
        }
        notify();
      } catch (e) {
        scene = clone(before);
        await refresh(data.id, true);
        notify(
          e.message.includes('périmée')
            ? 'Tableau modifié ailleurs. Vérifiez la nouvelle version et réessayez.'
            : 'Non enregistré · ' + e.message,
        );
      } finally {
        busy = false;
        update();
        draw();
      }
    }
    function edit(fn) {
      if (!scene || busy) return;
      const next = clone(scene);
      fn(
        next,
        next.items.find((o) => o.id === selected),
      );
      return commit(next);
    }
    function add(o) {
      if (!scene || busy) return;
      setTool('select');
      selected = o.id;
      return edit((s) => s.items.push(o));
    }
    function base(type) {
      return {
        id: uid(),
        type,
        x: snap(camera.x),
        y: snap(camera.y),
        w: 80,
        h: 80,
        angle: 0,
        color: color.value,
        weight: +weight.value,
      };
    }
    async function manage() {
      if (busy||listing||stopped) return;
      listing=true;
      let rows;
      try{rows=await read(
        db.from('boards').select('id,title,active').eq('campaign_id', campaign.id).order('title'),
      );
      }finally{listing=false}
      if(stopped||busy)return;
      modal('Tableaux de campagne', (d, act) => {
        for (const row of rows) {
          const b = act((row.active ? '● ' : '') + row.title, async () => {
            d.close();
            if (busy) return;
            busy = true;
            try {
              switching=true;phase('loading');
              await refresh(row.id, true);
            } finally {
              switching=false;
              phase(data?'ready':'retry');
              busy = false;
            }
          });
          b.classList.toggle('chosen', row.id === data?.id);
          d.append(b);
        }
        const command = (label, action, value) =>
          act(label, () => {
            d.close();
            ask(label, value, (title) => admin(action, { title }));
          });
        d.append(el('hr'), command('Nouveau tableau', 'create', ''));
        if (!data) return;
        d.append(
          el('h4', '', data.title),
          command('Renommer', 'rename', data.title),
          command('Dupliquer', 'duplicate', data.title + ' · copie'),
        );
        if (!data.active)
          d.append(
            act('Activer pour les joueurs', () => {
              d.close();
              return admin('activate', {camera:view()});
            }),
          );
        d.append(
          act('Supprimer', async () => {
            d.close();
            if (await window.confirmAction('Supprimer « ' + data.title + ' » et son contenu ?'))
              await admin('delete');
          }),
        );
      });
    }
    async function asset(file) {
      const id = uid(),
        image = await A.compress(file);
      const img = await A.decode(image);
      try {
        await read(db.from('board_assets').insert({ id, campaign_id: campaign.id, image }));
      } catch {
        throw Error('Image non enregistrée. Vérifiez la connexion, les droits et le volume disponible.');
      }
      images.set(id, img);
      return id;
    }
    function importImage() {
      const target = data.id;
      modal('Importer une carte', (d, act) => {
        const file = field(d, 'PNG, JPEG ou WebP · 16 Mo maximum', '', 'file');
        file.accept = 'image/png,image/jpeg,image/webp';
        const url = field(d, 'Ou URL HTTPS directe, avec partage CORS', '', 'url');
        const save = act('Importer', async () => {
          save.disabled = true;
          try {
            const source = file.files[0] || (url.value && (await A.remote(url.value)));
            if (!source) throw Error('Sélectionnez une image');
            const id = await asset(source);
            if (stopped || !d.open || target !== data?.id) return;
            const img = images.get(id),
              scale = Math.min(1, 1800 / Math.max(img.width, img.height));
            d.close();
            await add({ ...base('image'), asset: id, w: img.width * scale, h: img.height * scale });
          } catch (e) {
            throw Error(
              e.message === 'Failed to fetch' ? 'URL inaccessible. Essayez un fichier local.' : e.message,
            );
          } finally {
            save.disabled = false;
          }
        });
        d.append(save);
      });
    }
    function npcLibrary() {
      NpcLibrary.open(campaign.id,{host,view:pawns.camera,session:session?.id,changed:action=>{
        if(stopped)return;
        session?.clock?.emit('board');
        if(action!=='place')session?.clock?.emit('combat');
        if(pawns.libraryChanged)pawns.libraryChanged();
        else refresh().catch(report);
      }});
    }
    async function library() {
      const heroes=await read(
          db
            .from('characters')
            .select('id,first_name,last_name,portrait_url')
            .eq('campaign_id', campaign.id)
            .eq('status', 'active'),
        );
      modal('Pions de la campagne', (d, act) => {
        d.append(el('h4', '', 'Aventuriers'));
        for (const hero of heroes) {
          const label = [hero.first_name, hero.last_name].filter(Boolean).join(' ');
          const place = act(label, async () => {
            const old = scene.items.find((o) => o.hero === hero.id);
            let portrait = null;
            if (hero.portrait_url) {
              const blob = await read(db.storage.from('character-portraits').download(hero.portrait_url));
              portrait = await A.compress(blob, 180);
            }
            if (!d.open) return;
            d.close();
            if (old) {
              selected = old.id;
              camera.x = old.x;
              camera.y = old.y;
              update();
              draw();
              if (old.portrait !== portrait) await edit((s, o) => (o.portrait = portrait));
            } else await add({ ...base('hero'), name: label, hero: hero.id, portrait, color: '#dfc18a' });
          });
          d.append(place);
        }
        d.append(act('Bibliothèque de personnages',()=>{d.close();npcLibrary();}));
      });
    }
    function settings() {
      modal('Réglages du tableau', (d, act) => {
        for (const [key, label] of [
          ['grid', 'Quadrillage'],
          ['snap', 'Aimantation · centre des cases'],
          ['locked', 'Bloquer les déplacements joueurs'],
        ])
          d.append(
            act((scene[key] ? '✓ ' : '○ ') + label, () => {
              d.close();
              return edit((s) => (s[key] = !s[key]));
            }),
          );
        d.append(el('h4', '', 'Brouillard de guerre'));
        for (const [fog, label] of [
          [true, 'Tout masquer'],
          [false, 'Tout révéler'],
        ]) {
          d.append(
            act(label, async () => {
              if (
                !(await window.confirmAction(
                  label + ' et remplacer les zones existantes ? Les secrets individuels sont conservés.',
                ))
              )
                return;
              d.close();
              await edit((s) => {
                s.fog = fog;
                s.items = s.items.filter((o) => o.type !== 'zone');
              });
            }),
          );
        }
        for (const [key, label] of [
          ['hide', 'Masquer ▭'],
          ['hideFree', 'Masquer à main levée'],
          ['reveal', 'Révéler ▭'],
          ['revealFree', 'Révéler à main levée'],
        ])
          d.append(
            act(label, () => {
              d.close();
              setTool(key);
            }),
          );
        if (data.active && session)
          d.append(
            el('hr'),
            act('Partager mon cadrage', () => {
              d.close();
              return admin('focus', {
                x: camera.x,
                y: camera.y,
                w: canvas.clientWidth / camera.z,
                h: canvas.clientHeight / camera.z,
              });
            }),
          );
      });
    }
    function layers() {
      modal('Éléments et zones', (d, act) => {
        for (const o of scene.items.slice().reverse()) {
          const title =
            o.name ||
            {
              image: 'Carte',
              rect: 'Rectangle',
              circle: 'Cercle',
              pen: 'Crayon',
              line: 'Ligne',
              arrow: 'Flèche',
              zone: o.reveal ? 'Révélation' : 'Voile',
            }[o.type];
          d.append(
            act((o.hidden ? '◌ ' : '') + (o.locked ? '🔒 ' : '') + title, () => {
              d.close();
              setTool('select');
              selected = o.id;
              camera.x = o.x;
              camera.y = o.y;
              update();
              draw();
            }),
          );
        }
      });
    }
    function setTool(key) {
      pawns.aim?.exit?.();
      tool = key;
      selected = null;
      update();
      draw();
      if (/^(hide|reveal)/.test(tool))
        notify((tool.startsWith('hide') ? 'Masquer' : 'Révéler') + ' · tracez la zone');
      canvas.style.cursor = key === 'pan' ? 'grab' : key === 'select' ? 'default' : 'crosshair';
    }
    function update() {
      name.textContent = data ? (data.active ? '● ' : 'Préparation · ') + data.title : 'Tableaux';
      if (!mj) return;
      tools.hidden = !scene;
      for (const b of tools.querySelectorAll('[data-tool]'))
        b.classList.toggle('chosen', b.dataset.tool === tool);
      historyButtons[0].disabled = !undo.length;
      historyButtons[1].disabled = !redo.length;
      props.replaceChildren();
      const pawn=selected && data?.enemies?.find(p=>p.npc && p.stamp && p.id===selected);
      if (pawn) {
        props.append(button('× Retirer', 'Retirer du tableau · '+pawn.name,()=>removeNpc(pawn)));
        return;
      }
      const o = item();
      if (!o) return;
      const modify = (fn) => edit((s, v) => fn(v, s));
      const btn = (text, title, fn) => props.append(button(text, title, fn));
      btn(o.locked ? '🔒' : '🔓', o.locked ? 'Déverrouiller' : 'Verrouiller', () =>
        modify((v) => (v.locked = !v.locked)),
      );
      if (o.type === 'zone')
        btn(o.reveal ? 'Voiler' : 'Révéler', 'Inverser la zone', () => modify((v) => (v.reveal = !v.reveal)));
      else
        btn(o.hidden ? 'Montrer' : 'Cacher', 'Visibilité individuelle', () =>
          modify((v) => (v.hidden = !v.hidden)),
        );
      if (!o.locked) {
        for (const [factor, label] of [
          [0.8, '−'],
          [1.25, '＋'],
        ])
          btn(label, factor > 1 ? 'Agrandir' : 'Réduire', () =>
            modify((v) => {
              if (Math.max(v.w, v.h) * factor <= 8192 && Math.max(v.w, v.h) * factor >= 4) {
                v.w *= factor;
                v.h *= factor;
              }
            }),
          );
        if (o.type !== 'zone' && !A.token(o))
          btn('↻', 'Rotation de 15°', () => modify((v) => (v.angle = (v.angle + 15) % 360)));
        if (o.type !== 'hero')
          btn('⧉', 'Dupliquer la sélection', () => add({ ...clone(o), id: uid(), x: o.x + cell, y: o.y + cell }));
        if (o.type !== 'hero') {
          btn('⇊', 'Arrière-plan', () =>
            modify((v, s) => {
              s.items.splice(s.items.indexOf(v), 1);
              s.items.unshift(v);
            }),
          );
          btn('⇈', 'Premier plan', () =>
            modify((v, s) => {
              s.items.splice(s.items.indexOf(v), 1);
              s.items.push(v);
            }),
          );
        }
        if (o.name && o.type !== 'hero')
          btn('✎', 'Renommer', () =>
            ask('Modifier le texte', o.name, (value) => modify((v) => (v.name = value))),
          );
        btn('×', 'Retirer du tableau', () => modify((v, s) => s.items.splice(s.items.indexOf(v), 1)));
      }
      btn('✓', 'Désélectionner', () => setTool('select'));
    }
    if (mj) {
      name.title = 'Gestionnaire de tableaux';
      name.onclick = () => manage().catch(report);
      nav.append(name);
      const toggle = button('⚒', 'Afficher ou replier les outils', () => tools.classList.toggle('folded'));
      nav.append(toggle);
      host.append(tools, props);
      for (const [key, icon, title] of [
        ['select', '➤', 'Pointeur · sélectionner ou mesurer'],
        ['pan', '✥', 'Déplacer la caméra'],
        ['pen', '✎', 'Crayon'],
        ['line', '╱', 'Ligne'],
        ['arrow', '➜', 'Flèche'],
        ['rect', '□', 'Rectangle'],
        ['circle', '○', 'Cercle'],
        ['text', 'T', 'Texte'],
        ['erase', '⌫', 'Gomme'],
      ]) {
        const b = button(icon, title, () => setTool(key));
        b.dataset.tool = key;
        tools.append(b);
      }
      color = el('input');
      color.type = 'color';
      color.value = '#923d2c';
      color.title = 'Couleur';
      weight = el('input');
      weight.type = 'range';
      weight.min = 1;
      weight.max = 24;
      weight.value = 4;
      weight.title = 'Épaisseur';
      color.onchange = () => {
        if (item() && !item().locked) edit((s, o) => (o.color = color.value));
      };
      weight.onchange = () => {
        if (item() && !item().locked) edit((s, o) => (o.weight = +weight.value));
      };
      historyButtons = [
        button('↶', 'Annuler la modification', () => commit(clone(undo.at(-1)), 'undo')),
        button('↷', 'Rétablir', () => commit(clone(redo.at(-1)), 'redo')),
      ];
      tools.append(
        color,
        weight,
        button('▧', 'Importer une image', () => importImage()),
        button('♞', 'Pions', library),
        button('📖', 'Bibliothèque de personnages', npcLibrary),
        button('☷', 'Éléments et zones', layers),
        button('◐', 'Brouillard, grille et cadrage', settings),
        ...historyButtons,
      );
      tool = 'select';
    }
    nav.append(
      button('−', 'Zoom arrière', () => zoom(0.8)),
      button('＋', 'Zoom avant', () => zoom(1.25)),
      button('⌖', 'Recentrer', center),
    );
    if (session)
      nav.append(button('⛶', 'Agrandir ou réduire le tableau', () => host.classList.toggle('wb-expanded')));
    if (close) nav.append(button('Retour', 'Retour au tableau de bord', close));
    function hit(x, y) {
      const order = scene.items
        .slice()
        .sort((a, b) => A.layer(a) - A.layer(b))
        .reverse();
      return order.find((o) => {
        if (!mj && (!o.mine || o.locked || scene.locked)) return false;
        if (mj && o.type === 'zone' && tool === 'select' && selected !== o.id) return false;
        const a = ((o.angle || 0) * Math.PI) / 180,
          dx = x - o.x,
          dy = y - o.y;
        const u = dx * Math.cos(a) + dy * Math.sin(a),
          v = dy * Math.cos(a) - dx * Math.sin(a);
        const pad = 5 / camera.z;
        if (A.token(o)) return Math.hypot(u, v) <= appearance(o).w / 2 + pad;
        if (['pen', 'arrow', 'line'].includes(o.type)) {
          return o.points.slice(1).some(([px, py], i) => {
            const ax = o.points[i][0] * o.w,
              ay = o.points[i][1] * o.h;
            const bx = px * o.w - ax,
              by = py * o.h - ay;
            const k = clamp(((u - ax) * bx + (v - ay) * by) / (bx * bx + by * by || 1), 0, 1);
            return Math.hypot(u - ax - k * bx, v - ay - k * by) <= o.weight / 2 + pad;
          });
        }
        return Math.abs(u) <= o.w / 2 + pad && Math.abs(v) <= o.h / 2 + pad;
      });
    }
    function shape(points, type, id) {
      const xx = points.map((p) => p[0]),
        yy = points.map((p) => p[1]);
      const left = Math.min(...xx),
        top = Math.min(...yy);
      const w = Math.max(1, Math.max(...xx) - left),
        h = Math.max(1, Math.max(...yy) - top);
      const x = left + w / 2,
        y = top + h / 2;
      const o = {
        ...base(type),
        id,
        x,
        y,
        w,
        h,
        points: points.map((p) => [(p[0] - x) / w, (p[1] - y) / h]),
      };
      if (type === 'circle') o.h = o.w = Math.max(w, h);
      if (type === 'zone') {
        if (!tool.endsWith('Free'))
          o.points = [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ];
        o.reveal = tool.startsWith('reveal');
        o.outline = A.outline(o);
      }
      return o;
    }
    // Coordonnées du monde sans aimantation. Aucun objet ajouté à la scène.
    function measure(x,y) {
      const dx=x-drag.x, dy=y-drag.y, z=camera.z;
      const w=canvas.clientWidth, h=canvas.clientHeight;
      const left=w/2+(drag.x-camera.x)*z, top=h/2+(drag.y-camera.y)*z;
      ruler.hidden=label.hidden=false;
      ruler.style.width=Math.hypot(dx,dy)*z+'px';
      ruler.style.transform='translate('+left+'px,'+top+'px) rotate('+Math.atan2(dy,dx)+'rad)';
      label.textContent=Movement.distance(dx,dy);
      const margin=Math.min(w/2,label.offsetWidth/2+3);
      label.style.left=clamp(left+dx*z/2,margin,w-margin)+'px';
      label.style.top=clamp(top+dy*z/2-12,32,h-3)+'px';
    }
    function clearMeasure() {
      ruler.hidden=label.hidden=true;
    }
    function cancel() {
      clearMeasure();
      tap=null;
      if (drag && data) scene = pendingScene();
      backdrop=null;
      drag = null;
      pinch = null;
      draw();
    }
    function fingers() {
      const [[ax, ay], [bx, by]] = pointers.values();
      return { x: (ax + bx) / 2, y: (ay + by) / 2, d: Math.hypot(ax - bx, ay - by) || 1 };
    }
    canvas.onpointerdown = (e) => {
      if (!scene || dialog || (busy && (!queue.length || (mj && !drawing(tool))))) return;
      warning='';
      backdrop=null;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, screen(e));
      if (pointers.size >= 2) {
        cancel();
        pinch = fingers();
        return;
      }
      const [x, y] = world(e);
      const o = hit(x, y);
      tap=null;
      if(pawns.aim?.down && data.active && e.button===0){
        drag={kind:'spell',move:pawns.aim.down(x,y,e.shiftKey)};
        return;
      }
      if(pawns.aim && data.active && e.button===0){
        drag={kind:'pan',x,y};
        tap={x:e.clientX,y:e.clientY,spell:true};
        return;
      }
      if (pawns.active && data.active && e.button===0 && (!mj || ['select','pan'].includes(tool))) {
        const target=mj ? targetPawns().findLast(p=>(p.type==='hero'||p.permanent) && Math.hypot(p.x-x,p.y-y)<=p.w/2)
          : attackAt(x,y);
        if (target && uncovered(x,y) && uncovered(target.x,target.y)) tap={x:e.clientX,y:e.clientY,id:pawnId(target)};
      }
      const pan = e.button !== 0 || (tool === 'pan' && mj);
      if (!pan && (mj ? tool === 'select' : !scene.locked)) {
        const enemy = data.enemies?.findLast(p=>p.stamp && Math.hypot(p.x-x,p.y-y)<=p.w/2);
        if (enemy && !busy) {
          selected=mj && enemy.npc ? enemy.id : null;
          if (selected) { tap=null; draw(); }
          drag={kind:'enemy',enemy:{...enemy},x:enemy.x-x,y:enemy.y-y};
          update();
          return;
        }
      }
      if (!pan && mj && tool === 'erase') {
        const pawn=data.enemies?.findLast(p=>Math.hypot(p.x-x,p.y-y)<=p.w/2);
        if (pawn?.npc) return removeNpc(pawn);
        if (o && !o.locked) edit((s) => (s.items = s.items.filter((v) => v.id !== o.id)));
        return;
      }
      if (!pan && mj && tool === 'text') {
        ask('Texte', '', (text) =>
          add({
            ...base('text'),
            name: text,
            x: snap(x),
            y: snap(y),
            w: Math.max(28, text.length * 15),
            h: 32,
          }),
        );
        return;
      }
      if (!pan && mj && tool !== 'select') {
        drag = { kind: 'draw', id: uid(), points: [world(e, tool !== 'pen' && !tool.endsWith('Free'))] };
        return;
      }
      const background = !o || (o.type==='image' && o.locked);
      if (!pan && !tap && background && !visiblePawns().some(p=>Math.hypot(p.x-x,p.y-y)<=p.w/2)) {
        selected=null;
        drag={kind:e.pointerType==='touch'?'hold':'measure',x,y,start:e.timeStamp};
        update();
        draw();
        return;
      }
      selected = !pan ? o?.id : null;
      if (selected && !o.locked) drag = { kind: 'move', fromX:o.x, fromY:o.y, x: o.x - x, y: o.y - y };
      else drag = { kind: 'pan', x, y };
      update();
      draw();
    };
    // Conserver tous les points du tracé, mais peindre au plus une fois par image.
    function flushShape(){
      if(!drag?.dirty)return;
      drag.dirty=false;
      const type=/^(hide|reveal)/.test(tool)?'zone':tool;
      const o=shape(drag.points,type,drag.id);
      if(scene.items.at(-1)?.id===drag.id)scene.items.pop();
      scene.items.push(o);
    }
    let moveFrame;
    canvas.onpointermove = (e) => {
      if(pawns.aim?.cursor)canvas.style.cursor=pawns.aim.cursor(...world(e));
      if(!mj && !pawns.aim && !drag && e.pointerType==='mouse')
        canvas.style.cursor=attackAt(...world(e))?'pointer':'';
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, screen(e));
      if (pinch && pointers.size >= 2) {
        const f = fingers();
        camera.x += (pinch.x - f.x) / camera.z;
        camera.y += (pinch.y - f.y) / camera.z;
        zoom(f.d / pinch.d, f.x, f.y);
        pinch = f;
        return;
      }
      if (!drag) return;
      if (tap && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<5) return;
      tap=null;
      const [x, y] = world(e);
      if (drag.kind==='hold') {
        if (e.timeStamp-drag.start>=320) drag.kind='measure';
        else if (Math.hypot(x-drag.x,y-drag.y)*camera.z<7) return;
        else drag.kind='pan';
      }
      if (drag.kind==='measure') return measure(x,y);
      if(drag.kind==='spell'){drag.move(x,y);return;}
      if (drag.kind === 'pan') {
        camera.x += drag.x - x;
        camera.y += drag.y - y;
      }
      if (drag.kind === 'enemy') {
        drag.enemy.x=snap(x+drag.x);
        drag.enemy.y=snap(y+drag.y);
      }
      if (drag.kind === 'move') {
        const o = item();
        o.x = snap(x + drag.x);
        o.y = snap(y + drag.y);
        if (o.type === 'zone') o.outline = A.outline(o);
      }
      if (drag.kind === 'draw') {
        const free = tool === 'pen' || tool.endsWith('Free');
        if (free) {
          const last = drag.points.at(-1);
          if (Math.hypot(x - last[0], y - last[1]) * camera.z < 2) return;
          if(drag.points.length>=4000) drag.points=drag.points.filter((_,i)=>!(i%2));
          drag.points.push([x, y]);
        } else drag.points[1] = [snap(x), snap(y)];
        drag.dirty=true;
      }
      if(liveFrame){cancelAnimationFrame(liveFrame);liveFrame=null;}
      if (!moveFrame) moveFrame=requestAnimationFrame(()=>{
        moveFrame=null;
        flushShape();
        preview();
        draw();
      });
    };
    canvas.onpointerup = (e) => {
      pointers.delete(e.pointerId);
      pinch = null;
      if (!drag) return;
      if (tap) {
        const {id,spell}=tap;
        tap=null;
        drag=null;
        if(spell) pawns.aim?.click(...world(e),visiblePawns());
        else if(!mj){
          if(attackAt(...world(e))?.id===id)pawns.context?.(id);
        }else pawns.pick?.(id);
        return;
      }
      flushShape();
      const action = drag;
      backdrop=null;
      drag = null;
      if (action.kind==='measure' || action.kind==='hold') return clearMeasure();
      if (action.kind === 'pan'||action.kind==='spell') return;
      if (action.kind === 'enemy') {
        const {id,x,y,stamp,pet,npc}=action.enemy;
        if (npc && data.enemies.some(p=>p.id===id && p.x===x && p.y===y)) return;
        return moveEnemy({id,x,y,stamp,pet,npc});
      }
      if (action.kind === 'draw') {
        if (action.points.length < (tool.endsWith('Free') ? 3 : 2)) {
          scene = pendingScene();
          draw();
          return;
        }
        if (/^(hide|reveal)/.test(tool)) {
          setTool('select');
          selected = action.id;
        }
      }
      const o = item();
      if(session && data.active){
        if(action.kind==='draw' && drawing(tool))return enqueue({stroke:scene.items.at(-1)});
        if(!mj && o?.mine && action.kind==='move'){
          const {fromX,fromY}=action;
          if(o.x===fromX && o.y===fromY)return;
          return enqueue({id:o.id,x:o.x,y:o.y,fromX,fromY});
        }
      }
      commit(clone(scene), 'edit', mj ? null : { id: o.id, x: o.x, y: o.y }).catch(report);
    };
    canvas.onlostpointercapture = e => {
      if (pointers.has(e.pointerId)) canvas.onpointercancel();
    };
    canvas.onpointercancel = () => {
      pointers.clear();
      cancel();
    };
    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onwheel = (e) => {
      e.preventDefault();
      if (drag?.kind==='measure' || drag?.kind==='hold') cancel();
      zoom(Math.exp(-e.deltaY * 0.0015), ...screen(e));
    };
    function poll() {
      if (!dialog) return refresh();
    }
    const unwatch=session?.clock?.watch('board',poll,2200,6000);
    const timer=unwatch?null:setInterval(poll,2200);
    document.addEventListener('visibilitychange', poll);
    window.addEventListener("hero-colors",draw);
    update();
    phase('loading');
    refresh(null, true);
    return () => {
      window.removeEventListener("hero-colors",draw);
      stopped = true;
      version++;
      clearTimeout(retryTimer);
      clearTimeout(deferred);
      clearTimeout(expiry);
      cancelAnimationFrame(liveFrame);
      if(live)db.removeChannel(live);
      window.removeEventListener('online',resync);
      window.removeEventListener('beforeunload',protect);
      clearTimeout(revealTimer);
      unwatch?.();
      clearInterval(timer);
      cancelAnimationFrame(moveFrame);
      resize.disconnect();
      dialog?.close();
      document.removeEventListener('visibilitychange', poll);
      for (const badge of effects.values()) badge.remove();
      effects.clear();
      images.clear();
      tiles.clear();
    };
  }
  function prepare(campaign) {
    const host = el('section', 'wb-prep');
    document.body.append(host);
    function close() {
      dispose();
      host.remove();
      subscription.unsubscribe();
    }
    const dispose = mount(host, campaign, null, true, close);
    const account = campaignUser.id;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, auth) => {
      if (event === 'SIGNED_OUT' || (auth && account !== auth.user.id)) close();
    });
  }
  return { mount, prepare };
})();
