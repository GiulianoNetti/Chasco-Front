import { createLocalizer } from '../data/i18n.js';

export class Locale {
  constructor(lang = 'es') {
    this.lang = lang === 'en' ? 'en' : 'es';
    this.localizer = createLocalizer(this.lang);
    this.listeners = new Set();
  }

  setLanguage(lang) {
    const next = lang === 'en' ? 'en' : 'es';
    if (next === this.lang) return;
    this.lang = next;
    this.localizer = createLocalizer(next);
    this.listeners.forEach((fn) => fn(next));
  }

  toggle() {
    this.setLanguage(this.lang === 'es' ? 'en' : 'es');
    return this.lang;
  }

  t(key, vars) {
    return this.localizer.t(key, vars);
  }

  list(keys, vars) {
    return keys.map((k) => this.t(k, vars));
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
