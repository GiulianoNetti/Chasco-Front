export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const pad = (n) => String(n).padStart(2, '0');
export const formatMoney = (n) => `$${Math.max(0, Math.round(n))}`;

export function formatDate(day, year = 2031) {
  return `${pad(11 + day)}/03/${year}`;
}

export function formatDateLong(lang, day) {
  const months = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  return `${11 + day} ${months[lang][2]} 2031`;
}

export function timeForProgress(index, total) {
  const start = 6 * 60 + 40;
  const end = 12 * 60 + 20;
  const p = total <= 1 ? 0 : Math.min(1, index / (total - 1));
  const minutes = Math.round(start + (end - start) * p);
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch (err) {
    console.error(err);
    return fallback;
  }
};

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

export function htmlEscape(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export function seededRandom(seed = 1234567) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
