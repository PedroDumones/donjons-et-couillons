// La participation est enregistrée côté serveur. La vue ouverte reste locale.
window.GameTable = {
    stop() {},
    mount(dashboard, campaign, mj) {
        this.stop();
        const home = dashboard.querySelector('#dashboardHome');
        const header = dashboard.querySelector('.dashboard-header');
        const card = dcNode('section', 'game-card');
        const table = dcNode('section', 'game-room');
        let disposeRoom, stopped=false;
        table.dataset.phase='idle';
        const approvals=mj && window.Modules?.dashboard(dashboard,campaign.id);
        const message = dcNode('p', 'game-notice');
        message.setAttribute('role', 'status');
        table.hidden = true;
        home.prepend(card);
        dashboard.prepend(message, table);
        const args = {p_campaign: campaign.id};
        const date = value => new Date(value).toLocaleString('fr-FR', {dateStyle:'medium', timeStyle:'short'});
        const label = s => 'Session nº ' + s.number + (s.title ? ' — ' + s.title : '');
        let snapshot, seated = null, busy = false, revision = 0, pending = null;
        const live = () => !stopped && dashboard.isConnected;
        const drawTitle = () => {
            const title = dcNode('h3', '', 'La table des aventuriers');
            const crest = dcNode('div', 'game-crest');
            crest.setAttribute('aria-hidden', 'true');
            crest.innerHTML = `<svg viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M48 4 87 26v44L48 92 9 70V26Z" opacity=".4"/>
                <path d="M48 12 78 29 75 62 48 82 21 62 18 29Z M18 29l60 0-30 53Z M21 62 48 12l27 50Z"/>
                <path fill="currentColor" d="m48 35 3 8 7 3-7 3-3 9-3-9-7-3 7-3Z"/>
            </svg>`;
            card.replaceChildren(crest, title);
        };
        async function rpc(name, params) {
            const query=db.rpc(name,params);
            const {data,error}=await (name==='current_game_session' && query.abortSignal
                ? query.abortSignal(AbortSignal.timeout(12000)) : query);
            if (error) throw error;
            return data;
        }
        function button(text, action, secondary = false) {
            const b = dcNode('button', secondary ? 'game-secondary' : '', text);
            b.type = 'button';
            b.onclick = async () => {
                if (busy || !live() || !b.isConnected) return;
                b.setAttribute('aria-busy','true');
                busy = b.disabled = true;
                ++revision;
                message.textContent = '';
                try { await action(); }
                catch (error) { message.textContent = error.message; }
                finally {
                    b.removeAttribute('aria-busy');
                    busy = b.disabled = false;
                    if (live()) await refresh();
                }
            };
            return b;
        }
        function modal(title, content) {
            const dialog = dcNode('dialog', 'game-modal');
            dialog.setAttribute('aria-label', title);
            dialog.append(dcNode('h2','',title), content);
            dashboard.append(dialog);
            return new Promise(resolve => {
                dialog.addEventListener('close', () => {
                    dialog.remove();
                    resolve(dialog.returnValue);
                }, {once:true});
                dialog.showModal();
            });
        }
        async function launch() {
            const box = dcNode('div');
            const input = dcNode('input');
            input.placeholder = 'Ex. Les portes de la citadelle';
            const name = dcNode('label','','Titre facultatif');
            name.append(input);
            const buttons = dcNode('div','game-actions');
            for (const [value,text] of [['cancel','Annuler'],['start','Lancer la session']]) {
                const b = dcNode('button', value === 'cancel' ? 'game-secondary' : '', text);
                b.onclick = () => box.closest('dialog').close(value);
                buttons.append(b);
            }
            box.append(name, buttons);
            if (await modal('Lancer une session', box) === 'start' && live()) {
                await rpc('open_game_session', {...args,p_title:input.value.trim() || null});
            }
        }
        async function history() {
            const rows = await rpc('game_session_history',args);
            if (!live()) return;
            const box = dcNode('div');
            if (!rows.length) box.append(dcNode('p','','Aucune session terminée.'));
            for (const row of rows) {
                box.append(dcNode('strong','',label(row)),
                    dcNode('p','',date(row.opened_at) + ' → ' + date(row.ended_at)));
            }
            const back = dcNode('button','','Fermer');
            back.onclick = () => box.closest('dialog').close();
            box.append(back);
            await modal('Historique des sessions',box);
        }
        function exit(text = '') {
            disposeRoom?.();
            disposeRoom = null;
            table.dataset.phase='idle';
            seated = null;
            cadence();connectPortal();
            table.hidden = true;
            home.hidden = header.hidden = false;
            table.replaceChildren();
            message.textContent = text;
            window.scrollTo(0,0);
        }
        function finish(s) {
            return button('Terminer la session', async () => {
                if (!await window.confirmAction('Terminer la session nº ' + s.number + ' pour toute la table ?') || !live()) return;
                await rpc('end_game_session',{p_session:s.id});
                exit('Session nº ' + s.number + ' terminée.');
            }, true);
        }
        function indicator() {
            return dcNode('span','game-open',mj ? 'Session en cours' : 'Une session est en cours');
        }
        async function enter(s) {
            const params = {p_session:s.id};
            if(!live() || table.dataset.phase!=='idle')return;
            table.dataset.phase='joining';
            try {
                await loadAssets('board','atlas','music','room');
                if (!live()) return;
                if (!mj) await rpc('join_game_session',params);
            } catch(error) {
                table.dataset.phase='idle';
                throw error;
            }
            if (!live()) return;
            table.dataset.phase='mounting';
            approvals?.close?.();
            seated = s.id;
            disconnectPortal();cadence();
            home.hidden = header.hidden = true;
            table.hidden = false;
            const actions = dcNode('div','game-actions');
            actions.append(button('← Retour au tableau de bord',async () => {
                exit();
                if (!mj) await rpc('leave_game_session',params);
            }));
            if (mj) actions.append(finish(s));
            try {
                disposeRoom = TableView.mount(table, campaign, s, mj, label(s), actions, message);
                table.dataset.phase='ready';
            } catch(error) {
                exit();
                throw error;
            }
            window.scrollTo(0,0);
        }
        function render(s) {
            drawTitle();
            const actions = dcNode('div','game-actions');
            if (!s) {
                card.append(dcNode('strong','',mj ? 'Aucune session en cours' : 'La table est fermée'));
                if (mj) actions.append(button('Lancer une session',launch));
                else card.append(dcNode('p','',"Votre maître du jeu n'a pas encore lancé de session."));
            } else {
                card.append(indicator(),dcNode('h4','',label(s)),
                    dcNode('p','',mj ? 'Ouverte le ' + date(s.opened_at) : 'Le maître du jeu vous attend.'));
                if (mj) actions.append(button('Accéder à la table',()=>enter(s)),finish(s));
                else if (s.ready) actions.append(button('Rejoindre la session',()=>enter(s)));
                else {
                    card.append(dcNode('p','','Finalisez votre personnage pour rejoindre la table.'));
                    actions.append(button('Poursuivre la création',()=>openCharacterCreation(campaign.id)));
                }
            }
            if (mj) actions.append(button('Historique des sessions',history,true));
            if (actions.childElementCount) card.append(actions);
        }
        async function refresh() {
            if (!live() || document.hidden || !navigator.onLine) return;
            if (busy || pending!=null){again=true;return;}
            again=false;
            const request = ++revision;
            pending = request;
            try {
                const s = await rpc('current_game_session',args);
                if (request !== revision || !live()) return;
                latest=s;
                if(!seated) approvals?.sync?.(s,true);
                window.Atlas?.sync(campaign.id);
                window.Encyclopedia?.sync(campaign.id);
                if (seated && seated !== s?.id) exit('Le maître du jeu a terminé la session. Retour au tableau de bord.');
                const next = JSON.stringify(s);
                if (snapshot !== next) render(s);
                snapshot = next;
                if (message.textContent === offline) message.textContent = '';
            } catch {
                if (request === revision && live()) message.textContent = offline;
            } finally {
                if (pending === request) pending = null;
                if(again && !busy){again=false;queueMicrotask(refresh);}
            }
        }
        const offline = 'État de la table indisponible. Nouvelle tentative automatique…';
        card.textContent = 'Consultation de la table…';
        let latest,channel,joined=false,everJoined=false,again=false,timer,burst,full=false;
        function schedule(all=true){
            if(!live() || document.hidden || seated)return;
            full ||= all;
            if(burst)return;
            burst=setTimeout(()=>{
                burst=null;
                const readAll=full;
                full=false;
                if(!live() || document.hidden || seated)return;
                if(readAll)refresh();
                else approvals?.sync?.(latest,true);
            },100);
        }
        function cadence(){
            clearInterval(timer);
            timer=setInterval(refresh,seated?5000:joined?50000:10000);
        }
        function resume(){
            if(!document.hidden && live() && navigator.onLine)refresh();
        }
        function connectPortal(){
            if(!db.channel || channel)return;
            channel=db.channel('portal-'+campaign.id)
                .on('postgres_changes',{event:'*',schema:'public',table:'portal_editions',
                    filter:'campaign=eq.'+campaign.id},event=>{
                    if(event.new?.private){if(mj)schedule(false);}
                    else schedule();
                });
            const subscribed=channel;
            channel.subscribe(state=>{
                if(!live() || channel!==subscribed || seated)return;
                joined=state==='SUBSCRIBED';
                cadence();
                if(joined && everJoined)schedule();
                everJoined=true;
            });
        }
        function disconnectPortal(){
            const old=channel;
            channel=null;joined=false;
            if(old)db.removeChannel(old);
        }
        cadence();
        connectPortal();
        document.addEventListener('visibilitychange',resume);
        window.addEventListener('online',resume);
        this.stop = () => {
            stopped=true;table.dataset.phase="closed";
            approvals?.stop?.();
            window.Atlas?.close();
            window.Encyclopedia?.close();
            disposeRoom?.();
            ++revision;
            clearInterval(timer);
            clearTimeout(burst);
            disconnectPortal();
            document.removeEventListener('visibilitychange',resume);
            window.removeEventListener('online',resume);
        };
        refresh();
    }
};
