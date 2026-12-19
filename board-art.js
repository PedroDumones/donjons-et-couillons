// Coordonnées du monde indépendantes du zoom. Les cartes originales restent chez le MJ.
window.BoardArt = (() => {
  const size = 768;
  const pawnSizes = new Map([[50,'Petit'],[100,'Normal'],[150,'Grand'],[200,'Immense']]);
  const defaultDiameter = 80;
  // Projection de lecture uniquement. Les coordonnées et la scène éditable restent intactes.
  function projectPawn(item, appearances) {
    if (item.type !== 'hero') return item;
    const overlay = appearances?.get(item.id);
    if (!overlay) return item;
    const w = pawnSizes.has(overlay.percent) ? defaultDiameter * overlay.percent / 100 : item.w;
    return { ...item, w, h:w, portrait:overlay.portrait ?? item.portrait };
  }
  const token = (o) => ['hero', 'token'].includes(o.type);
  const layer = (o) => (o.type === 'zone' ? 2 : o.type === 'hero' ? 1 : 0);
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  function path(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  }
  function outline(o) {
    return o.points.map(([u, v]) => [o.x + u * o.w, o.y + v * o.h]);
  }
  function mask(ctx, scene) {
    ctx.save();
    ctx.fillStyle = '#17120f';
    if (scene.fog) {
      ctx.save();
      ctx.resetTransform();
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
    for (const z of scene.items.filter((o) => o.type === 'zone')) {
      ctx.globalCompositeOperation = z.reveal ? 'destination-out' : 'source-over';
      path(ctx, z.outline);
      ctx.closePath();
      ctx.fill('evenodd');
    }
    ctx.restore();
  }
  function paint(ctx, o, images) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(((o.angle || 0) * Math.PI) / 180);
    ctx.strokeStyle = ctx.fillStyle = o.color;
    ctx.lineWidth = o.weight || 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    const { w, h } = o,
      img = images.get(o.asset || o.portrait);
    if (token(o)) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#312419';
      ctx.fill();
      if (img) {
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, -w / 2, -w / 2, w, w);
      } else {
        ctx.fillStyle = o.color;
        ctx.font = w * 0.52 + 'px Georgia';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(o.symbol || '♟', 0, 0, w * 0.85);
      }
      ctx.restore();
      ctx.lineWidth = o.type==='hero'?Math.min(5,w/10):3;
      ctx.stroke();
      ctx.font = 'bold 14px Georgia';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#20160f';
      const width = Math.min(210, ctx.measureText(o.name).width + 14);
      ctx.fillRect(-width / 2, w / 2 + 3, width, 21);
      ctx.fillStyle = '#ffedcd';
      ctx.fillText(o.name, 0, w / 2 + 18, width - 8);
    } else if (o.type === 'image') {
      if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else if (o.type === 'text') {
      ctx.font = 'bold ' + h * 0.8 + 'px Georgia';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.name, 0, 0, w);
    } else if (o.type === 'rect') ctx.strokeRect(-w / 2, -h / 2, w, h);
    else if (o.type === 'circle') {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const pts = o.points.map(([x, y]) => [x * w, y * h]);
      path(ctx, pts);
      ctx.stroke();
      if (o.type === 'arrow') {
        const [[x, y], [a, b]] = pts;
        ctx.translate(a, b);
        ctx.rotate(Math.atan2(b - y, a - x));
        const r = Math.max(12, ctx.lineWidth * 3);
        path(ctx, [
          [-r, -r * 0.55],
          [0, 0],
          [-r, r * 0.55],
        ]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function extent(o) {
    const a = ((o.angle || 0) * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a));
    const pad = token(o) ? 116 : Math.max(o.weight || 0, 8);
    return [(o.w * c + o.h * s) / 2 + pad, (o.w * s + o.h * c) / 2 + pad];
  }
  // Ne visiter que les cellules occupées, quelle que soit la distance entre deux objets.
  function cells(scene) {
    const map = new Map();
    for (const o of scene.items.filter((o) => !o.hidden && layer(o) === 0)) {
      const [dx, dy] = extent(o);
      for (let x = Math.floor((o.x - dx) / size); x <= Math.floor((o.x + dx) / size); x++)
        for (let y = Math.floor((o.y - dy) / size); y <= Math.floor((o.y + dy) / size); y++) {
          const key = x + ',' + y;
          if (!map.has(key)) map.set(key, []);
          map.get(key).push(o);
          if (map.size > 160) throw Error('Trop de surface illustrée. Réduisez la taille des objets.');
        }
    }
    return map;
  }
  const fogKey = (s) => JSON.stringify([s.fog, s.items.filter((o) => o.type === 'zone')]);
  function tiles(before, after, images) {
    const old = cells(before),
      now = cells(after),
      patch = {};
    let bytes = 0;
    const redraw = fogKey(before) !== fogKey(after);
    const tile = canvas(size, size),
      veil = canvas(size, size);
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    const shadow = veil.getContext('2d', { willReadFrequently: true });
    for (const key of new Set([...old.keys(), ...now.keys()])) {
      if (!redraw && JSON.stringify(old.get(key)) === JSON.stringify(now.get(key))) continue;
      patch[key] = null;
      if (!now.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      for (const p of [ctx, shadow]) {
        p.resetTransform();
        p.clearRect(0, 0, size, size);
        p.translate(-x * size, -y * size);
      }
      for (const o of now.get(key)) paint(ctx, o, images);
      mask(shadow, after);
      const pixels = ctx.getImageData(0, 0, size, size);
      const rgba = new Uint32Array(pixels.data.buffer),
        alpha = shadow.getImageData(0, 0, size, size).data;
      let visible = false;
      // Effacer aussi les canaux RVB et les pixels de bord partiellement masqués.
      for (let i = 0; i < rgba.length; i++) {
        if (alpha[4 * i + 3]) rgba[i] = 0;
        else if (rgba[i]) visible = true;
      }
      if (visible) {
        ctx.putImageData(pixels, 0, 0);
        patch[key] = tile.toDataURL('image/webp', 0.94);
        bytes += patch[key].length;
        if (patch[key].length > 2000000 || bytes > 16000000)
          throw Error('Tuiles trop lourdes. Réduisez la taille de la carte.');
      }
    }
    return redraw || Object.keys(patch).length ? patch : undefined;
  }
  async function decode(src) {
    if (!/^data:image\/(png|webp);base64,/.test(src)) throw Error('Image non reconnue');
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }
  async function remote(value) {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes('.') ||
      /(^|\.)(local|localhost|internal|supabase\.co)$|^[\d.]+$/i.test(url.hostname)
    )
      throw Error('Utilisez une URL HTTPS publique directe.');
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error('Image distante indisponible');
    const reader = response.body.getReader(),
      chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 16000000) {
        await reader.cancel();
        throw Error('Image supérieure à 16 Mo');
      }
      chunks.push(value);
    }
    return new Blob(chunks, { type: response.headers.get('content-type')?.split(';')[0] });
  }
  async function compress(file, limit = 4096) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 16000000)
      throw Error('PNG, JPEG ou WebP · 16 Mo maximum');
    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width * bitmap.height > 50000000) throw Error('Image supérieure à 50 mégapixels');
      const ratio = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      const out = canvas(
        Math.max(1, Math.round(bitmap.width * ratio)),
        Math.max(1, Math.round(bitmap.height * ratio)),
      );
      const ctx = out.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, out.width, out.height);
      for (const quality of [0.94, 0.86, 0.75]) {
        const image = out.toDataURL('image/webp', quality);
        if (image.length <= 7000000) return image;
      }
      throw Error('Carte trop lourde après compression, réduisez sa résolution.');
    } finally {
      bitmap.close();
    }
  }
  return { pawnSizes, defaultDiameter, projectPawn, size, token, layer, canvas, path, outline, mask, paint, extent, tiles, decode, remote, compress };
})();
