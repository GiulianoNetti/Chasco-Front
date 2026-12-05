const SAVE_KEY = 'chascomusFrontera_v3';
const SETTINGS_KEY = 'chascomusFrontera_v3_settings';
const ENDINGS_KEY = 'chascomusFrontera_v3_endings';

export const DEFAULT_SETTINGS = {
  lang: 'es',
  master: 0.7,
  music: 0.45,
  sfx: 0.8,
  muted: false,
  sensitivity: 1,
  subtitles: true,
  grain: true,
  reducedMotion: false
};

export class SaveManager {
  constructor() {
    this.available = this._probe();
  }

  _probe() {
    try {
      const k = '__cf_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  loadSettings() {
    if (!this.available) return { ...DEFAULT_SETTINGS };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  saveSettings(settings) {
    if (!this.available) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      console.warn('Could not save settings', err);
    }
  }

  hasSave() {
    if (!this.available) return false;
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  load() {
    if (!this.available) return null;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 3 || !data.state) return null;
      return data.state;
    } catch {
      return null;
    }
  }

  save(state) {
    if (!this.available || !state) return false;
    try {
      state.updatedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 3, state }));
      return true;
    } catch (err) {
      console.warn('Could not save game', err);
      return false;
    }
  }

  clear() {
    if (!this.available) return;
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  // ── Ending journal ─────────────────────────────────────────────────────
  // Kept outside the campaign save so the gallery survives a new game.

  loadEndings() {
    if (!this.available) return {};
    try {
      const raw = localStorage.getItem(ENDINGS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  recordEnding(id, score = 0) {
    if (!this.available || !id) return this.loadEndings();
    const endings = this.loadEndings();
    const previous = endings[id];
    const best = Math.max(Number(previous?.score) || 0, Number(score) || 0);
    endings[id] = {
      score: best,
      firstSeen: previous?.firstSeen || Date.now(),
      lastSeen: Date.now()
    };
    try {
      localStorage.setItem(ENDINGS_KEY, JSON.stringify(endings));
    } catch (err) {
      console.warn('Could not save ending journal', err);
    }
    return endings;
  }

  clearEndings() {
    if (!this.available) return;
    try {
      localStorage.removeItem(ENDINGS_KEY);
    } catch {
      /* ignore */
    }
  }
}
