// Un seul lecteur par panneau. Les jauges anticipent les clics puis se recalent sur la réponse serveur.
window.Vitals = (() => {
  const node = (tag, text, cls = '') => dcNode(tag, cls, text);
  const states = {
    pending: 'En attente',
    accepted: 'Acceptée',
    denied: 'Refusée',
    group: 'Satisfaite par le repos collectif',
  };
  const labels = { hp: 'PV', mp: 'PM' };
  function mount(host, campaign, mj, session = null, initial = null, stats = null, onWrite = null, observe = null, onForms = null) {
    const panel = node('section', null, 'vitals'),
      content = node('div'),
      status = node('small');
    status.setAttribute('role', 'status');
    panel.append(content, status);
    let rows = [],
      selected = initial,
      busy = false,
      reading = false,
      pendingRead = false,
      epoch = 0,
      stopped = false;
    const live = () => !stopped && host.isConnected;
    function button(text, title, fn) {
      const b = node('button', text);
      b.title = title;
      b.type = 'button';
      b.setAttribute('aria-label', title);
      b.onclick = async (e) => {
        if (!busy && e.detail < 2) await fn();
      };
      return b;
    }
    const queue = [];
    async function send(action, h = null, args = {}, gauge = false) {
      if (!live() || (busy && (!gauge || !panel.hasAttribute('data-adjusting')))) return;
      queue.push({
        p_campaign: campaign,
        p_session: session?.id || null,
        p_command: crypto.randomUUID(),
        p_action: action,
        p_hero: h?.id || null,
        ...args,
      });
      if (busy) return;
      busy = true;
      epoch++;reading=false;
      panel.dataset.phase='saving';
      panel.toggleAttribute('data-adjusting', gauge);
      panel.setAttribute('aria-busy', 'true');
      status.textContent = 'Enregistrement…';
      let failures = 0;
      // Conserver l’ordre, la cible et l’identifiant de chaque clic, même si la fiche change.
      while (queue.length) {
        const command = queue.shift();
        try {
          const { error } = await db.rpc('vital_action', command);
          if (error) throw error;
        } catch (e) {
          failures++;
          status.textContent = e.message || 'Action impossible';
        }
      }
      if (!failures) status.textContent = '✓ Action enregistrée';
      else if (gauge) status.textContent = failures + ' action(s) non confirmée(s). Vérifiez les jauges.';
      busy = false;
      panel.removeAttribute('aria-busy');
      panel.removeAttribute('data-adjusting');
      if (live()) {
        if(mj)session?.clock?.emit('vitals');
        onWrite?.();
        await sync(true);
      }
    }
    function controls(h, key, label) {
      const minus = button('−', 'Retirer des ' + label);
      const plus = button('+', 'Ajouter des ' + label);
      const full = button('Plein', 'Restaurer les ' + label);
      const max = h[key + 'Max'];
      function limits() {
        minus.disabled = h[key] <= 0;
        plus.disabled = full.disabled = h[key] >= max;
      }
      for (const [b, op] of [
        [minus, '-'],
        [plus, '+'],
        [full, '_full'],
      ]) {
        b.className = 'gauge-step';
        b.title = op === '_full' ? 'Restaurer les ' + label : op + '1 ' + label;
        b.onclick = () => {
          if (b.disabled || !host.contains(b) || (busy && !panel.hasAttribute('data-adjusting'))) return;
          h[key] = op === '_full' ? max : h[key] + (op === '+' ? 1 : -1);
          limits();
          meters(h);
          send(key + op, h, op === '_full' ? {} : { p_amount: 1 }, true);
        };
      }
      limits();
      const meter = host.querySelector('.hero-id[data-vitals="' + h.id + '"] i.' + label)?.parentElement;
      if (!meter) return;
      const group = node('div', null, 'gauge-strip ' + label);
      meter.replaceWith(group);
      group.append(minus, meter, plus, full);
    }
    function meters(h) {
      for (const [i, key] of ['hp', 'mp'].entries()) {
        const card = host.querySelector('[data-vitals="' + h.id + '"]');
        const fill = stats
          ? stats.children[i].querySelector('.hero-meter i, .fs-meter div')
          : card?.querySelector('i.' + labels[key]);
        if(key==='hp')card?.classList.toggle('zero-life',h.hp===0);
        if (!fill) continue;
        fill.closest('.hero-meter')?.classList.toggle('transformed',!!h.form?.active);
        fill.style.width = (h[key + 'Max'] ? (100 * h[key]) / h[key + 'Max'] : 0) + '%';
        if(stats && fill.matches('i')) fill.nextElementSibling.textContent=labels[key]+' '+h[key]+' / '+h[key+'Max'];
        const text = stats ? stats.children[i].querySelector('.fs-value') : fill.nextElementSibling;
        text.textContent = (stats ? '' : labels[key] + '   ') + h[key] + ' / ' + h[key + 'Max'];
        if(fill.matches('i'))CharacterSheet.meter(fill.nextElementSibling,key,h[key],h[key+'Max']);
      }
    }
    function row(...children) {
      const r = node('div', null, 'vital-row');
      r.append(...children);
      return r;
    }
    function restButton(fn, pending = false) {
      const title = mj ? 'Repos collectif' : 'Demander un repos';
      const action = button(title, title, fn);
      action.className = 'rest-action';
      action.disabled = pending;
      action.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" viewBox="0 0 56 52"><path fill="#ffe5a0" d="M37 5A21 21 0 1 0 49 36A19 19 0 0 1 37 5"/><path fill="#fff3cd" d="M40 11l2 7 6 2-6 2-2 7-2-7-6-2 6-2ZM52 3l1 4 3 1-3 1-1 4-1-4-3-1 3-1ZM6 3l1 4 3 1-3 1-1 4-1-4-3-1 3-1Z"/></svg>');
      const hint = mj
        ? '(Restaure tous les PV et PM et renouvelle les talents quotidiens de tous les aventuriers actifs, même absents.)'
        : '(Après accord du MJ, tous vos PV et PM sont restaurés et vos talents quotidiens sont à nouveau disponibles.)';
      if('showPopover' in HTMLElement.prototype){
        if(mj)action.classList.add('group-rest');
        action.removeAttribute('title');
        const tip=node('span',hint,'rest-hint');
        tip.popover='manual';
        action.append(tip);
        const show=()=>{
          tip.showPopover?.();
          const r=action.getBoundingClientRect();
          tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-5,r.left))+'px';
          tip.style.top=(r.top>tip.offsetHeight+6?r.top-tip.offsetHeight-5:r.bottom+5)+'px';
        };
        action.onfocus=action.onmouseenter=show;
        action.onblur=action.onmouseleave=()=>tip.hidePopover?.();
      }else action.title=hint;
      action.setAttribute('aria-description', hint);
      content.append(action);
    }
    function render() {
      const open = content.querySelector('details')?.open;
      content.replaceChildren();
      // Réutiliser la barre existante et son animation lors des actualisations.
      for (const group of host.querySelectorAll('.gauge-strip')) {
        group.replaceWith(group.querySelector('.hero-meter'));
      }
      rows.forEach(meters);
      for(const row of rows)if(row.id===selected){
        const dest=stats?.children[1]||host.querySelector('[data-vitals="'+row.id+'"] .hero-vitals');
        Bard.meter(dest,row,mj,session,()=>sync(true));
      }
      const h = rows.find((x) => x.id === selected);
      if (mj) {
        restButton(async () => {
          if (
            await window.confirmAction(
              'Accorder un repos collectif à tous les personnages actifs de la campagne, y compris les absents et déconnectés ? Les PV, PM et talents quotidiens seront restaurés et les demandes en attente satisfaites.',
            )
          )
            await send('group');
        });
      }
      const talents = !mj && host.querySelector('.hero-talents');
      if (talents) {
        for (const heading of talents.querySelectorAll('h4')) {
          const gift = h?.gifts.find(t=>t.name===heading.textContent);
          heading.dataset.remaining = gift ? Math.max(0,gift.limit-gift.used)+'/'+gift.limit+' dispo.' : '';
        }
      }
      if (!h) return;
      if(session && !mj && h.form?.can){
        const trigger=node('button',h.form.title,'personal-trigger');
        trigger.type='button';
        trigger.onclick=async()=>{
          trigger.disabled=true;
          try{
            await Personal.rpc(h.id,'activate',{token:h.form.token,game:session.id});
            await sync(true);
          }catch(e){status.textContent=e.message;trigger.disabled=false;}
        };
        content.append(trigger);
      }
      if (!mj) {
        restButton(() => send('request', h), h.request?.status === 'pending');
        if (h.request) content.append(node('small', states[h.request.status] || ''));
      } else if (session) {
        for (const [key, label] of Object.entries(labels)) {
          controls(h, key, label);
        }
      }
      if (talents || !h.gifts.length) return;
      const gifts = node('details');
      gifts.open = !!open;
      gifts.append(node('summary', 'Talents limités · ' + h.gifts.length));
      for (const t of h.gifts) {
        const left = Math.max(0, t.limit - t.used);
        const r = row(
          node(
            'span',
            t.name +
              ' · ' +
              (t.period === 'daily' ? 'jour' : 'semaine') +
              ' · ' +
              left +
              '/' +
              t.limit +
              ' dispo.',
          ),
        );
        if (mj) {
          const use = button('Utilisé', 'Utiliser ' + t.name, () => send('use', h, { p_gift: t.id }));
          const undo = button('↶', 'Corriger une utilisation de ' + t.name, () =>
            send('undo', h, { p_gift: t.id }),
          );
          use.disabled = !left;
          undo.disabled = !t.used;
          r.append(use, undo);
        }
        gifts.append(r);
      }
      content.append(gifts);
    }
    async function sync(force = false,delta) {
      if (!live()) {
        stop();
        return;
      }
      if(busy){pendingRead=true;return;}
      if (!force && (document.hidden || (!session && !panel.getClientRects().length))) return;
      if (reading) {pendingRead=true;return;}
      pendingRead=false;
      panel.dataset.phase=rows.length?'refreshing':'loading';
      const ticket = ++epoch;
      reading = true;
      try {
        const direct=()=>db.rpc('vital_state', { p_campaign: campaign }).abortSignal(AbortSignal.timeout(10000));
        const {data,error}=await (delta?delta(direct):direct());
        if (!live() || ticket !== epoch) return;
        if (error) throw error;
        if (status.dataset.failed) {
          status.textContent = '';
          delete status.dataset.failed;
        }
        panel.dataset.phase='ready';
        observe?.(data.map(({name,hp,hpMax})=>({name,hp,hpMax})));
        if (JSON.stringify(rows) !== JSON.stringify(data)) {
          const previous=rows;
          rows = data;
          try { onForms?.(data); render(); }
          catch(error){rows=previous;throw error;}
        }
      } catch (error) {
        if (ticket === epoch) {
          session?.clock?.incident?.();
          panel.dataset.phase='retry';
          status.dataset.failed = '1';
          const reason=error?.code==='57014'?'délai serveur dépassé':error?.code||'connexion ou affichage';
          status.textContent = 'PV, PM et repos · '+reason+' · nouvel essai automatique';
        }
      } finally {
        if (ticket === epoch) {
          reading=false;
          if(pendingRead){
            pendingRead=false;
            if(session?.clock)session.clock.wake('vitals');
            else sync();
          }
        }
      }
    }
    function attach(id, after) {
      selected = id;
      if (after) after.after(panel);
      else host.append(panel);
      render();
    }
    const unwatch=session?.clock?.watch('vitals',delta=>sync(false,delta),3000,5500);
    const timer=unwatch?null:setInterval(()=>sync(),3000);
    function stop() {
      stopped = true;
      unwatch?.();
      clearInterval(timer);
    }
    attach(initial);
    sync(true);
    return { attach, sync, stop };
  }
  return { mount };
})();
