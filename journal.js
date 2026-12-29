// Le flux est filtré par RLS avant sa transmission au navigateur.
window.SessionJournal = (() => {
    const n = (...args) => dcNode(...args);
    const signed = value => value > 0 ? '+'+value : String(value);
    function distinction(die) {
        if (die===1) return {style:'divine',label:'♛ RÉUSSITE DIVINE',ultimate:true};
        if (die>=2 && die<=5) return {style:'extraordinary',label:'✦ RÉUSSITE EXTRAORDINAIRE'};
        if (die>=96 && die<=99) return {style:'critical',label:'☠ ÉCHEC CRITIQUE'};
        if (die===100) return {style:'cataclysm',label:'ϟ ÉCHEC CATACLYSMIQUE',ultimate:true};
        return null;
    }
    const digits = die => String(die).padStart(2,'0');
    // Tracés vectoriels pour ne pas dépendre des polices runiques du navigateur.
    function ornament(seal,divine) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','-100 -100 200 200');
        svg.setAttribute('aria-hidden','true');
        const strokes = divine ? [
            'M0 8V-8L5 -3M0 -3L-5 2','M-5 7L5 -7M-5 -7L5 7',
            'M-4 8V-8L4 -3L-4 2L4 8','M0 8V-8M-5 -5L0 0L5 -5',
            'M0 -8L5 0L0 8L-5 0Z','M-4 8V-8L4 0L-4 4'
        ] : [
            'M24 -4L44 5L41 -4L59 1L70 -10L98 -3M59 1L70 8L82 7',
            'M25 0L39 -6L44 3L60 -4L57 4L88 14M44 3L55 12L55 18'
        ];
        for (let i=0;i<(divine?24:8);i++) {
            const path = document.createElementNS(svg.namespaceURI,'path');
            path.setAttribute('d',strokes[i%strokes.length]);
            path.setAttribute('transform',divine?'rotate('+15*i+') translate(0 -84)':'rotate('+45*i+')');
            svg.append(path);
        }
        seal.append(svg);
    }
    function shatter(seal) {
        // Les éclats jointifs recouvrent le même disque avant de se séparer.
        const rim = i => [Math.cos(i*Math.PI/6)*75,Math.sin(i*Math.PI/6)*75];
        const point = i => rim(i).map(x=>50+x+'%').join(' ');
        for (let i=0;i<12;i++) {
            const shard = n('span','d100-shard');
            const [x,y] = rim(i+.5);
            shard.style.clipPath='polygon(50% 50%,'+point(i)+','+point(i+1)+')';
            shard.style.setProperty('--break','translate('+x+'%, '+(y+18)+'%) rotate('+(i%2?32:-24)+'deg)');
            seal.append(shard);
        }
    }
    function exceptionalRoll(r,mark) {
        const card = n('div','d100-special '+mark.style);
        const seal = n('b','d100-seal',digits(r.die));
        const divine = mark.style==='divine';
        if (mark.ultimate) {
            card.classList.add('ultimate');
            card.append(n('span','d100-wave'));
            if (divine) {
                card.append(n('span','d100-portal'),n('span','d100-column'));
                ornament(seal,true);
                ornament(seal,true);
            } else {
                shatter(seal);
                ornament(card,false);
                ornament(seal,false);
            }
        }
        if (divine || mark.style==='extraordinary') {
            const count = divine?72:24;
            for (let i=0;i<count;i++) {
                const spark = n('i');
                spark.style.setProperty('--angle',i*360/count+'deg');
                spark.style.setProperty('--delay',(i*7%13)*65+'ms');
                if (divine && i%3===0) {
                    spark.style.left=(i*37%100)+'%';
                    card.append(spark);
                } else seal.append(spark);
            }
        }
        card.append(seal,n('strong','',mark.label.slice(2)),
            n('small','',attackLabel(r)+r.name+' · '+r.skill+' · Seuil '+r.threshold+' · '+(r.success?'Jet réussi':'Jet échoué')));
        return card;
    }
    function button(text,action) {
        const b = n('button','',text);
        b.type = 'button';
        b.onclick = action;
        return b;
    }

    function attackLabel(r) {
        return r.attack_label ? r.attack_label.replace(/^Nº \d+ · /,'')+' · ' : '';
    }

    function paintAuthor(line,ink) {
        // Les anciens événements sans auteur fiable restent neutres.
        const slot=ink?.hero ?? ink?.foe;
        if (!Number.isSafeInteger(slot) || slot<1 || !ink.name) return;
        const edge=ink.hero ? heroColor(slot) : enemyColor(slot);
        const text=ink.hero ? edge : 'color-mix(in srgb,'+edge+' 75%,white)';
        line.classList.add('authored');
        line.style.setProperty('--ink-edge',edge);
        line.style.setProperty('--ink-name',text);
        const content=line.children[1];
        const name=n('b',ink.foe?'event-author foe-author':'event-author',ink.name);
        const value=content.textContent;
        const at=value.indexOf(ink.name);
        const care=line.classList.contains('heal') && value.endsWith(' reçoit des soins.');
        if (care) {
            content.replaceChildren(name,' reçoit des soins.');
        } else if (at>=0 && !line.classList.contains('impact') && (!line.classList.contains('damage')||line.classList.contains('dodged'))) {
            content.replaceChildren(value.slice(0,at),name,value.slice(at+ink.name.length));
        } else {
            // Les dégâts multicibles citent la victime, jamais déduire l’auteur de son nom.
            line.insertBefore(name,content);
        }
    }

    function mount(host,session,mj,reload,onEvent,onMusic) {
        const feed = n('div','event-feed');
        feed.dataset.phase='loading';
        feed.tabIndex = 0;
        feed.setAttribute('role','log');
        feed.setAttribute('aria-label','Événements de session');
        const status = n('span','feed-status');
        const notice = n('div','roll-notice');
        notice.setAttribute('role','status');
        const warning = n('div','action-warning');
        warning.setAttribute('role','alert');
        host.querySelector('h3').append(status);
        host.append(feed,notice,warning);
        const modifiers = new Map();
        const rerolls = new Map();
        let clearedThrough = 0;
        const attributes = new Map(TalentCatalog.attributes.map(a=>[a.key,a.name]));
        let cursor = 0, initial = true, stopped = false, reading = false, again = false;
        let sending = false, uncertain = false, lastClick = -Infinity, lastCommand, timer, showing = false;
        let connection = 0;
        const queue = [];
        const pendingRows=new Set();
        const release=Dice2D.bind((draw,label,done)=>play(draw,label,done,true),afterRead);
        const waiting=[];
        // Si une lecture est en vol, attendre la suivante avant de présenter la réponse.
        function afterRead(fn){
            if(stopped)return;
            if(document.hidden||!navigator.onLine){fn();return}
            fn.keep=true;waiting.push(fn);
            sync();
        }
        let cancel, activeLocal, publishing=false, insert=0;
        function enqueue(job) {
            if(publishing)queue.splice(insert++,0,job);
            else queue.push(job);
            reveal();
        }
        function reveal() {
            if (stopped || showing) return;
            while(queue.length && !showing){
                const job=queue.shift();
                if(typeof job==='function'){
                    showing=publishing=true;insert=0;
                    try{job()}finally{publishing=showing=false}
                    continue;
                }
                showing=true;
                const [text,style]=job;
                const finish=ms=>{timer=setTimeout(()=>{
                    notice.replaceChildren();
                    if(notice.popover){notice.hidePopover();notice.removeAttribute('popover')}
                    showing=false;cancel=null;reveal();
                },ms)};
                if(style==='dice'){
                    activeLocal=text.local?text.done:null;
                    cancel=Dice2D.show(notice,text.draw,text.label,()=>{
                        finish(text.draw.dice.length>12?4000:1000);
                        activeLocal=null; text.done?.();
                    });
                }else{
                    const item=style==='spell'?Spellcraft.cast(text):style==='card'?Grimoire.card(text):style==='special'?exceptionalRoll(text,distinction(text.die)):n('div',style,text);
                    notice.replaceChildren(item);
                    finish(style==='spell'?1850:style==='card'?3400:style==='special'?(item.classList.contains('ultimate')?6000:3000):style==='new-gift'?3000:1350);
                }
                if(notice.isConnected && document.querySelector('dialog[open]') && notice.showPopover){
                    notice.popover='manual';notice.showPopover();
                }
            }
        }
        function notify(text,style){enqueue([text,style])}
        function play(draw,label,done,local=false){
            if(Dice2D.parse(draw))notify({draw,label,done,local},'dice');
            else done?.();
        }
        // Un seul déclencheur par événement autorisé, même si la RPC répond après la lecture.
        function present(row){
            const {kind,payload:p}=row;
            const own=!mj && roster.sheets.some(([,rank])=>rank!=null && rank===p.ink?.hero);
            const test=['roll','reroll','theft'].includes(kind);
            const free=p.free && /^(.*) lance 1D(4|6|8|12|20|100) : (\d+)$/.exec(p.text);
            const draws=[];
            if(test && (distinction(p.die)||own||kind==='theft'||(mj&&kind==='reroll'))){
                draws.push([{formula:'1D100',dice:[p.die],total:p.die,
                    result:digits(p.die)+' / '+p.threshold+' · '+(p.success?'Réussite':'Échec')},
                    attackLabel(p)+p.name+' · '+p.skill]);
            }
            if(free && (own||(mj&&!p.ink)))draws.push([{formula:'1D'+free[2],dice:[+free[3]],total:+free[3]},free[1]+' · 1D'+free[2]]);
            if(kind==='impact')draws.push([p,attackLabel(p)+'Dégâts']);
            if(kind==='theft'&&p.dice?.length)draws.push([{...p,total:p.dice.reduce((a,b)=>a+b,0)},'Butin · '+p.formula]);
            if(kind==='deferred_notice'&&p.draw)draws.push([p.draw,p.label]);
            pendingRows.add(row);
            const publish=()=>{
                pendingRows.delete(row);
                const follow=feed.scrollHeight-feed.scrollTop-feed.clientHeight<24;
                append(row,false);
                onEvent?.(row);
                if(follow)feed.scrollTop=feed.scrollHeight;
            };
            if(kind==='message' && p.personal && p.text?.startsWith('Rage de Malphite')){
                const m=/1D(\d+) \((\d+)\)/.exec(p.text);
                if(m)draws.push([{formula:'1D'+m[1],dice:[+m[2]],total:+m[2]},'Rage de Malphite']);
            }
            const valid=draws.filter(([d])=>Dice2D.parse(d));
            if(!valid.length){enqueue(publish);return}
            valid.forEach(([draw,label],i)=>play(draw,label,i===valid.length-1?()=>{
                publishing=true;insert=0;
                try{publish()}finally{publishing=false}
            }:null));
        }
        // Une réponse perdue se redemande avec la même clé, jamais avec un nouveau tirage.
        async function send(action,params,done) {
            const command = JSON.stringify([action,params]);
            if (stopped || sending || uncertain || (command===lastCommand && performance.now()-lastClick<450)) return;
            const request = {p_session:session.id,p_request:crypto.randomUUID(),p_action:action,...params};
            async function submit() {
                if (sending || stopped) return;
                sending = true;
                uncertain = false;
                warning.replaceChildren();
                let reply;
                try {
                    reply = await db.rpc('table_action',request).abortSignal(AbortSignal.timeout(12000));
                } catch { reply = {error:true,status:0}; }
                sending = false;
                lastClick = performance.now();
                lastCommand = command;
                if (stopped) return;
                if (reply.error) {
                    if (!reply.status || reply.status>=500) {
                        uncertain = true;
                        warning.append('Réponse incertaine. ',button('Vérifier cette action',submit));
                    } else {
                        warning.append(reply.error.message,button('Fermer',()=>warning.replaceChildren()));
                    }
                    return;
                }
                done?.();
                session.clock?.emit('journal');
                sync();
            }
            await submit();
        }

        const target = n('select');
        target.setAttribute('aria-label','Destinataire');
        const roster = {sheets:[], companions:[]};
        let ranks = new Map();
        function tintWithdrawal(line) {
            const rank = ranks.get(line.dataset.withdrawer);
            line.classList.toggle('authored',!!rank);
            if (rank) {
                line.style.setProperty('--ink-edge',heroColor(rank));
                line.style.setProperty('--ink-name',heroColor(rank));
            }
        }
        function treasuryRoster(group, rows) {
            roster[group] = rows.map(c=>[c.name ?? [c.first_name,c.last_name].filter(Boolean).join(' ').trim(),c.journal_rank]);
            const next = new Map();
            for (const [name,rank] of [...roster.sheets,...roster.companions])
                next.set(name,next.has(name) ? null : rank);
            if (next.size===ranks.size && [...next].every(([name,rank])=>ranks.get(name)===rank)) return;
            ranks = next;
            feed.querySelectorAll('[data-withdrawer]').forEach(tintWithdrawal);
        }
        function recipients(sheets) {
            treasuryRoster('sheets',sheets.map(s=>s.c));
            if (!mj) return;
            const previous = target.selectedIndex < 0 && target.length ? null : target.value;
            const options = sheets.map(({c})=>['🔒 '+c.first_name+' '+(c.last_name||''),c.id]);
            const signature = JSON.stringify(options);
            if (target.dataset.options===signature) return;
            target.dataset.options = signature;
            target.replaceChildren(new Option('Tous les aventuriers',''));
            for (const [label,id] of options) target.add(new Option(label,id));
            target.value = previous;
        }
        let rolling=false;
        async function free(sides,b){
            if(rolling)return;
            rolling=true;
            b?.classList.add('rolling');
            try{
                await Register.send('die',{sides,game:session.id});
                warning.replaceChildren();

                session.clock?.emit('journal');
                sync();return true;
            }catch(e){warning.textContent=e.message}
            finally{setTimeout(()=>{rolling=false;b?.classList.remove('rolling')},430)}
        }
        {
            if(mj)recipients([]);
            const compose = n('div','event-compose');
            const text = n('textarea');
            text.rows = 1;
            if(mj) text.title='Vider le journal de cette session avec /deleteall';
            let clearing=false;
            text.placeholder = mj?'Raconter la suite… ou /roll 1d20':'/roll 1d20';
            text.setAttribute('aria-label',mj?'Message du MJ':'Commande de dés');
            const publish = button(mj?'Envoyer':'Lancer',async()=>{
                if(clearing) return;
                const copy = text.value.trim();
                if(mj && /^\/deleteall$/i.test(copy)){
                    clearing=true;
                    publish.disabled=true;
                    try {
                        if(!await confirmAction('Vider le journal de la session en cours pour tout le monde, messages privés compris ? Les événements restent en base pour les règles du jeu. Cette action est irréversible dans le journal.') || stopped) return;
                        warning.textContent='';
                        const {error}=await db.rpc('clear_session_journal',{p_session:session.id})
                            .abortSignal(AbortSignal.timeout(12000));
                        if(error) throw error;
                        if(text.value.trim()===copy) text.value='';
                        await sync();
                    } catch {
                        warning.textContent='Effacement non confirmé. Vérifiez le journal avant de réessayer.';
                    } finally {
                        clearing=false;
                        publish.disabled=false;
                    }
                    return;
                }
                if(!mj||/^\/roll/i.test(copy)){
                    const sides=Register.parse(copy);
                    if(!sides){warning.textContent='Commande attendue · /roll 1d4, 1d6, 1d8, 1d12, 1d20 ou 1d100';return}
                    if(await free(sides)&&text.value.trim()===copy)text.value='';
                    return;
                }
                if (!copy || target.selectedIndex < 0) return;
                send('message',{p_hero:target.value||null,p_text:copy},()=>{
                    if (text.value.trim()===copy) text.value='';
                });
            });
            target.onchange = () => compose.classList.toggle('whisper',!!target.value);
            text.onkeydown=e=>{
                if(e.key==='Enter'&&!e.shiftKey&&(!mj||/^\/(roll|deleteall$)/i.test(text.value.trim()))){
                    e.preventDefault();publish.click();
                }
            };
            if(mj)compose.append(target);
            compose.append(text,publish);
            host.append(compose);
        }

        // Le même SELECT sous RLS sert aux pages anciennes et au rattrapage.
        const pageSize=100, used=new Set(), details=new Map();
        let oldest,boot=true;
        const older=button('Charger les entrées précédentes',previous);
        const events=()=>db.from('session_events').select('id,created_at,kind,payload').eq('session_id',session.id);
        async function rows(query){
            const {data,error}=await query.limit(pageSize).abortSignal(AbortSignal.timeout(12000));
            if(error)throw error;
            return data;
        }
        async function previous(){
            if(stopped || older.disabled || !oldest)return;
            older.disabled=true;
            try{
                const data=await rows(events().lt('id',oldest).order('id',{ascending:false}));
                if(stopped||clearedThrough)return;
                const anchor=older.nextElementSibling;
                const top=anchor?.getBoundingClientRect().top;
                const fragment=document.createDocumentFragment();
                const cut=data.findIndex(row=>row.kind==='message'&&row.payload.clearJournal===true);
                if(cut>=0){
                    clearedThrough=data[cut].id;
                    data.splice(cut);
                    older.remove();
                }
                for(const row of data.reverse())append(row,true,fragment);
                feed.insertBefore(fragment,anchor);
                oldest=data[0]?.id;
                if(data.length<pageSize)older.remove();
                if(anchor)feed.scrollTop+=anchor.getBoundingClientRect().top-top;
                older.textContent='Charger les entrées précédentes';
            }catch{older.textContent='Réessayer le chargement';}
            finally{older.disabled=false;}
        }
        async function recent(){
            const data=await rows(events().order('id',{ascending:false}));
            const first=data.at(-1)?.id;
            // Une consigne de jet peut précéder la première page visible.
            if(data.length===pageSize){
                let before=first;
                const saved=new Map();
                while(!stopped){
                    const batch=await rows(events().eq('kind','modifier').lt('id',before).order('id',{ascending:false}));
                    for(const {payload:p} of batch)if(!saved.has(p.id))saved.set(p.id,p.amount);
                    if(batch.length<pageSize)break;
                    before=batch.at(-1).id;
                }
                for(const [id,value] of saved)modifiers.set(id,value);
            }
            return data.reverse();
        }
        function append(event,initial,destination=feed) {
            const {kind,payload:p} = event;
            if (kind==='deferred_notice') return;
            const line = n('div','event '+kind);
            const time = new Date(event.created_at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
            line.append(n('time','',time));
            if(kind==='theft'){
                line.append(n('strong','','🔒 '+Trade.report(p)));
                if(!initial&&distinction(p.die))notify(p,'special');
            } else if(kind==='commerce'){
                line.append(n('span','','🪙 '+p.text));
            } else if (kind==='card') {
                line.append(n('strong',p.saved?'pass':'fail',Grimoire.caption(p)));
                if (!initial) notify(p,'card');
            } else if (kind==='vital_detail') {
                const parent=destination.querySelector('[data-vital="'+p.event+'"]');
                if(parent) parent.append(n('strong','','🔒 '+p.text));
                else details.set(p.event,p.text);
                return;
            } else if (kind==='treasury') {
                const content = n('span');
                const match = /^(.+) retire du trésor · (\d+) PO$/u.exec(p.text);
                if (match) {
                    line.dataset.withdrawer = match[1];
                    content.append('🪙 💰 ',n('b','event-author',match[1]),' a retiré '+match[2]+' PO du trésor commun. 💰 🪙');
                    tintWithdrawal(line);
                } else content.textContent = '🪙 💰 '+p.text+' 💰 🪙';
                line.append(content);
            } else if (['damage','heal','magic','rest','combat'].includes(kind)) {
                if(kind==='magic' && p.cast && !initial)notify(p,'spell');
                line.dataset.vital=event.id;
                line.append(n('span','',kind==='combat'?p.text.replace(/^Nº \d+ · /,''):p.text));
            } else if (kind==='roll' || kind==='reroll') {
                const mark = distinction(p.die);
                const bonus = p.modifier ? ' (MJ '+signed(p.modifier)+')' : '';
                line.append(n('span','',(kind==='reroll'?'Relance · ':'')+attackLabel(p)+p.name+' · '+p.skill+' · D100 : '+(mark?digits(p.die):p.die)+
                    ' · Seuil '+p.threshold+bonus),n('strong',p.success?'pass':'fail',p.success?'✓ Réussite':'✗ Échec'));
                if (mark && !initial) notify(p,'special');
                if (mark) line.append(n('strong','d100-badge '+mark.style,mark.label));
                if (mj && kind==='roll' && !p.battle && !used.delete(event.id)) {
                    const retry = button('Relancer',()=>send('reroll',{p_original:event.id},()=>retry.remove()));
                    rerolls.set(event.id,retry);
                    line.append(retry);
                } else if (mj && kind==='reroll') {
                    if(!rerolls.has(p.original))used.add(p.original);
                    rerolls.get(p.original)?.remove();
                    rerolls.delete(p.original);
                }
            } else if (kind==='impact') {
                const text=attackLabel(p)+(p.critical?'Coup critique · ':'')+'Dégâts bruts · '+p.formula+' · '+(p.dice.length?'['+p.dice.join(', ')+'] ':'')+'= '+p.total;
                line.append(n('span','','🔒 '+text));
                if (!initial && !Dice2D.parse(p)) notify(text,'die-result impact');
            } else if (kind==='message') {
                if(p.personal)line.classList.add('personal-event');
                else if (p.to) line.classList.add('whisper');
                line.append(n('b','',p.personal?'🔒':p.to?'🔒 MJ → '+p.to:'MJ'),n('span','',p.text));
            } else if (kind==='modifier') {
                if(destination===feed)modifiers.set(p.id,p.amount);
                if (p.consumed) return;
                line.append(n('span','','🔒 '+p.name+' · '+(p.amount?'Prochain jet '+signed(p.amount):'Modificateur annulé')));
            } else if (kind==='progress') {
                if (!p.manual && p.count!==0) return;
                const subject = p.attribute ? attributes.get(p.attribute)+' et compétences associées' : p.skill;
                const usage = p.count!=null?' · '+p.count+'/10':' · 6 compétences actualisées';
                line.append(n('span','','🔒 '+p.name+' · '+subject+' · '+p.value+' %'+usage));
                if (p.talents?.length) {
                    const text = '✦ Talent débloqué · '+p.name+' · '+p.talents.join(' • ');
                    line.append(n('strong','gift-text',text));
                    if (!initial) notify(text,'new-gift');
                }
            } else return;
            if(p.avoided){
                line.classList.add('dodged');
                if(!initial)notify(p.text,'die-result dodged');
            }
            if (kind!=='message' && kind!=='treasury') paintAuthor(line,p.ink);
            if(p.free)line.classList.add('free-result');
            if(p.avoided||/ esquive[.!]$/.test(p.text||'')&&kind==='combat'){
                line.classList.add('dodged');
                if(!p.text.includes('Aucun dégât'))line.append(' Aucun dégât.');
                line.insertBefore(Register.feather(),line.firstChild.nextSibling);
            }
            if(event.id<=clearedThrough){
                rerolls.delete(event.id);
                return;
            }
            if(details.has(event.id)){
                line.append(n('strong','','🔒 '+details.get(event.id)));
                details.delete(event.id);
            }
            destination.append(line);
        }

        async function sync() {
            if (stopped || document.hidden || !navigator.onLine) return;
            if (reading) { again = true; return; }
            const ready=waiting.splice(0);
            const generation = connection;
            reading = true;
            let changed = false;
            const music=[];
            try {
                while (!stopped) {
                    const data=boot?await recent():await rows(events().gt('id',cursor).order('id'));
                    if(stopped || generation!==connection)return;
                    const firstPage=boot;
                    if(boot){
                        boot=false;
                        oldest=data[0]?.id;
                        if(data.length===pageSize)feed.prepend(older);
                        if(modifiers.size)changed=true;
                    }
                    if(!data.length)break;
                    const follow = feed.scrollHeight-feed.scrollTop-feed.clientHeight<24;
                    for (const row of data) {
                        if (row.id<=cursor) continue;
                        if(row.kind==='message' && row.payload.clearJournal===true){
                            clearedThrough=cursor=row.id;
                            feed.replaceChildren();
                            details.clear();
                            rerolls.clear();
                            continue;
                        }
                        if(row.kind==='music'){
                            cursor=row.id;
                            if(!initial)music.push(row);
                            continue;
                        }
                        if(initial)append(row,true);else present(row);
                        cursor = row.id;

                        // Les compétences sont déjà suivies par skillsRevision dans la table.
                        if (row.kind==='modifier' || (row.kind==='progress' && (!onEvent || row.payload.attribute))) changed = true;
                    }
                    if (follow) feed.scrollTop = feed.scrollHeight;
                    if (firstPage || data.length<pageSize) break;
                }
                feed.dataset.phase='ready';
                status.textContent = '';
                onMusic?.(music,initial);
                initial = !navigator.onLine;
            } catch {
                session.clock?.incident?.();
                initial = true;
                feed.dataset.phase='retry';
                status.textContent = 'Synchronisation interrompue · nouvel essai automatique';
            } finally {
                if(!stopped)ready.forEach(enqueue);
                if (changed && !stopped) await Promise.resolve().then(reload).catch(()=>session.clock?.incident?.());
                reading = false;
                if (again) { again=false; sync(); }
            }
        }
        function tools(panel,sheet) {
            const id = sheet.c.id;
            const amount = modifiers.get(id)||0;
            if (amount) panel.append(n('p','next-roll','Prochain jet · MJ '+signed(amount)));
            if (!mj) return;
            const bar = n('div','hero-actions');
            const input = n('input');
            input.type = 'number';
            input.min = '-100';
            input.max = '100';
            input.step = '1';
            input.placeholder = '± %';
            input.setAttribute('aria-label','Modificateur du prochain jet');
            input.value = amount || '';
            const set = value => send('modifier',{p_hero:id,p_amount:value});
            bar.append(input,button('Appliquer',()=>{
                if (input.value!=='' && input.reportValidity()) set(input.valueAsNumber);
            }),button('Annuler',()=>set(0)));
            panel.append(n('small','','Prochain jet · entier de −100 à +100'),bar);
        }
        function skillLine(sheet,skill,count) {
            const id = sheet.c.id;
            const modifier = modifiers.get(id)||0;
            const effective=CharacterSheet.effective(skill,sheet.magic,sheet.dodge,sheet.c.rogue?.stealth);
            const gear=effective-skill.value;
            const factors=sheet.contributions?.[skill.skill_key]||{};
            if(mj&&!sheet.c.alternate){
              const row=Register.skill(id,{...skill,effective},reload,gear?'Base '+skill.value+' %':'');
              CharacterSheet.mark(row.querySelector('b'),sheet.sources,skill.skill_key,skill.value,effective,factors);
              return row;
            }
            const threshold=skill.skill_key==='leadership'?Math.min(100,effective+modifier):effective+modifier;
            const line = button('',()=>send(mj?'credit':'roll',mj?
                {p_hero:id,p_key:skill.skill_key}:{p_key:skill.skill_key,p_text:skill.context}));
            if(mj&&sheet.c.model)line.disabled=true;
            line.className = 'hero-skill';
            line.title = mj?'Créditer une utilisation sans jet':'Lancer le D100';
            line.setAttribute('aria-label',line.title+' · '+skill.skill_name+' · seuil '+threshold+' % · '+skill.usage_count+'/10');
            const name = n('span','',(mj?'＋ ':'⚄ ')+skill.skill_name);
            if (gear || modifier) name.append(n('small','skill-bonus',
                skill.value+' %'+(gear?' · bonus '+signed(gear):'')+(modifier?' · MJ '+signed(modifier):'')));
            line.append(name,n('b','',threshold+' %'),count);
            CharacterSheet.mark(line.querySelector('b'),sheet.sources,skill.skill_key,skill.value,threshold,{...factors,MJ:modifier});
            return line;
        }
        function attribute(section,sheet,key) {
            if (!mj || sheet.attrs[key]>=100) return;
            const label = attributes.get(key);
            section.append(button('Augmenter '+label+' de 1',async ()=>{
                if (await window.confirmAction(label+' +1 et +1 aux six compétences associées de '+sheet.c.first_name+' ?'))
                    send('attribute',{p_hero:sheet.c.id,p_key:key});
            }));
        }
        // Après coupure, la première lecture rattrape uniquement l’historique.
        function suspend() {
            connection++;
            initial=true;
            cancel?.();cancel=null;activeLocal?.();activeLocal=null;
            if(notice.popover){notice.hidePopover();notice.removeAttribute('popover')}
            clearTimeout(timer);
            showing=false;
            const remaining=queue.splice(0).concat(waiting.splice(0));
            if(!stopped)for(const job of remaining){
                if(typeof job==='function' && job.keep)job();
                if(job[1]==='dice'&&job[0].local)job[0].done?.();
            }
            if(!stopped)for(const row of pendingRows)append(row,true);
            pendingRows.clear();
            notice.replaceChildren();
        }
        function resume() {
            suspend();
            sync();
        }
        window.addEventListener('offline',suspend);
        window.addEventListener('online',resume);
        window.addEventListener('pagehide',suspend);
        const unwatch=session.clock?.watch('journal',sync,3000,3500);
        const poll = unwatch?null:setInterval(sync,3000);
        document.addEventListener('visibilitychange',sync);
        return {sync,play,afterRead,afterDice:enqueue,dice:()=>Register.bar(free),treasuryRoster,recipients,tools,skillLine,attribute,stop(){
            stopped=true;
            release();unwatch?.();clearInterval(poll);
            suspend();
            window.removeEventListener('offline',suspend);
            window.removeEventListener('online',resume);
            window.removeEventListener('pagehide',suspend);
            document.removeEventListener('visibilitychange',sync);
        }};
    }
    return {mount};
})();
