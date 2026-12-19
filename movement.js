window.Movement = (() => {
  const cell = 100;
  const cellCenter = n => (Math.floor(n / cell) + 0.5) * cell;
  const metres = 1.5;
  const fmt = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 1});
  const bonus = 4;
  const marathon = '+' + bonus + ' cases de déplacement par tour.';
  const description = t => t.name === 'Marathonien' ? marathon : t.description;
  function allowance(talents) {
    return 6 + (talents.some(t => t.active !== false && (t.talent_catalog || t).name === 'Marathonien') ? bonus : 0);
  }
  function badge(talents) {
    const n = allowance(talents);
    const tag = document.createElement('div');
    tag.className = 'movement-badge';
    tag.title = 'Déplacement par tour';
    tag.textContent = '👣 ' + n + ' cases · ' + fmt.format(n * metres) + ' m';
    tag.setAttribute('aria-label', tag.title + ' ' + tag.textContent);
    return tag;
  }
  function distance(dx, dy) {
    const n = Math.hypot(dx, dy) / cell;
    return fmt.format(n * metres) + ' m · ' + fmt.format(n) + (Math.round(n * 10) < 20 ? ' case' : ' cases');
  }
  return {cell, cellCenter, description, allowance, badge, distance};
})();
