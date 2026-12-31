// Les fiches restent dans le client autorisé, séparées des signaux de présence.
window.TableView = (() => {
    const node = (...args) => dcNode(...args);
    function control(text, click) {
        const b = node('button','',text);
        b.type = 'button';
        b.onclick = click;
        return b;
    }

    function presence(session, roster, sidebar, refreshGold) {
        const key = {p_session:session.id, p_connection:crypto.randomUUID()};
        let stopped = false, pending, last;
        function display(rows) {
            const signature = JSON.stringify(rows);
            if (last !== signature) {
                last = signature;
                roster.replaceChildren();
                if (!rows) roster.textContent = 'Présence indisponible';
                else for (const row of rows) roster.append(node('span','seat',row.name));
            }
            for (const badge of sidebar.querySelectorAll('[data-hero]')) {
                const here = rows?.some(row => row.character_id === badge.dataset.hero);
                badge.classList.toggle('seat',!!here);
                badge.textContent = !rows ? 'Présence inconnue' : here ? 'À la table' : '– absent';
                badge.closest('.hero-card').classList.toggle('is-away',!!rows && !here);
            }
        }
        let people, lastPulse=-Infinity, failures=0, retryAt=0;
        async function pulse() {
            if (stopped || pending || !navigator.onLine || performance.now()<retryAt) return;
            lastPulse=performance.now();
            pending = true;
            try {
                const request = db.rpc('table_heartbeat',key);
                const {data,error} = await request.abortSignal(AbortSignal.timeout(10000));
                if (error) throw error;
                people = data;
                failures=0;
            } catch {
                people ??= null;
                failures=Math.min(3,failures+1);
                retryAt=performance.now()+Math.min(30000,8000*2**(failures-1)*(.9+.2*Math.random()));
            } finally {
                pending = false;
                if (stopped) leave();
                else { display(people); refreshGold(); }
            }
        }
        async function leave() {
            // Si le navigateur interrompt la requête, le serveur laisse expirer cet onglet.
            try { await db.rpc('table_heartbeat',{...key,p_leave:true}); } catch {}
        }
        // Une bascule d’onglet ne doit pas créer deux écritures de présence.
        function keepAlive(){
            if(performance.now()-lastPulse>=4000)pulse();
        }
        function resume(){if(!document.hidden)keepAlive();}
        const timer = setInterval(keepAlive,16000);
        window.addEventListener('pagehide',leave);
        window.addEventListener('pageshow',pulse);
        window.addEventListener('online',resume);
        document.addEventListener('visibilitychange',resume);
        pulse();
        return {
            repaint: () => display(people),
            stop() {
                stopped = true;
                clearInterval(timer);
                window.removeEventListener('pagehide',leave);
                window.removeEventListener('pageshow',pulse);
                window.removeEventListener('online',resume);
                document.removeEventListener('visibilitychange',resume);
                leave();
            }
        };
    }

    function transient(error){
        return error?.status>=500 || error?.status===429 || error?.code==='57014' ||
            /timeout|networkerror|failed to fetch|load failed|aborted/i.test(error?.message);
    }
    async function read(query) {
        const {data,error,status} = await query;
        if (error) throw Object.assign(Error(error.message),{status,code:error.code});
        return data;
    }
    async function loadSheets(campaign,mj) {
        const columns = {
            character_attributes:'strength,dexterity,constitution,intelligence,power,charisma',
            character_skills:'attribute_key,skill_key,skill_name,value,usage_count',
            character_inventory:'id,name,category,quantity,relic,damage_formula,damage_reduction,dodge_bonus,healing_formula,description',
            character_equipment:'slot,inventory_id',
            character_talents:'usage_count,talent_catalog(name,description,frequency)'
        };
        const fields = 'id,campaign_id,journal_rank,first_name,last_name,portrait_url,hp_current,hp_max,mp_current,mp_max,gold';
        const heroesQuery = selection => db.from('characters').select(selection)
            .eq('campaign_id',campaign.id).eq('status','active');
        function sheet(c,attrs,skills,items,gear,talents) {
            return {c,attrs:Array.isArray(attrs)?attrs[0]:attrs,skills,items,gear,talents,...CharacterSheet.stats(items,gear,skills)};
        }
        {
            const nested = Object.entries(columns).map(([name,cols])=>name+'(character_id,'+cols+')');
            let request=heroesQuery([fields,...nested].join(','));
            if(!mj)request=request.eq('user_id',campaignUser.id);
            const {data,error,status}=await request.eq('character_talents.active',true).order('first_name');
            if(error && (status>=500 || status===429))throw Object.assign(Error(error.message),{status});
            if (!error) return data.map(({character_attributes,character_skills,character_inventory,
                character_equipment,character_talents,...c}) =>
                sheet(c,character_attributes,character_skills,character_inventory,character_equipment,character_talents));
            // Ancien chemin si PostgREST ne reconnaît pas encore les relations.
            if (!['PGRST200','PGRST201'].includes(error.code)) throw error;
        }
        let query = heroesQuery(fields);
        if (!mj) query = query.eq('user_id',campaignUser.id);
        const heroes = await read(query.order('first_name'));
        if (!heroes.length) return [];
        const ids = heroes.map(c => c.id);
        const results = await Promise.all(Object.entries(columns).map(([name,fields]) => {
            const q = db.from(name).select('character_id,' + fields).in('character_id',ids);
            return read(name === 'character_talents' ? q.eq('active',true) : q);
        }));
        return heroes.map(c => {
            const [attrs,skills,items,gear,talents] = results.map(rows => rows.filter(r=>r.character_id===c.id));
            return sheet(c,attrs,skills,items,gear,talents);
        });
    }

    function updateMeters(info,c,sources) {
        for (const [label,value,max] of CharacterSheet.vitals(c)) {
            let fill = info.querySelector('i.'+label);
            if (!fill) {
                const meter = node('div','hero-meter');
                fill = node('i',label);
                meter.append(fill,node('span'));
                info.append(meter);
            }
            fill.style.width = Math.max(0,Math.min(100,max ? value*100/max : 0)) + '%';
            fill.nextElementSibling.textContent = label+'   '+value+' / '+max;
            fill.nextElementSibling.gearParts=sources;
            CharacterSheet.meter(fill.nextElementSibling,label==='PV'?'hp':'mp',value,max);
        }
    }

    // Une lecture lente ne retient jamais les autres panneaux. Les signaux
    // n'ont pas de contenu métier et ne déclenchent que des lectures autorisées.
    function tableClock(game,campaign){
        const jobs=new Map();
        let channel,closed=false,active=0;
        const connected=()=>channel?.state==='joined';
        function watch(key,read,normal,backup){
            jobs.get(key)?.stop();
            let timer,running=false,dirty=false,next=0,cached,retryAt=0,idle=0;
            // Une seule projection par appel. L’empreinte reste locale à cette table.
            async function delta(direct){
                if(performance.now()<retryAt)return direct();
                try {
                    const {data,error,status}=await db.rpc('table_updates',{
                        p_session:game,p_campaign:campaign,p_known:{[key]:cached?.stamp??null}
                    }).abortSignal(AbortSignal.timeout(9000));
                    if(error){
                        if(status>=500 || status===429)throw Object.assign(Error(error.message),{transient:true});
                        throw error;
                    }
                    if(data[key])cached=data[key];
                    return {data:structuredClone(cached.data)};
                }catch(error){
                    if(!error.transient && !/57014|timeout|network|fetch|abort/i.test([error.code,error.message].join(' ')))
                        retryAt=performance.now()+60000;
                    // Ne pas doubler le trafic au moment d’une panne.
                    throw error;
                }
            }
            function schedule(delay){
                clearTimeout(timer);
                if(!closed && jobs.get(key)?.stop===stop)timer=setTimeout(run,delay);
            }
            async function run(){
                if(closed || !jobs.has(key))return;
                if(document.hidden || !navigator.onLine){schedule(normal);return;}
                running=true;active++;
                // Donner la priorité aux jauges et approbations sans accélérer le polling.
                next=performance.now()+(key==='board'?140:key==='vitals'?350:700);
                try {await read(delta);}
                finally {
                    running=false;active--;
                    // Après deux lectures sans signal, espacer le secours tant que le canal est joint.
                    const interval=connected()?Math.min(key==='journal'?5500:18000,backup*(idle++>=2?2.5:1)):normal;
                    schedule(dirty?Math.max(120,next-performance.now()):
                        interval+Math.random()*240);
                    dirty=false;
                }
            }
            function wake(){
                idle=0;
                if(running){dirty=true;return;}
                if(dirty)return;
                dirty=true;
                clearTimeout(timer);
                timer=setTimeout(()=>{dirty=false;run();},Math.max(key==='board'?25:key==='vitals'?50:100,next-performance.now()));
            }
            function stop(){clearTimeout(timer);if(jobs.get(key)?.stop===stop)jobs.delete(key);}
            jobs.set(key,{wake,stop});
            schedule(normal+Math.random()*650);
            return stop;
        }
        function wake(key){jobs.get(key)?.wake();}
        function emit(key){
            if(!closed && connected())channel.send({type:'broadcast',event:key,payload:{}}).catch(()=>{});
        }
        function resume(){if(!document.hidden)for(const job of jobs.values())job.wake();}
        return {watch,wake,emit,resume,rejoins:0,running:()=>active,connect(c){channel=c;},stop(){
            closed=true;
            for(const job of jobs.values())job.stop();
        }};
    }

    function companions(session,observe,updateRoster) {
        const panel = node('section','companions');
        const list = node('div');
        panel.append(node('h3','','Compagnons'),list);
        let stopped = false, reading = false, previous;
        async function portrait(frame,path) {
            if(path?.startsWith('form:'))return Personal.portrait(frame,path.slice(5));
            if (!path) return;
            try {
                const {data,error} = await db.storage.from('character-portraits').download(path);
                if (error) throw error;
                if (stopped || !panel.contains(frame)) return;
                const image = node('img');
                const url = URL.createObjectURL(data);
                image.alt = '';
                image.onload = () => URL.revokeObjectURL(url);
                image.onerror = () => { URL.revokeObjectURL(url); frame.textContent='♟'; };
                image.src = url;
                frame.replaceChildren(image);
            } catch { frame.title='Portrait indisponible'; }
        }
        function render(rows) {
            const signature = JSON.stringify(rows);
            if (signature===previous) return;
            updateRoster(rows);
            observe(rows.map(c=>({name:c.name,hp:c.hp_current,hpMax:c.hp_max})));
            previous = signature;
            if (!rows.length) {
                list.replaceChildren(node('small','','Aucun autre aventurier actif.'));
                return;
            }
            // Les noms peuvent être identiques. Réutiliser uniquement une carte au même rang et portrait.
            rows.forEach((c,i)=>{
                let card = list.children[i];
                const alternate=!!c.portrait_url?.startsWith('form:');
                const wild=card?.dataset.key?.includes('form:assets/nature/')||c.portrait_url?.startsWith('form:assets/nature/');
                const animate=card&&card.classList.contains('transformed')!==alternate;
                const key = JSON.stringify([c.name,c.present ? c.portrait_url : null]);
                if (card?.dataset.key!==key) {
                    const frame = node('div','companion-photo','♟');
                    const info = node('div','hero-vitals');
                    info.append(node('strong','',c.name));
                    const next = node('article','companion');
                    next.dataset.key = key;
                    next.append(frame,info,node('small'));
                    if (card) card.replaceWith(next);
                    else list.append(next);
                    card = next;
                    if (c.present) portrait(frame,c.portrait_url);
                }
                card.classList.toggle('zero-life',c.hp_current===0);
                card.classList.toggle('transformed',alternate);
                if(animate&&wild)Nature.burst(alternate?c.portrait_url.slice(5):'assets/nature/a12.webp',alternate?'rise':'fade');
                else if(animate)card.classList.add('mineral-transition');
                tintHero(card,c.journal_rank);
                updateMeters(card.querySelector('.hero-vitals'),c);
                const badge = card.querySelector('small');
                card.classList.toggle('is-away',!c.present);
                badge.textContent = c.present?'● À la table':'– absent';
                badge.classList.toggle('present',c.present);
            });
            while (list.children.length>rows.length) list.lastElementChild.remove();
        }
        async function sync(delta) {
            if (stopped || reading || document.hidden) return;
            reading = true;
            try {
                const direct=()=>db.rpc('table_companions',{p_session:session.id}).abortSignal(AbortSignal.timeout(10000));
                const rows=await read(typeof delta==='function'?delta(direct):direct());
                if (!stopped) render(rows);
            } catch(error) {
                if(stopped || (previous && transient(error)))return;
                previous = null;
                list.textContent = 'Compagnons indisponibles';
            } finally { reading = false; }
        }
        const unwatch=session.clock.watch('party',sync,3000,6000);
        sync();
        return {panel,sync,stop(){
            stopped=true;
            unwatch();
        }};
    }

    function defenses(rd,dodge) {
        const stats = node('div','hero-defenses');
        const shield = node('div','hero-defense');
        shield.innerHTML = '<svg viewBox="0 0 48 52"><path fill="#b57732" stroke="#ffe199" stroke-width="2" d="M24 2Q35 9 45 9Q45 40 24 50Q3 40 3 9Q13 9 24 2Z"/><path fill="#53301e" stroke="#fdd790" d="M24 7L40 13Q39 35 24 44Q9 35 8 13Z"/><path fill="#965932" d="M24 8V43Q10 34 9 14Z"/><path fill="#ffdc82" d="M24 11L27 22L36 24L27 26L24 38L21 26L12 24L21 22Z"/></svg><div title="Réduction des dégâts">RD<b></b></div>';
        shield.querySelector('b').textContent = rd;
        const feather = node('div','hero-defense dodge');
        feather.innerHTML = '<svg viewBox="0 0 48 52"><path stroke="#bafdef" fill="#61b3b0" d="M11 40Q7 17 26 9L46 2L42 18L32 23L40 22Q36 30 23 32L31 33Q24 40 11 40Z"/><path fill="#cbfff3" d="M11 39Q8 22 17 16L19 24L20 14Q27 8 45 3Q27 14 11 39"/><path stroke="#fff9cd" stroke-width="2" fill="none" d="M3 50Q26 17 40 9"/></svg><div>Esquive<b></b></div>';
        feather.querySelector('b').textContent = (dodge<0?'':'+')+dodge+' %';
        stats.append(shield,feather);
        return stats;
    }
    function identity(sheet) {
        const {c,rd,dodge} = sheet;
        const box = node('div','hero-id');
        box.dataset.vitals=c.id;
        box.classList.toggle('zero-life',c.hp_current===0);
        tintHero(box,c.journal_rank);
        const photo = node('div','hero-photo');
        const info = node('div','hero-vitals');
        if(c.alternate){
            Personal.portrait(photo,c.skin);
            box.classList.add('transformed');
        }else CharacterPortrait.mount(db,c,photo,false);
        info.append(node('strong','',[c.first_name,c.last_name].filter(Boolean).join(' ')));
        updateMeters(info,c,sheet.sources);
        const values = node('div','hero-values');
        values.append(defenses(rd,dodge),Economy.personalGold(c.gold));
        info.append(Movement.badge(sheet.talents,c.steps,c.dawn?.steps,c.rogue?.steps,sheet.magic.steps));
        box.append(photo,info,values);
        CharacterSheet.decorate(box,sheet.sources,rd,dodge);
        return box;
    }
    function fold(parent,label,value) {
        const details = node('details');
        const summary = node('summary');
        summary.append(node('span','',label),node('b','',value));
        details.append(summary);
        parent.append(details);
        return details;
    }
    function detail(panel,sheet,log,mj) {
        const {talents,skills,attrs,attributes} = sheet;
        panel.append(identity(sheet));
        if(!mj)panel.querySelector('.movement-badge').after(log.dice());
        log.tools(panel,sheet);
        const gifts = fold(panel,mj?'Talents actifs':'Talents',talents.length);
        if (!mj) gifts.className='hero-talents';
        if (!talents.length) gifts.append(node('p','','Aucun talent actif.'));
        for (const {talent_catalog:t} of talents) {
            if (!t) continue;
            gifts.append(node('h4','',t.name),node('p','',Movement.description(t)));
            if (t.frequency) gifts.append(node('small','',t.frequency==='daily'?'Quotidien':'Hebdomadaire'));
        }
        panel.append(node('h3','','Caractéristiques'));
        for (const [key,[icon,name]] of Object.entries(attributes)) {
            const total=CharacterSheet.capped(attrs[key],sheet.magic[key]);
            const section = fold(panel,icon+' '+name,total+' %');
            CharacterSheet.mark(section.querySelector('b'),sheet.sources,key,attrs[key],total);
            if(!sheet.c.model)log.attribute(section,sheet,key);
            for (const skill of skills.filter(x=>x.attribute_key===key)) {
                const count = node('small','',skill.usage_count+'/10');
                count.title = 'Progression sur 10 utilisations';
                if(sheet.c.model)count.hidden=true;
                section.append(log.skillLine(sheet,skill,count));
                const jump=sheet.c.model===7&&skill.skill_key==='acrobatics';
                const dig=sheet.c.model===9&&skill.skill_key==='perception';
                if(jump||dig){
                    const action=jump?'Sauter':'Fouiller',bonus=jump?15:20;
                    section.append(log.skillLine(sheet,{...skill,context:action,skill_name:action,formEffect:{...skill.formEffect,[action]:bonus},
                        value:Math.min(100,skill.value+bonus)},node('small')));
                }
            }
        }
    }

    function layout(room,account,side,journal) {
        const narrow = matchMedia('(max-width:850px)');
        const grips = [];
        for (const [id,label,target] of [
            ['sheet','Fiche',()=>side], ['foes','Ennemis',()=>room.querySelector('.enemy-rail')],
            ['log','Journal',()=>journal]
        ]) {
            const grip = node('div','table-grip grip-'+id);
            grip.tabIndex = 0;
            grip.setAttribute('role','separator');
            grip.setAttribute('aria-label',label);
            grip.title = label+' · Glisser ou utiliser les flèches · Double-clic pour rétablir';
            room.append(grip);
            let start,vertical,key;
            const size = () => vertical ? target().offsetWidth+grip.offsetWidth : target().offsetHeight+grip.offsetHeight;
            const direction = () => id==='log' || (vertical && id==='foes') ? -1 : 1;
            const position = e => vertical ? e.clientX : e.clientY;
            const property = '--panel-'+id;
            function apply(value,save=false) {
                if (value) room.style.setProperty(property,Math.round(value)+'px');
                else room.style.removeProperty(property);
                if (save) {
                    try {
                        if (value) localStorage.setItem(key,size());
                        else localStorage.removeItem(key);
                    } catch {}
                }
            }
            function restore() {
                vertical = !narrow.matches && id!=='log';
                grip.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
                key = 'table:'+account+':'+id+':'+narrow.matches;
                let saved;
                try { saved = Number(localStorage.getItem(key)); } catch {}
                apply(saved);
            }
            grip.onpointerdown = e => {
                if (e.button!==0 || !e.isPrimary) return;
                grip.setPointerCapture(e.pointerId);
                start = size()-direction()*position(e);
            };
            grip.onpointermove = e => {
                if (grip.hasPointerCapture(e.pointerId)) apply(Math.max(1,start+direction()*position(e)));
            };
            grip.onlostpointercapture = () => apply(size(),true);
            grip.ondblclick = () => apply(null,true);
            grip.onkeydown = e => {
                const keys = vertical ? ['ArrowLeft','ArrowRight'] : ['ArrowUp','ArrowDown'];
                if (e.key==='Home') apply(null,true);
                else if (keys.includes(e.key)) apply(size()+direction()*(e.key===keys[0]?-16:16),true);
                else return;
                e.preventDefault();
            };
            grips.push(restore);
            restore();
        }
        const restoreAll = () => grips.forEach(restore=>restore());
        narrow.addEventListener('change',restoreAll);
        return () => narrow.removeEventListener('change',restoreAll);
    }

    // Aucun identifiant, contenu de requête ou message serveur dans ce rapport.
    function diagnostics(heading,session,pawns,status){
        const open=control('Diagnostic',start);
        open.className='table-sync';
        heading.append(open);
        const box=node('dialog','sync-report');
        const output=node('pre');
        let timer,observer,requests=[],events=0,errors=0,startTime;
        function report(){
            const now=performance.now();
            requests=requests.filter(r=>r.time>=now-60000);
            const times=requests.map(r=>r.duration).sort((a,b)=>a-b);
            const channels=db.getChannels?.()||[];
            return [
                status.textContent,
                'Observation · '+Math.floor((now-startTime)/1000)+' s',
                'Canaux joints · '+channels.filter(c=>c.state==='joined').length+'/'+channels.length,
                'Reconnexions de la table · '+session.clock.rejoins,
                'Requêtes REST sur 60 s · '+times.length,
                'Durée médiane REST · '+(times.length?Math.round(times[Math.floor(times.length/2)])+' ms':'—'),
                'Signaux table et gestes reçus · '+events,
                'Incidents de synchronisation observés · '+errors,
                'Écritures du tableau en attente · '+(pawns.pending?.()||0),
                'Lectures planifiées en cours · '+session.clock.running()
            ].join('\n');
        }
        const paint=()=>{output.textContent=report();};
        function stop(){
            observer?.disconnect();
            clearInterval(timer);
            requests=[];
            delete session.clock.event;
            delete session.clock.incident;
            box.remove();
        }
        const copy=control('Copier le rapport',async()=>{
            paint();
            try{await navigator.clipboard.writeText(output.textContent);copy.textContent='Copié';}
            catch{window.getSelection().selectAllChildren(output);copy.textContent='Copier la sélection';}
        });
        box.append(node('h3','','Diagnostic de session'),output,copy,control('Fermer',()=>box.close()));
        box.onclose=stop;
        function start(){
            startTime=performance.now();
            events=errors=0;
            copy.textContent='Copier le rapport';
            session.clock.event=()=>events++;
            session.clock.incident=()=>errors++;
            if(window.PerformanceObserver){
                observer=new PerformanceObserver(list=>{
                    for(const r of list.getEntries()){
                        if(!r.name.includes('/rest/v1/'))continue;
                        requests.push({time:r.responseEnd,duration:r.duration});
                        if(r.responseStatus>=400)errors++;
                    }
                    requests=requests.slice(-2000);
                });
                observer.observe({entryTypes:['resource']});
            }
            document.body.append(box);
            box.show();
            paint();
            timer=setInterval(paint,1000);
        }
        return stop;
    }

    function mount(room,campaign,session,mj,label,actions,message) {
        const stopNetwork=window.SessionNetwork?.start();
        session={...session,clock:tableClock(session.id,campaign.id)};
        const top = node('header','table-top');
        const title = node('div','table-name');
        title.append(node('strong','',campaign.name),node('span','',label));
        const roster = node('div','table-roster','Connexion…');
        roster.setAttribute('aria-label','À la table');
        const heading = node('div','table-heading');
        heading.append(node('span','seat','Session en cours'),roster);
        for (const button of actions.children) button.classList.add("session-navigation");
        top.append(title,heading,actions);
        const side = node('aside','table-side','Chargement des fiches…');
        const board = node('section','table-board');
        const journal = node('section','table-journal');
        journal.append(node('h3','','✦  Journal de session'));
        room.replaceChildren(top,side,board,journal);
        document.body.classList.add('at-table');
        message.classList.add('table-alert');
        const pawns = {};
        const syncButton=node('button','table-sync');
        syncButton.type='button';
        syncButton.title='Resynchroniser la session';
        syncButton.setAttribute('aria-label',syncButton.title);
        const syncTools=node('div','table-sync-tools');
        heading.append(syncTools);
        syncTools.append(syncButton);
        const stopDiagnostics=mj?diagnostics(syncTools,session,pawns,syncButton):null;
        let joined=false, seenJoin=false, boardState='', disposed=false, previewLost=false;
        session.clock.previewStatus=state=>{
            previewLost=state!=='SUBSCRIBED';
            if(previewLost)session.clock.incident?.();
            connection();
        };
        function connection(){
            const label=!navigator.onLine ? 'Déconnecté' :
              !joined ? 'Reconnexion en cours' :
              previewLost || boardState==='error' ? 'Connexion instable' :
              boardState==='sync' ? 'Synchronisation en cours' : 'Connecté';
            if(syncButton.textContent!=='↻ '+label)syncButton.textContent='↻ '+label;
            syncButton.classList.toggle('delayed',label!=='Connecté');
        }
        session.clock.boardStatus=state=>{boardState=state;connection();};
        let lastRecovery=-Infinity;
        let loading=false, reloadPending=false, baseSheets, sheetRetry, sheetFailures=0;
        function recover(){
            if(disposed || !navigator.onLine || document.hidden || performance.now()-lastRecovery<500)return;
            lastRecovery=performance.now();
            if(sheetFailures && !loading)load();
            session.clock.boardStatus('sync');
            for(const key of ['vitals','party','magic'])session.clock.wake(key);
            pawns.resync?.();
            scheduleCombat();
            refreshGold(true);
            bags.refreshRequests?.();
        }
        function subscriptionState(state){
            if(disposed)return;
            joined=state==='SUBSCRIBED';
            connection();
            if(!joined)session.clock.incident?.();
            if(joined && seenJoin){session.clock.rejoins++;recover();}
            if(joined)seenJoin=true;
        }
        syncButton.onclick=recover;
        window.addEventListener('pageshow',recover);
        document.addEventListener('visibilitychange',recover);
        window.addEventListener('offline',connection);
        window.addEventListener('online',recover);
        connection();
        const stopBoard = Whiteboard.mount(board,campaign,session,mj,undefined,pawns);
        // Deux instantanés autorisés, sans identifiant de compagnon ni historique privé.
        const observers=new Set();
        function healthObserver() {
            let last;
            observers.add(()=>{ last=null; });
            return rows=>{
                const next=new Map();
                for (const h of rows) next.set(h.name,next.has(h.name)?null:h);
                for (const [name,h] of next) {
                    const old=last?.get(name);
                    if (h && old && h.hpMax===old.hpMax && (h.hp>old.hp || !mj))
                        pawns.health?.(name,h.hp-old.hp);
                }
                last=next;
            };
        }
        const resetHealth=()=>observers.forEach(reset=>reset());
        window.addEventListener('offline',resetHealth);
        const party = mj ? null : companions(session,healthObserver(),rows=>log.treasuryRoster('companions',rows));
        const treasure=window.Economy?.treasure?.();
        const trade=Trade.mount(room,actions,campaign.id,session.id,mj,()=>{load();log.sync();},
            ()=>signal?.send({type:'broadcast',event:'shop',payload:{}}));
        let nextGold=0, goldTicket=0;
        function refreshGold(force=false){
            if (!treasure || (!force && (document.hidden || performance.now()<nextGold))) return;
            nextGold=performance.now()+15000;
            const ticket=++goldTicket;
            trade.sync(false,force).then(p=>{
                if(!room.isConnected||ticket!==goldTicket||!p)return;
                treasure.update(campaign.id,p);
                if(p)room.querySelector('.economy')?.syncTrade?.(p);
            });
        }
        const link = presence(session,roster,side,refreshGold);
        const account = campaignUser.id;
        const stopLayout = layout(room,account,side,journal);
        const {data:{subscription}} = db.auth.onAuthStateChange((event,auth) => {
            if(event==='TOKEN_REFRESHED' && auth?.user.id===account){
                setTimeout(()=>{if(side.isConnected)recover()},0);
            }
            if (event === 'SIGNED_OUT' || (auth && auth.user.id !== account)) {
                // Sortir du rappel Auth avant de déclencher le nettoyage réseau.
                setTimeout(() => { if (side.isConnected) showAuth(); },0);
            }
        });
        let refreshFrame;
        actions.append(control("🗺️ Atlas",()=>Atlas.open(campaign.id,mj)));
        actions.append(control("📚 Encyclopédie",()=>Encyclopedia.open(campaign.id,mj)));
        const sound=window.Ambience?.mount(room,actions,campaign.id,session.id,mj,()=>log.sync());
        const log = SessionJournal.mount(journal,session,mj,load,event=>{
            if(event.kind==='treasury'||event.kind==='commerce')refreshGold(true);
            if(event.kind==='commerce'||event.kind==='theft')load();
            pawns.event?.(event);
            if (['damage','heal','rest'].includes(event.kind) && !refreshFrame) refreshFrame=requestAnimationFrame(()=>{
                refreshFrame=null;
                session.clock.wake('party');
                session.clock.wake('vitals');
            });
        },sound?.signal);
        const allies=node('div','pet-lineup');
        let deployedPets=[];
        function syncCompanions(refreshBook=true){
            session.clock.wake('board');
            bags.refreshCombat?.();
            if(refreshBook&&!natureSlot.hidden)natureSlot.refresh?.();
        }
        function companionCard(p){
            const card=Nature.mini(p);
            // La projection MJ ne contient que les compagnons permanents.
            if(mj||p.permanent||p.wild){
                const recall=control('Rappeler la créature',async()=>{
                    if(recall.disabled||disposed)return;
                    recall.disabled=true;
                    try{
                        await Nature.recall(campaign.id,session.id,p.id,p.hero);
                        if(disposed)return;
                        session.clock.emit('companions');
                        syncCompanions();
                    }catch(error){
                        if(!disposed){
                            syncCompanions();
                            alert(error.message);
                        }
                    }finally{recall.disabled=false}
                });
                card.append(recall);
            }
            return card;
        }
        function displayPets(line,hero){
            line.replaceChildren(...deployedPets.filter(p=>p.hero===hero).map(companionCard));
        }
        let petSignature,attackPet;
        pawns.showAllies=(animals,enemies,attack)=>{
            attackPet=attack;
            const signature=JSON.stringify([animals,enemies?.map(e=>[e.id,e.name])]);
            if(signature===petSignature)return;
            petSignature=signature;
            if(mj){
                deployedPets=animals;
                for(const line of side.querySelectorAll('[data-pet-owner]'))displayPets(line,line.dataset.petOwner);
                return;
            }
            const choices=new Map([...allies.querySelectorAll('select')].map(i=>[i.dataset.animal,i.value]));
            allies.replaceChildren(...animals.map(p=>{
                const card=companionCard(p);
                if(p.permanent&&enemies.length){
                    const select=node('select');
                    select.dataset.animal=p.id;
                    select.setAttribute('aria-label','Cible de '+p.name);
                    for(const e of enemies)select.add(new Option(e.name,e.id));
                    if(enemies.some(e=>e.id===choices.get(p.id)))select.value=choices.get(p.id);
                    card.append(select,control('Attaquer',()=>attackPet(p.id,select.value)));
                }
                return card;
            }));
        };
        function petLine(hero){
            const line=node('div','pet-lineup');
            line.dataset.petOwner=hero;
            displayPets(line,hero);
            return line;
        }
        const bags={refresh:load,campaign:campaign.id,natureDecision:()=>{
            powerChanged();
            session.clock.emit('nature-decision');
            session.clock.wake('board');
        },rogueDecision:game=>{
            if(game===session.id)session.clock.emit('rogue-decision');
            rogue?.sync();
        }};
        const requests=mj?null:window.HeroReviews?.mount(room,campaign.id,false,load);
        const stopCombat = Combat.mount(room,actions,session,mj,log,pawns,bags);
        const purse = window.Economy && control('💰 Bourse',()=>Economy.open(room,campaign.id,()=>{
            const stat=document.getElementById('sharedGold');
            refreshGold(true);
            if(stat)Economy.summary(campaign.id,stat);
            load();
            log.sync();
        },null,trade));
        if (mj && purse) actions.append(purse);
        const natureSlot=node('div','wild-slot');
        natureSlot.hidden=true;
        const naturePage=(tab,preset)=>Nature.open(campaign.id,session.id,(roll,act)=>{
            if(act==='recall'||act==='deploy'){
                session.clock.emit('companions');
                syncCompanions(false);
                return;
            }
            powerChanged();
            if(act==='cast'&&roll?.success)session.clock.emit('nature-request');
            if(['return','cast','release','assign','edit','appearance'].includes(act)){
                session.clock.emit('board');
                session.clock.wake('board');
            }
        },tab,pawns,room,mj?null:natureSlot,mj?selected:undefined,preset).then(()=>{
            natureButton.setAttribute('aria-expanded',String(!natureSlot.hidden));
        }).catch(e=>alert(e.message));
        const natureButton=control('🌿 Nature',async()=>{
            if(!natureSlot.hidden){
                natureSlot.firstChild?.aim?.exit();
                natureSlot.hidden=true;
                natureButton.setAttribute('aria-expanded','false');
                return;
            }
            natureButton.disabled=true;
            try{await naturePage(0)}finally{natureButton.disabled=false}
        });
        natureButton.classList.add('hero-tool','wild-toggle');
        const dawnSlot=node('div','wild-slot');
        dawnSlot.hidden=true;
        pawns.refreshDawn=ready=>{
            if(ready!==undefined)dawnButton.textContent=ready?'☀ Poing de l’Aurore · Riposte disponible':'☀ Poing de l’Aurore';
            if(!dawnSlot.hidden)dawnSlot.refresh?.();
        };
        const dawnButton=control('☀ Poing de l’Aurore',async()=>{
            if(!mj&&!dawnSlot.hidden){dawnSlot.hidden=true;return}
            dawnButton.disabled=true;
            try{
                await Dawn.open(campaign.id,session.id,mj?null:dawnSlot,powerChanged,undefined,mj?selected:undefined);
            }finally{dawnButton.disabled=false}
        });
        dawnButton.classList.add('hero-tool','dawn-toggle');
        let rogue;
        let states=[],transition;
        const bard=Bard.mount(room,actions,session,pawns,mj,powerChanged);
        const vitals=Vitals.mount(side,campaign.id,mj,session,null,null,log.sync,healthObserver(),rows=>{
            if(!mj){
                const remaining=rows[0]?.availableForms;
                natureButton.textContent=remaining>0?'🌿 Nature · '+remaining+' à choisir':'🌿 Nature';
                if(states.length && remaining>0 && remaining>states[0]?.availableForms && !document.querySelector('dialog.wild-book[open],.wild-slot:not([hidden]) .wild-book')){
                    naturePage(1);
                }
            }
            const changed=rows.find(h=>!!h.form?.active!==!!states.find(r=>r.id===h.id)?.form?.active);
            if(changed&&states.length){
                const prior=states.find(r=>r.id===changed.id);
                if(changed.form?.model||prior?.form?.model){
                    if(!document.querySelector('dialog.wild-book[open],.wild-slot:not([hidden]) .wild-book'))Nature.burst(changed.skin||'assets/nature/a12.webp',changed.skin?'rise':'fade');
                }else transition=changed.id;
            }
            const bardChanged=rows.length!==states.length||rows.some(h=>JSON.stringify(h.bard)!==JSON.stringify(states.find(x=>x.id===h.id)?.bard));
            if(bardChanged)bard.sync(rows);
            const bardStatsChanged=rows.some(h=>{
                const old=states.find(r=>r.id===h.id)?.bard;
                const bonuses=b=>b&&[b.rank,b.steps,b.dodge,b.rd,b.buffs];
                return JSON.stringify(bonuses(h.bard))!==JSON.stringify(bonuses(old));
            });
            const rosterChanged=rows.length!==states.length || rows.some(h=>!states.some(old=>old.id===h.id));
            const edits=rows.some(h=>{
                const old=states.find(x=>x.id===h.id);
                return old&&(old.skillsRevision!==h.skillsRevision||old.bagRevision!==h.bagRevision);
            });
            const protection=rows.some(h=>h.bark!==states.find(old=>old.id===h.id)?.bark);
            const thief=rows.find(h=>h.rogue)?.rogue;
            const prior=states.find(h=>h.rogue)?.rogue;
            // Un changement de phase ne modifie ni les caractéristiques ni le plateau.
            const stats=(key,value)=>key==='revision'?undefined:value;
            const rogueChanged=JSON.stringify(thief,stats)!==JSON.stringify(prior,stats);
            const requestsChanged=rows.some(h=>h.rogue?.revision!==states.find(old=>old.id===h.id)?.rogue?.revision);
            if(thief&&!rogue){
                rogue=Rogue.mount(room,campaign.id,session.id,(_,cmd)=>{
                    if(cmd==='ask'||cmd==='cancel'){
                        session.clock.emit('rogue-request');
                        return;
                    }
                    powerChanged();
                },fn=>trade.pocket(fn),mj);
                pawns.refreshRogue=rogue.sync;
            }
            if(rogueChanged||requestsChanged)rogue?.sync();
            if(thief&&prior&&Math.floor(thief.level/5)>Math.max(9,Math.floor(prior.level/5))){
                rogue.button.classList.add('dawn-rise');
                setTimeout(()=>rogue.button.classList.remove('dawn-rise'),1500);
            }
            const dawnChanged=rows.some(h=>JSON.stringify(h.dawn)!==JSON.stringify(states.find(old=>old.id===h.id)?.dawn));
            const monk=rows.find(h=>h.dawn);
            const priorLevel=states.find(h=>h.dawn)?.dawn.level;
            if(monk&&priorLevel!=null&&Math.floor(monk.dawn.level/5)>Math.max(9,Math.floor(priorLevel/5))){
                dawnButton.classList.add('dawn-rise');
                setTimeout(()=>dawnButton.classList.remove('dawn-rise'),1500);
            }
            const natureChanged=rows.some(h=>h.availableForms!=null&&!states.some(old=>old.id===h.id));
            // La lecture en cours applique déjà le premier état après son await.
            const firstSnapshot=!states.length;
            const initialLoad = firstSnapshot && loading;
            states=rows;
            pawns.positionActions?.();
            if(dawnChanged)pawns.refreshDawn();
            // Les effets temporaires se superposent à la dernière fiche autorisée.
            // Une évolution permanente ou un changement d'effectif impose une relecture.
            if(firstSnapshot && baseSheets && rows.length===baseSheets.length && rows.every(h=>baseSheets.some(s=>s.c.id===h.id)))load('effects');
            else if(!initialLoad && (edits||changed||natureChanged||rosterChanged))load();
            else if(!initialLoad && (bardStatsChanged||protection||rogueChanged||dawnChanged))load('effects');
            if(changed||protection||rogueChanged||dawnChanged||natureChanged){pawns.refresh?.();log.sync();}
        });
        // Une notification ne sert qu’à relire les projections filtrées.
        let lastRefresh=-Infinity,lastShop=-Infinity;
        // Invalidation sans données de combat. Regrouper les frappes rapprochées.
        let combatTimer, nextCombat=0;
        function readCombat(){
            combatTimer=null;
            if(document.hidden||!side.isConnected)return;
            nextCombat=performance.now()+200;
            bags.refreshCombat?.();
            log.sync();
        }
        // Les signaux ne contiennent ni cible, ni résultat, ni identité.
        function syncPower(){
            if(!side.isConnected || document.hidden)return;
            for(const key of ['vitals','magic','party'])session.clock.wake(key);
            // Regrouper les actions quasi simultanées des joueurs avant la lecture.
            scheduleCombat(45);
        }
        function powerChanged(){
            session.clock.emit('power');
            syncPower();
        }
        function scheduleCombat(delay=0){
            if(combatTimer||document.hidden||!side.isConnected)return;
            const wait=Math.max(delay,nextCombat-performance.now());
            if(wait>0)combatTimer=setTimeout(readCombat,wait);
            else readCombat();
        }
        bags.announce=()=>{if(signal?.state==='joined')signal.send({type:'broadcast',event:'combat',payload:{}}).catch(()=>{});};
        const signal=db.channel?.('table-'+session.id).on('broadcast',{event:'*'},()=>session.clock.event?.())
          .on('broadcast',{event:'journal'},()=>session.clock.wake('journal')).on('broadcast',{event:'refresh'},()=>{
            if(performance.now()-lastRefresh<350||!side.isConnected)return;
            lastRefresh=performance.now();
            for(const key of ['vitals','party','board'])session.clock.wake(key);
        }).on('broadcast',{event:'rogue-request'},()=>{
            if(mj&&side.isConnected&&!document.hidden)bags.refreshRequests?.();
        }).on('broadcast',{event:'rogue-decision'},()=>{
            if(!mj&&side.isConnected&&!document.hidden)rogue?.sync();
        }).on('broadcast',{event:'board'},()=>session.clock.wake('board'))
          .on('broadcast',{event:'companions'},()=>syncCompanions())
          .on('broadcast',{event:'magic'},()=>session.clock.wake('magic'))
          .on('broadcast',{event:'vitals'},()=>{
            session.clock.wake('vitals');
            session.clock.wake('party');
        }).on('broadcast',{event:'combat'},()=>scheduleCombat())
          .on('broadcast',{event:'power'},syncPower)
          .on('broadcast',{event:'nature-request'},()=>{
            if(mj&&side.isConnected&&!document.hidden)bags.refreshRequests?.();
        }).on('broadcast',{event:'nature-decision'},()=>{
            session.clock.wake('board');
            if(!mj&&!natureSlot.hidden)natureSlot.refresh?.();
        }).on('broadcast',{event:'shop'},()=>{
            if(side.isConnected && !document.hidden && performance.now()-lastShop>300){
                lastShop=performance.now();refreshGold(true);
            }
        }).subscribe(state=>subscriptionState(state));
        session.clock.connect(signal);
        let diary;
        const book=mj ? null : window.Grimoire?.book(room,session,log,null,pawns);
        if(!mj){
            pawns.actor=()=>states.find(h=>h.id===selected);
            pawns.powers=(h,id,add)=>{
                add('Sorts offensifs',book?.offensive(id)||[]);
                if(h.rogue&&rogue)add('Art des mains sales',()=>rogue.offensive(id));
                if(h.bard?.rank)add('Chants offensifs',()=>bard.offensive(h,id));
                if(h.availableForms!=null)add('Nature',async()=>{
                    const state=await Nature.rpc(campaign.id,session.id);
                    if(!state?.owner||state.active||!state.combat||!state.enemies?.some(e=>e.id===id))return [];
                    return state.powers.filter(p=>[10,12,16,20].includes(p.i)&&p.lvl<=state.lvl&&p.cost)
                        .map(p=>[p.title+' · '+p.cost+' PM',point=>naturePage(0,{id,power:p.i,point,state}),
                            state.mp<p.cost?'PM insuffisants':'']);
                });
            };
            pawns.martial=()=>Dawn.read(campaign.id,session.id);
        }
        let selected, generation = 0;

        async function load(reason) {
            const effectsOnly=reason==='effects' && !!baseSheets;
            if(loading){
                // La projection en cours consommera les derniers effets après son await.
                if(!effectsOnly)reloadPending=true;
                return;
            }
            if(disposed)return;
            if(!effectsOnly)clearTimeout(sheetRetry);
            loading=true;
            side.dataset.phase=baseSheets?'refreshing':'loading';
            const request = ++generation;
            try {
                const fresh=effectsOnly && baseSheets ? baseSheets : await loadSheets(campaign,mj);
                if (!side.isConnected || request!==generation) return;
                if(!effectsOnly){sheetFailures=0;side.querySelector('.sheet-retry')?.remove();}
                baseSheets=fresh;
                // Ne jamais réappliquer un bonus à une valeur déjà transformée.
                const sheets=fresh.map(s=>({...s,c:{...s.c},attrs:{...s.attrs},
                    skills:s.skills.map(skill=>({...skill})),magic:{...s.magic},
                    sources:structuredClone(s.sources)}));
                for(const sheet of sheets){
                    const h=states.find(r=>r.id===sheet.c.id);
                    // Avant les substitutions de compétences liées aux transformations.
                    sheet.canSing=sheet.skills.some(k=>k.skill_key==='leadership'&&k.value>=50);
                    if(h?.bard){
                        sheet.rd+=h.bard.rd;sheet.dodge+=h.bard.dodge;
                        sheet.contributions={};
                        CharacterSheet.source(sheet.sources,'dodge',CharacterSheet.chantName(h.bard.dodge,'dodge'),h.bard.dodge);
                        const protection={1:'Mélodie protectrice',3:'Hymne de protection',4:'Mélodie du rempart',5:"Chant de l'apothéose"};
                        CharacterSheet.source(sheet.sources,'rd',protection[h.bard.rd]||'Chant',h.bard.rd);
                        sheet.magic.steps=(sheet.magic.steps||0)+h.bard.steps;
                        for(const {skill_key:key} of sheet.skills){
                            if(key==='dodge')continue;
                            const effects=h.bard.buffs||{};
                            const attack=['armed_combat','unarmed_combat','archery','elemental_magic','mental_magic','summoning_magic','necromancy'].includes(key);
                            const passive=CharacterSheet.passive(key,h.bard.rank);
                            const chant=Math.max(effects[key]||0,attack?effects.offense||0:0);
                            const bonus=chant+passive;
                            if(bonus)sheet.contributions[key]={
                                [CharacterSheet.bardPassive(key)]:passive,
                                [CharacterSheet.chantName(chant,key)]:chant
                            };
                            if(bonus)sheet.magic[key]=(sheet.magic[key]||0)+bonus;
                        }
                    }
                    if(h?.rogue){sheet.c.rogue=h.rogue;sheet.dodge+=h.rogue.dodge;}
                    if(h?.dawn){sheet.c.dawn=h.dawn;sheet.dodge+=h.dawn.dodge;}
                    if(h?.bark)sheet.rd+=3;
                    if(!h?.form?.active){
                        CharacterSheet.vitalitySources(sheet.sources,sheet.talents);
                        CharacterSheet.personalSources(sheet.sources,h?.dawn?.dodge,h?.rogue?.dodge,h?.rogue?.stealth);
                        if(h?.bark)CharacterSheet.source(sheet.sources,'rd','Manteau d’écorce',3);
                        continue;
                    }
                    sheet.contributions={};
                    Object.assign(sheet.c,{alternate:true,model:h.form.model,steps:h.form.steps,skin:h.skin,hp_current:h.hp,hp_max:h.hpMax});
                    Object.assign(sheet,{magic:{},sources:{},rd:h.form.armor+(h.bark?3:0),dodge:0,talents:[],items:[],gear:[]});
                    for(const k in sheet.attributes)sheet.attrs[k]=h.form.values[k];
                    if(h.bark)CharacterSheet.source(sheet.sources,'rd','Manteau d’écorce',3);
                    CharacterSheet.personalSources(sheet.sources,0,0,h.rogue?.stealth);
                    CharacterSheet.transformed(sheet.skills,sheet.attrs,h.form);
                }
                bags.update?.(sheets.map(({c})=>c));
                log.recipients(sheets);
                const previous = side.scrollTop;
                const draft = side.querySelector('.hero-actions input:focus');
                const expanded = [...side.querySelectorAll('details:not(.wild-slot details,.bard-slot details)')].map(d=>d.open);
                function show(sheet) {
                    selected = sheet.c.id;
                    side.replaceChildren();
                    if (mj) side.append(control('← Les aventuriers',list));
                    detail(side,sheet,log,mj);
                    if(treasure){
                        const purse=side.querySelector('.hero-values .personal-gold');
                        const row=node('div','hero-balances');
                        purse.replaceWith(row);
                        purse.title='Bourse personnelle';
                        treasure.title='Trésor commun';
                        row.append(purse,treasure);
                    }
                    const inventory = (mj||!sheet.c.steps) && window.Inventory && control('Inventaire',()=>Inventory.open(room,sheet.c,()=>{load();vitals.sync();party?.sync();},true,null,()=>{
                        session.clock.emit('vitals');vitals.sync(true);load();
                    }));
                    const tools = [inventory, !mj && purse, !sheet.c.alternate && book?.button, requests?.control(selected)].filter(Boolean);
                    if (mj && inventory) inventory.classList.add('hero-tool');
                    if (!mj) for (const button of tools) button.classList.add('hero-tool');
                    const extra=[];
                    if(sheet.c.rogue&&rogue)extra.push(rogue.button,...(mj?[]:[rogue.slot]));
                    if(sheet.c.dawn)extra.push(dawnButton,...(mj?[]:[dawnSlot]));
                    if(states.find(h=>h.id===selected)?.availableForms!=null)
                        extra.push(natureButton,...(mj?[]:[natureSlot]));
                    extra.push(...bard.controls(sheet.c,sheet.canSing));
                    if(!mj)extra.push(side.querySelector('.hero-talents'));
                    tools.splice(inventory?1:0,0,...extra);
                    side.querySelector('.hero-id').after(...tools);
                    const identityCard=side.querySelector('.hero-id');
                    identityCard.after(mj?petLine(selected):allies);
                    vitals.attach(selected,mj?identityCard:allies);
                    if (party) side.append(party.panel);
                    if (!mj) {
                        if (diary?.hero!==selected) {
                            diary?.stop();
                            diary=TravelJournal.floating(room,selected);
                        }
                        side.append(diary.toggle);
                    }
                    pawns.markHeroes?.();
                    side.scrollTop = 0;
                }
                function list() {
                    selected = null;
                    side.replaceChildren(node('h3','','Les aventuriers'),log.dice());
                    if(treasure)side.append(treasure);
                    for (const sheet of sheets) {
                        const card = control('',()=>show(sheet));
                        card.className = 'hero-card';
                        const badge = node('small');
                        badge.dataset.hero = sheet.c.id;
                        card.append(identity(sheet),badge);
                        side.append(card);
                    }

                    vitals.attach(null);
                    pawns.markHeroes?.();
                    link.repaint();
                }
                if (!sheets.length) side.textContent = 'Aucun personnage actif.';
                else {
                    const chosen = mj ? sheets.find(x=>x.c.id===selected) : sheets[0];
                    if (chosen) show(chosen);
                    else list();
                    side.querySelectorAll('details:not(.wild-slot details,.bard-slot details)').forEach((d,i)=>d.open=!!expanded[i]);
                    const field = side.querySelector('.hero-actions input');
                    if (draft && field) {
                        field.value = draft.value;
                        field.focus({preventScroll:true});
                    }
                    if(transition){
                        side.querySelector('[data-vitals="'+transition+'"]')?.classList.add('mineral-transition');
                        transition=null;
                    }
                    side.scrollTop = previous;
                }
            } catch(error) {
                if (request!==generation || disposed) return;
                side.dataset.phase='retry';
                if(transient(error)){
                    const retry=control('Fiches · connexion interrompue · Réessayer',()=>load());
                    retry.classList.add('sheet-retry');
                    if(!baseSheets)side.replaceChildren();
                    side.querySelector('.sheet-retry')?.remove();
                    side.prepend(retry);
                    sheetFailures=Math.min(sheetFailures+1,5);
                    sheetRetry=setTimeout(()=>load(),Math.min(30000,1000*2**sheetFailures*(.85+.3*Math.random())));
                    return;
                }
                baseSheets=null;
                side.replaceChildren(node('p','','Fiche indisponible.'),control('Réessayer',load));
            } finally {
                if(baseSheets && !sheetFailures)side.dataset.phase='ready';
                loading=false;
                if(!disposed && reloadPending && room.isConnected){reloadPending=false;load();}
            }
        }
        load();
        log.sync();
        return () => {
            disposed=true;
            clearTimeout(sheetRetry);
            ++generation;
            stopDiagnostics?.();
            window.removeEventListener('pageshow',recover);
            document.removeEventListener('visibilitychange',recover);
            window.removeEventListener('offline',connection);
            window.removeEventListener('online',recover);
            session.clock.stop();
            stopNetwork?.();
            clearTimeout(combatTimer);
            cancelAnimationFrame(refreshFrame);
            stopLayout();
            bard.stop();
            rogue?.stop();
            trade.stop();
            sound?.stop();
            requests?.stop();
            party?.stop();
            diary?.stop();
            book?.stop();
            stopCombat();
            window.removeEventListener('offline',resetHealth);
            if(signal)db.removeChannel(signal);
            vitals.stop();
            stopBoard();
            log.stop();
            subscription.unsubscribe();
            link.stop();
            document.body.classList.remove('at-table');
            message.classList.remove('table-alert');
        };
    }
    return {mount,defenses,updateMeters};
})();
