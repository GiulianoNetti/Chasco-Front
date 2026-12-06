import * as THREE from 'three';

export function rnd(n) {
  return Math.floor(Math.random() * n);
}

export function grain(g, w, h, base, count = 4000, alpha = 0.22) {
  if (base) {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < count; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    g.fillRect(rnd(w), rnd(h), 1 + rnd(3), 1 + rnd(3));
  }
}

export function scratches(g, w, h, count = 80, alpha = 0.12) {
  g.save();
  for (let i = 0; i < count; i++) {
    g.strokeStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() * alpha})`;
    g.lineWidth = Math.random() * 1.4;
    g.beginPath();
    const x = rnd(w);
    const y = rnd(h);
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 20);
    g.stroke();
  }
  g.restore();
}

export class MaterialLibrary {
  constructor(renderer) {
    this.renderer = renderer;
    this.cache = new Map();
    this.maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
  }

  canvas(key, w, h, draw, { repeat = null, srgb = true } = {}) {
    const cacheKey = `canvas:${key}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    draw(g, w, h);
    const texture = new THREE.CanvasTexture(canvas);
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = this.maxAniso;
    if (repeat) texture.repeat.set(repeat[0], repeat[1]);
    this.cache.set(cacheKey, texture);
    return texture;
  }

  material(key, opts = {}) {
    const cacheKey = `mat:${key}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);
    const mat = new THREE.MeshStandardMaterial(opts);
    this.cache.set(cacheKey, mat);
    return mat;
  }

  plaster(tint = '#8d927e') {
    const map = this.canvas('plaster' + tint, 512, 512, (g, w, h) => {
      grain(g, w, h, tint, 7000, 0.28);
      for (let i = 0; i < 34; i++) {
        g.fillStyle = `rgba(38,32,20,${0.02 + Math.random() * 0.05})`;
        g.beginPath();
        g.arc(rnd(w), rnd(h), 25 + rnd(80), 0, 7);
        g.fill();
      }
      g.fillStyle = 'rgba(35,40,28,.22)';
      g.fillRect(0, h * 0.74, w, h * 0.26);
      scratches(g, w, h, 60, 0.06);
    }, { repeat: [2, 1] });
    return this.material('plaster' + tint, { map, roughness: 0.96, metalness: 0 });
  }

  paneling() {
    const map = this.canvas('paneling', 512, 512, (g, w, h) => {
      grain(g, w, h, '#5e4a32', 5000, 0.18);
      for (let y = 0; y < h; y += 64) {
        g.fillStyle = 'rgba(20,12,6,.4)';
        g.fillRect(0, y, w, 3);
        g.fillStyle = 'rgba(255,230,190,.04)';
        g.fillRect(0, y + 4, w, 2);
      }
      for (let i = 0; i < 80; i++) {
        g.strokeStyle = `rgba(25,14,6,${Math.random() * 0.12})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, rnd(h));
        g.bezierCurveTo(w * 0.3, rnd(h), w * 0.7, rnd(h), w, rnd(h));
        g.stroke();
      }
      scratches(g, w, h, 40, 0.06);
    }, { repeat: [2, 1] });
    return this.material('paneling', { map, roughness: 0.86, metalness: 0.02 });
  }

  wood(dark = false) {
    const base = dark ? '#4a2e17' : '#74512e';
    const key = dark ? 'woodDark' : 'wood';
    const map = this.canvas(key, 512, 256, (g, w, h) => {
      grain(g, w, h, base, 2600, 0.16);
      for (let i = 0; i < 90; i++) {
        g.strokeStyle = `rgba(28,14,4,${Math.random() * 0.34})`;
        g.lineWidth = 0.5 + rnd(2);
        g.beginPath();
        const y = rnd(h);
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 18, w * 0.7, y + (Math.random() - 0.5) * 18, w, y + (Math.random() - 0.5) * 8);
        g.stroke();
      }
      scratches(g, w, h, 35, 0.08);
    });
    return this.material(key, { map, roughness: 0.72, metalness: 0.01 });
  }

  floorTile() {
    const map = this.canvas('floorTile', 512, 512, (g, w, h) => {
      g.fillStyle = '#3b3c33';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          g.fillStyle = (x + y) % 2 ? '#5a5c4f' : '#43453b';
          g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
          for (let i = 0; i < 180; i++) {
            g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
            g.fillRect(x * 128 + rnd(122), y * 128 + rnd(122), 2, 2);
          }
        }
      }
      g.strokeStyle = '#23241d';
      g.lineWidth = 5;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(i * 128, 0);
        g.lineTo(i * 128, h);
        g.stroke();
        g.beginPath();
        g.moveTo(0, i * 128);
        g.lineTo(w, i * 128);
        g.stroke();
      }
      scratches(g, w, h, 100, 0.1);
    }, { repeat: [2, 2] });
    return this.material('floorTile', { map, roughness: 0.62, metalness: 0.03 });
  }

  lino() {
    const map = this.canvas('lino', 512, 512, (g, w, h) => {
      grain(g, w, h, '#7a6d58', 9000, 0.16);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(30,25,18,${0.05 + Math.random() * 0.05})`;
        g.beginPath();
        g.arc(rnd(w), rnd(h), 20 + rnd(90), 0, 7);
        g.fill();
      }
      scratches(g, w, h, 70, 0.1);
    }, { repeat: [3, 3] });
    return this.material('lino', { map, roughness: 0.7, metalness: 0 });
  }

  carpet() {
    const map = this.canvas('carpet', 512, 512, (g, w, h) => {
      grain(g, w, h, '#55352d', 12000, 0.2);
      for (let i = 0; i < 500; i++) {
        g.strokeStyle = `rgba(20,8,5,${Math.random() * 0.22})`;
        g.beginPath();
        g.moveTo(rnd(w), rnd(h));
        g.lineTo(rnd(w), rnd(h));
        g.stroke();
      }
    }, { repeat: [3, 3] });
    return this.material('carpet', { map, roughness: 1, metalness: 0 });
  }

  metal(dark = false) {
    const key = dark ? 'metalDark' : 'metal';
    const map = this.canvas(key, 256, 256, (g, w, h) => {
      grain(g, w, h, dark ? '#3a3f3c' : '#6a716a', 4500, 0.25);
      scratches(g, w, h, 110, 0.18);
      for (let i = 0; i < 12; i++) {
        g.fillStyle = 'rgba(20,20,20,.12)';
        g.beginPath();
        g.arc(rnd(w), rnd(h), 3 + rnd(16), 0, 7);
        g.fill();
      }
    }, { repeat: [2, 2] });
    return this.material(key, { map, roughness: 0.44, metalness: 0.55 });
  }

  asphalt() {
    const map = this.canvas('asphalt', 512, 512, (g, w, h) => {
      grain(g, w, h, '#25262a', 14000, 0.32);
      for (let i = 0; i < 200; i++) {
        g.fillStyle = `rgba(120,120,120,${Math.random() * 0.15})`;
        g.fillRect(rnd(w), rnd(h), 1 + rnd(2), 1 + rnd(2));
      }
      g.fillStyle = 'rgba(210,190,90,.9)';
      for (let y = 0; y < h; y += 128) {
        g.fillRect(w / 2 - 7, y, 14, 70);
      }
    }, { repeat: [1, 6] });
    return this.material('asphalt', { map, roughness: 0.96, metalness: 0 });
  }

  concrete() {
    const map = this.canvas('concrete', 512, 512, (g, w, h) => {
      grain(g, w, h, '#5d5d55', 9000, 0.25);
      for (let i = 0; i < 30; i++) {
        g.strokeStyle = `rgba(20,20,16,${Math.random() * 0.25})`;
        g.beginPath();
        g.moveTo(rnd(w), rnd(h));
        g.lineTo(rnd(w), rnd(h));
        g.stroke();
      }
      scratches(g, w, h, 70, 0.08);
    }, { repeat: [2, 2] });
    return this.material('concrete', { map, roughness: 0.95, metalness: 0 });
  }

  wallpaper() {
    const map = this.canvas('wallpaper', 512, 512, (g, w, h) => {
      grain(g, w, h, '#6d6450', 5000, 0.16);
      g.strokeStyle = 'rgba(50,44,32,.22)';
      g.lineWidth = 2;
      for (let x = 0; x < w; x += 64) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        for (let x = 32; x < w; x += 64) {
          g.fillStyle = 'rgba(55,48,35,.16)';
          g.beginPath();
          g.arc(x, y + 32, 12, 0, 7);
          g.fill();
        }
      }
      for (let i = 0; i < 18; i++) {
        g.fillStyle = `rgba(40,30,18,${0.02 + Math.random() * 0.05})`;
        g.beginPath();
        g.arc(rnd(w), rnd(h), 20 + rnd(70), 0, 7);
        g.fill();
      }
    }, { repeat: [2, 1] });
    return this.material('wallpaper', { map, roughness: 0.94, metalness: 0 });
  }

  /**
   * Rain running down a window: sparse beads, vertical trails and a faint
   * condensation veil. Returned as { map, material } so a scene can scroll
   * map.offset.y each frame and keep the glass alive.
   */
  rainGlass(opacity = 0.5) {
    const map = this.canvas('rainGlass', 512, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) {
        const x = rnd(w);
        const y = rnd(h);
        const r = 8 + rnd(30);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(198,216,230,0.055)');
        grad.addColorStop(1, 'rgba(198,216,230,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 220; i++) {
        const x = rnd(w);
        const y = rnd(h);
        const r = 0.8 + Math.random() * 2.6;
        g.fillStyle = `rgba(214,230,242,${0.1 + Math.random() * 0.32})`;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 90; i++) {
        const x = rnd(w);
        const y0 = rnd(h);
        const len = 18 + rnd(120);
        const grad = g.createLinearGradient(0, y0, 0, y0 + len);
        grad.addColorStop(0, 'rgba(210,228,240,0)');
        grad.addColorStop(0.25, `rgba(210,228,240,${0.07 + Math.random() * 0.16})`);
        grad.addColorStop(1, 'rgba(210,228,240,0)');
        g.strokeStyle = grad;
        g.lineWidth = 0.8 + Math.random() * 1.8;
        g.beginPath();
        g.moveTo(x, y0);
        g.lineTo(x + (Math.random() - 0.5) * 5, y0 + len);
        g.stroke();
      }
      const bottom = g.createLinearGradient(0, h * 0.62, 0, h);
      bottom.addColorStop(0, 'rgba(190,210,225,0)');
      bottom.addColorStop(1, 'rgba(190,210,225,0.16)');
      g.fillStyle = bottom;
      g.fillRect(0, h * 0.62, w, h * 0.38);
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const material = this.material('rainGlass:' + opacity, {
      map,
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 0.24,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    return { map, material };
  }

  paper(base = '#ded7b8') {
    const key = 'paper' + base;
    const map = this.canvas(key, 512, 512, (g, w, h) => {
      grain(g, w, h, base, 3000, 0.1);
      for (let i = 0; i < 24; i++) {
        g.fillStyle = `rgba(120,90,40,${Math.random() * 0.05})`;
        g.beginPath();
        g.arc(rnd(w), rnd(h), 10 + rnd(40), 0, 7);
        g.fill();
      }
    });
    return this.material(key, { map, roughness: 0.9, metalness: 0 });
  }

  fabric(base = '#4b3d32') {
    const key = 'fabric' + base;
    const map = this.canvas(key, 256, 256, (g, w, h) => {
      grain(g, w, h, base, 7000, 0.18);
      for (let x = 0; x < w; x += 3) {
        g.strokeStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let y = 0; y < h; y += 3) {
        g.strokeStyle = `rgba(0,0,0,${Math.random() * 0.04})`;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
    }, { repeat: [2, 2] });
    return this.material(key, { map, roughness: 1, metalness: 0 });
  }

  label(text, { w = 512, h = 160, bg = '#14160f', fg = '#e6b94a', font = 'bold 44px "IBM Plex Mono", monospace', border = true, sub = '' } = {}) {
    return this.canvas(`label:${text}:${sub}:${w}:${h}:${bg}:${fg}`, w, h, (g, W, H) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      grain(g, W, H, null, 600, 0.1);
      g.fillStyle = fg;
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const lines = String(text).split('\n');
      if (sub) {
        g.fillText(lines[0], W / 2, H / 2 - 18);
        g.font = '22px "IBM Plex Mono", monospace';
        g.fillStyle = fg;
        g.globalAlpha = 0.75;
        g.fillText(sub, W / 2, H / 2 + 25);
        g.globalAlpha = 1;
      } else {
        lines.forEach((line, i) => {
          g.fillText(line, W / 2, H / 2 + (i - (lines.length - 1) / 2) * 52);
        });
      }
      if (border) {
        g.strokeStyle = fg;
        g.globalAlpha = 0.7;
        g.lineWidth = 5;
        g.strokeRect(5, 5, W - 10, H - 10);
        g.globalAlpha = 1;
      }
    });
  }

  poster(kind = 'health') {
    return this.canvas('poster:' + kind, 384, 512, (g, w, h) => {
      grain(g, w, h, '#d5ceac', 2200, 0.12);
      g.fillStyle = kind === 'health' ? '#7d1b1b' : '#1b3550';
      g.fillRect(0, 0, w, 90);
      g.fillStyle = '#efe8ca';
      g.font = 'bold 34px "IBM Plex Mono", monospace';
      g.textAlign = 'center';
      g.fillText(kind === 'health' ? 'ALERTA SANITARIA' : 'REGLAS DEL PUESTO', w / 2, 58);
      g.fillStyle = '#222';
      g.font = 'bold 24px "IBM Plex Mono", monospace';
      g.textAlign = 'left';
      const lines = kind === 'health'
        ? ['1. Usá barbijo', '2. Lavate las manos', '3. No compartas', '   el mate', '4. Si tenés fiebre,', '   llamá al 107']
        : ['1. Saludá al viajero', '2. Revisá los cuatro', '   documentos', '3. Sellá sin apuro', '4. Anotá toda', '   anomalía'];
      lines.forEach((l, i) => g.fillText(l, 34, 160 + i * 42));
      g.strokeStyle = '#7d1b1b';
      g.lineWidth = 8;
      g.beginPath();
      g.arc(w / 2, 400, 52, 0, 7);
      g.stroke();
      g.fillStyle = '#7d1b1b';
      g.font = 'bold 20px "IBM Plex Mono", monospace';
      g.textAlign = 'center';
      g.fillText('PROHIBIDO', w / 2, 396);
      g.fillText('INGRESAR', w / 2, 420);
      g.strokeStyle = '#5a5030';
      g.lineWidth = 3;
      g.strokeRect(2, 2, w - 4, h - 4);
    });
  }

  photo() {
    return this.canvas('familyPhoto', 384, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#99a7a1');
      grad.addColorStop(1, '#6e7f75');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d3b16a';
      g.beginPath();
      g.arc(w * 0.72, h * 0.24, 38, 0, 7);
      g.fill();
      g.fillStyle = '#3f5d43';
      g.fillRect(0, h * 0.62, w, h * 0.38);
      g.fillStyle = '#5b7a96';
      g.fillRect(0, h * 0.55, w, h * 0.1);
      // two simple silhouettes, the photo is deliberately faded
      g.fillStyle = 'rgba(30,38,32,.75)';
      g.beginPath();
      g.arc(w * 0.38, h * 0.44, 24, 0, 7);
      g.fill();
      g.fillRect(w * 0.32, h * 0.48, w * 0.12, h * 0.18);
      g.beginPath();
      g.arc(w * 0.55, h * 0.5, 17, 0, 7);
      g.fill();
      g.fillRect(w * 0.51, h * 0.53, w * 0.09, h * 0.12);
      grain(g, w, h, null, 1800, 0.12);
      g.fillStyle = 'rgba(230,220,190,.65)';
      g.font = '18px "Special Elite", monospace';
      g.fillText('Laguna · 2029', 22, h - 20);
    });
  }

  childDrawing() {
    return this.canvas('childDrawing', 384, 300, (g, w, h) => {
      g.fillStyle = '#e8e0c4';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#4a7fbf';
      g.lineWidth = 5;
      g.strokeRect(0, 0, w, h);
      g.fillStyle = '#f2c94c';
      g.beginPath();
      g.arc(w * 0.82, h * 0.2, 30, 0, 7);
      g.fill();
      g.strokeStyle = '#2f6b3a';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, h * 0.75);
      g.lineTo(w, h * 0.75);
      g.stroke();
      g.fillStyle = '#7a6a52';
      g.fillRect(w * 0.38, h * 0.36, w * 0.24, h * 0.39);
      g.fillStyle = '#2c4a6b';
      g.fillRect(w * 0.36, h * 0.33, w * 0.28, h * 0.08);
      g.fillStyle = '#1f1f1f';
      g.font = 'bold 24px "Special Elite", monospace';
      g.fillText('PAPÁ', w * 0.1, h * 0.55);
      g.fillText('TIMMY', w * 0.7, h * 0.55);
      g.fillStyle = '#c0392b';
      g.beginPath();
      g.arc(w * 0.5, h * 0.3, 10, 0, 7);
      g.fill();
      g.font = '20px "Special Elite", monospace';
      g.fillStyle = '#555';
      g.fillText('la garita con sol', w * 0.25, h * 0.94);
    });
  }

  clockTexture(hour = 1, minute = 12, size = 512) {
    return this.canvas(`clock:${hour}:${minute}`, size, size, (g, w, h) => {
      g.fillStyle = '#d8d2b4';
      g.beginPath();
      g.arc(w / 2, h / 2, w * 0.47, 0, 7);
      g.fill();
      g.strokeStyle = '#20201c';
      g.lineWidth = 14;
      g.stroke();
      g.strokeStyle = '#333';
      g.lineWidth = 4;
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30;
        const r1 = i % 5 === 0 ? w * 0.38 : w * 0.42;
        g.beginPath();
        g.moveTo(w / 2 + Math.sin(a) * r1, h / 2 - Math.cos(a) * r1);
        g.lineTo(w / 2 + Math.sin(a) * w * 0.45, h / 2 - Math.cos(a) * w * 0.45);
        g.stroke();
      }
      const hourAngle = ((hour % 12) + minute / 60) * (Math.PI / 6);
      const minAngle = minute * (Math.PI / 30);
      g.strokeStyle = '#111';
      g.lineWidth = 15;
      g.beginPath();
      g.moveTo(w / 2, h / 2);
      g.lineTo(w / 2 + Math.sin(hourAngle) * w * 0.24, h / 2 - Math.cos(hourAngle) * w * 0.24);
      g.stroke();
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(w / 2, h / 2);
      g.lineTo(w / 2 + Math.sin(minAngle) * w * 0.36, h / 2 - Math.cos(minAngle) * w * 0.36);
      g.stroke();
      g.fillStyle = '#7d1b1b';
      g.beginPath();
      g.arc(w / 2, h / 2, 10, 0, 7);
      g.fill();
      g.fillStyle = '#333';
      g.font = 'bold 28px "IBM Plex Mono", monospace';
      g.textAlign = 'center';
      g.fillText('CHASCOMÚS', w / 2, h * 0.7);
    });
  }

  barcode(seed = 12) {
    return this.canvas('barcode' + seed, 256, 90, (g, w, h) => {
      g.fillStyle = '#f3eed8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#111';
      let x = 8;
      for (let i = 0; i < 48; i++) {
        const bw = 1 + Math.floor(Math.random() * 4);
        if (Math.random() > 0.35) g.fillRect(x, 8, bw, h - 24);
        x += bw + 1 + Math.floor(Math.random() * 3);
        if (x > w - 10) break;
      }
      g.font = '16px "IBM Plex Mono", monospace';
      g.fillText('CF-' + String(seed).padStart(6, '0'), 8, h - 4);
    });
  }
}
