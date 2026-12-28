window.Movement = (() => {
  const cell = 100;
  const cellCenter = n => (Math.floor(n / cell) + 0.5) * cell;
  const metres = 1.5;
  const fmt = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 1});
  const base = 6, bonus = 4;
  const marathon = '+' + bonus + ' cases de déplacement par tour.';
  const description = t => t.name === 'Marathonien' ? marathon : t.description;
  function allowance(talents) {
    return base + (talents.some(t => t.active !== false && (t.talent_catalog || t).name === 'Marathonien') ? bonus : 0)
      + Number(talents.some(t => t.active !== false && (t.talent_catalog || t).name === 'Infatigable'));
  }
  function badge(talents,steps,dawn=0,rogue=0,gear=0) {
    const innate=Math.max(allowance(talents),base+dawn,base+rogue);
    const n = steps||innate+gear;
    const origin = rogue&&innate===base+rogue?'à l’Art des mains sales':dawn&&innate===base+dawn?'au Poing de l’Aurore':innate===11?'à Marathonien et Infatigable':innate===7?'à Infatigable':'à Marathonien';
    const tag = document.createElement('div');
    tag.className = 'movement-badge';
    const text = 'Déplacement : ' + n + ' cases — ' + fmt.format(n * metres) + ' m'
      + (!steps && innate > base ? ' (dont +' + (innate-base) + ' cases grâce '+origin+')' : '')
      + (!steps && gear ? ' · Équipement +'+gear : '');
    tag.setAttribute('role','img');
    tag.setAttribute('aria-label',text);
    tag.tabIndex = 0;
    tag.innerHTML = `<svg width="20" height="22" viewBox="0 0 24 26" fill="currentColor" aria-hidden="true">
      <path d="M4 16C3 13 0 8 4 6S11 10 10 15Z M4 18L10 17V20C9 24 5 24 4 18Z"/>
      <path d="M14 11C13 6 16 0 20 2S21 9 20 12Z M14 13L20 14C19 21 13 19 14 13Z"/>
    </svg>`;
    for(let i=0;i<n;i++){
      const square=document.createElement('span');
      square.className=i<base?'step':'step extra';
      tag.append(square);
    }
    const tip=document.createElement('span');
    tip.className='movement-tip';
    tip.popover='manual';
    tip.textContent=text;
    tip.hidden=true;
    tag.append(tip);
    let timer;
    function hide(){
      clearTimeout(timer);
      tip.hidePopover?.();
      tip.hidden=true;
    }
    function show(){
      tip.hidden=false;
      tip.showPopover?.();
      const r=tag.getBoundingClientRect(), w=tip.offsetWidth, h=tip.offsetHeight;
      tip.style.left=Math.max(6,Math.min(innerWidth-w-6,r.left+(r.width-w)/2))+'px';
      tip.style.top=(r.top>h+10?r.top-h-6:r.bottom+6)+'px';
    }
    tag.onpointerenter=e=>{if(e.pointerType==='mouse')show();};
    tag.onpointerleave=e=>{if(e.pointerType==='mouse')hide();};
    tag.onfocus=()=>{if(tag.matches(':focus-visible'))show();};
    tag.onblur=hide;
    tag.onkeydown=e=>{if(e.key==='Escape')hide();};
    tag.onclick=e=>{
      // Un toucher ne doit pas ouvrir la fiche sous-jacente du MJ.
      e.stopPropagation();
      show();
      clearTimeout(timer);
      timer=setTimeout(hide,3500);
    };
    return tag;
  }
  function distance(dx, dy) {
    const n = Math.hypot(dx, dy) / cell;
    return fmt.format(n * metres) + ' m · ' + fmt.format(n) + (Math.round(n * 10) < 20 ? ' case' : ' cases');
  }
  return {cell, cellCenter, description, allowance, badge, distance};
})();
