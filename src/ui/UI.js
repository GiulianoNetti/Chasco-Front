import { DocumentBoard } from './DocumentBoard.js';
import { SlotsTable, RouletteTable } from './Casino.js';
import { ENDINGS } from '../data/endings.js';
import { rulesForDay, targetAccuracy, travelersForDay } from '../game/RuleEngine.js';
import {
  clamp,
  formatDate,
  formatMoney,
  htmlEscape as esc,
  timeForProgress
} from '../core/utils.js';

const ALERT_KEYS = ['alert.1', 'alert.2', 'alert.3', 'alert.4'];
const LOADING_TIP_KEYS = ['loading.tip', 'loading.tip.2', 'loading.tip.3'];

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};

const alertLevelOf = (state) => {
  const infections = state?.indicators?.infections ?? 0;
  if (infections < 15) return 1;
  if (infections < 32) return 2;
  if (infections < 52) return 3;
  return 4;
};

const signed = (n) => `${n >= 0 ? '+' : ''}${Math.round(n)}`;

/**
 * DOM presentation layer. Every panel is a diegetic object: papers, stamps,
 * a booth console, a house ledger or a phone. The class deliberately knows
 * nothing about the campaign rules; it renders what Game hands it and routes
 * player intent back through callbacks.
 */
export class UI {
  constructor({ locale, audio, save, settings }) {
    this.locale = locale;
    this.audio = audio;
    this.save = save;
    this.settings = { ...settings };
    this.lang = locale.lang;

    this.overlay = document.getElementById('overlay');
    this.hud = document.getElementById('hud');
    this.prompt = document.getElementById('prompt');
    this.pointerHint = document.getElementById('pointer-hint');
    this.toasts = document.getElementById('toasts');
    this.loading = document.getElementById('loading');

    this.stack = [];
    this.mode = null;
    this.hudMode = null;
    this.lastState = null;
    this.lastTraveler = null;
    this.lastMeta = null;
    this.lastTarget = null;
    this.basePrompt = null;
    this.decisionEnabled = false;
    this.titleState = null;
    this.shiftOverNode = null;
    this.phoneCtx = null;
    this.timmyNode = null;

    // Wired by main.js once the Game exists.
    this.onDecision = null;
    this.onBribe = null;
    this.onOpenDocs = null;
    this.onOpenRules = null;
    this.onHomeAction = null;
    this.onResume = null;
    this.onPause = null;
    this.onTitle = null;
    this.onSettingsChange = null;
    this.onDeleteSave = null;
    this.onOverlayState = null;
    this.onCloseDocuments = null;

    this.docBoard = new DocumentBoard({
      locale,
      audio,
      onDecision: (action) => this.handleDecision(action),
      onBribe: () => this.onBribe?.(),
      onClose: () => this.closeTopOverlay()
    });

    this.slotsTable = new SlotsTable({ locale, audio });
    this.rouletteTable = new RouletteTable({ locale, audio });

    if (this.loading) {
      this.loading.classList.remove('hidden');
      this._loadingTipIndex = 0;
      this._loadingTipTimer = null;
      const text = this.loading.querySelector('.loading-text');
      if (text) text.textContent = this.locale.t('loading.model');
      this._applyLoadingTip();
    }
    document.body.classList.toggle('reduced-motion', Boolean(this.settings.reducedMotion));

    document.addEventListener('pointerdown', () => {
      this.audio?.init?.(this.audio.currentScene || 'menu');
    }, { once: true });

    // One delegated pair of listeners gives every button, menu entry and
    // segmented control a click and a quiet hover tick without touching each
    // overlay builder. Capture phase so re-rendered nodes still sound right.
    this._lastHoverSound = 0;
    document.addEventListener('pointerover', (event) => {
      const control = event.target?.closest?.('button, .menu-entry, .segment, [data-menu]');
      if (!control || control.disabled) return;
      if (event.relatedTarget && control.contains(event.relatedTarget)) return;
      const now = performance.now();
      if (now - this._lastHoverSound < 60) return;
      this._lastHoverSound = now;
      this.audio?.hover?.();
    }, true);
    document.addEventListener('click', (event) => {
      const control = event.target?.closest?.('button, .menu-entry, .segment, [data-menu]');
      if (!control || control.disabled) return;
      this.audio?.ui?.();
    }, true);
    // Sliders and toggles commit on change; that is the right moment for a
    // single tick instead of one per pixel of drag.
    document.addEventListener('change', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;
      if (input.type !== 'range' && input.type !== 'checkbox') return;
      this.audio?.ui?.();
    }, true);
    // Arrow keys walk the title and pause menus. Native Tab still works.
    document.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const menu = event.target?.closest?.('.title-menu, .pause-menu');
      if (!menu) return;
      const items = [...menu.querySelectorAll('button:not([disabled]):not([hidden])')]
        .filter((item) => item.offsetParent !== null);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement);
      let next = index;
      if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      else if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
      else if (event.key === 'ArrowUp') next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
      event.preventDefault();
      items[next]?.focus();
    });
  }

  _applyLoadingTip() {
    if (!this.loading) return;
    const tip = this.loading.querySelector('.loading-tip');
    if (!tip) return;
    const key = LOADING_TIP_KEYS[this._loadingTipIndex % LOADING_TIP_KEYS.length];
    tip.textContent = this.locale.t(key);
  }

  // ── Overlay plumbing ─────────────────────────────────────────────────────

  _notify() {
    this.onOverlayState?.(this.stack.length > 0);
  }

  _open(kind, node, { closable = true, onClose = null, autoFocus = null } = {}) {
    const previousFocus = document.activeElement;
    if (kind !== 'title') {
      node.setAttribute('role', 'dialog');
      node.setAttribute('aria-modal', 'true');
      const heading = node.querySelector('h1, h2, h3');
      if (heading) node.setAttribute('aria-label', heading.textContent.trim());
    }
    if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
    this.overlay.appendChild(node);
    this.overlay.classList.add('open');
    this.stack.push({ kind, node, closable, onClose, previousFocus });
    this._notify();
    // Settings and documents are explored with the mouse; everything else
    // starts on its first control so Escape/Tab/arrow keys work immediately.
    const containerFocus = kind === 'settings' || kind === 'documents';
    requestAnimationFrame(() => {
      if (!node.isConnected) return;
      const target = autoFocus || (containerFocus ? null : this._firstFocusable(node)) || node;
      target.focus?.({ preventScroll: true });
    });
    return node;
  }

  _firstFocusable(root) {
    if (!root) return null;
    return root.querySelector(
      'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
  }

  _restoreFocus(entry) {
    const previous = entry?.previousFocus;
    if (!previous || previous === document.body || !previous.isConnected) return;
    if (entry.node.contains(previous)) return;
    previous.focus?.({ preventScroll: true });
  }

  _removeTop(invoke = false) {
    const entry = this.stack.pop();
    if (!entry) return;
    entry.node.remove();
    if (!this.stack.length) this.overlay.classList.remove('open');
    if (invoke) entry.onClose?.();
    this._restoreFocus(entry);
    this._notify();
  }

  _removeKind(kind) {
    const idx = this.stack.map((entry) => entry.kind).lastIndexOf(kind);
    if (idx < 0) return false;
    const [entry] = this.stack.splice(idx, 1);
    entry.node.remove();
    if (!this.stack.length) this.overlay.classList.remove('open');
    this._restoreFocus(entry);
    this._notify();
    return true;
  }

  closeAllOverlays() {
    this.stack = [];
    this.overlay.replaceChildren();
    this.overlay.classList.remove('open');
    this.shiftOverNode = null;
    this.phoneCtx = null;
    this.timmyNode = null;
    this._notify();
  }

  isOverlayOpen() {
    return this.stack.length > 0;
  }

  isBlockingInput() {
    if (!this.stack.length) return false;
    // Documents must never swallow the stamp shortcuts. They are inspected
    // with the world paused, but 1/2/3 remain live and can close the overlay.
    return this.stack[this.stack.length - 1].kind !== 'documents';
  }

  closeTopOverlay() {
    const top = this.stack[this.stack.length - 1];
    if (!top || !top.closable) return;
    if (top.kind === 'documents') {
      this.closeDocuments();
      this.onCloseDocuments?.();
      return;
    }
    this._removeTop(true);
  }

  closeDocuments() {
    this._removeKind('documents');
    this.docBoard.hide();
  }

  // ── Loading ──────────────────────────────────────────────────────────────

  showLoading(text) {
    if (!this.loading) return;
    this.loading.classList.remove('hidden', 'done');
    const label = this.loading.querySelector('.loading-text');
    if (label && text) label.textContent = text;
    this.setLoadingProgress(0.04);
    this._applyLoadingTip();
    clearInterval(this._loadingTipTimer);
    this._loadingTipTimer = setInterval(() => {
      this._loadingTipIndex = (this._loadingTipIndex + 1) % LOADING_TIP_KEYS.length;
      this._applyLoadingTip();
    }, 2600);
  }

  setLoadingProgress(progress) {
    if (!this.loading) return;
    const p = clamp(Number(progress) || 0, 0, 1);
    const bar = this.loading.querySelector('.loading-bar i');
    if (bar) bar.style.width = `${Math.round(p * 100)}%`;
  }

  hideLoading() {
    if (!this.loading) return;
    this.setLoadingProgress(1);
    clearInterval(this._loadingTipTimer);
    this._loadingTipTimer = null;
    this.loading.classList.add('done');
    setTimeout(() => this.loading.classList.add('hidden'), 650);
  }

  // ── Title ────────────────────────────────────────────────────────────────

  showTitle({ hasSave = false, saveSummary = '' } = {}) {
    this.closeAllOverlays();
    this.lang = this.locale.lang;
    this.hideHud();
    this.setPrompt(null);
    const t = (key, vars) => this.locale.t(key, vars);
    // Recompute the continue line in the active language instead of reusing
    // whatever was passed when the title was first drawn.
    if (hasSave && this.save?.load) {
      const saved = this.save.load();
      if (saved) {
        saveSummary = t('menu.continueMeta', {
          day: saved.day ?? 1,
          money: formatMoney(saved.money ?? 0)
        });
      }
    }
    this.titleState = { hasSave, saveSummary };
    const discovered = Object.keys(this.save?.loadEndings?.() || {}).filter((id) =>
      ENDINGS.some((ending) => ending.id === id)
    );
    const endingCount = discovered.length;
    const base = hasSave ? 3 : 2;
    const num = (value) => String(value).padStart(2, '0');
    const node = make('div', 'title-screen');
    node.innerHTML = `
      <div class="title-grain" aria-hidden="true"></div>
      <div class="title-rail">
        <span>${esc(t('game.checkpoint'))}</span>
        <span class="title-rail-line"></span>
        <span>${esc(t('game.project'))}</span>
      </div>
      <div class="title-main">
        <p class="title-eyebrow">${esc(t('menu.autosave'))}</p>
        <h1 class="title-logo"><span>${esc(t('game.titleMain'))}</span><em>${esc(t('game.titleSub'))}</em></h1>
        <p class="title-tagline">${esc(t('game.tagline'))}</p>
        <p class="title-intro">${esc(t('game.intro'))}</p>
        <div class="title-menu">
          <button class="menu-entry" data-menu="new"><b>01</b><span>${esc(t('menu.new'))}</span></button>
          <button class="menu-entry" data-menu="continue" ${hasSave ? '' : 'hidden'}><b>02</b><span>${esc(t('menu.continue'))}${saveSummary ? `<small>${esc(saveSummary)}</small>` : ''}</span></button>
          <button class="menu-entry" data-menu="how"><b>${num(base)}</b><span>${esc(t('menu.how'))}</span></button>
          <button class="menu-entry" data-menu="settings"><b>${num(base + 1)}</b><span>${esc(t('menu.settings'))}</span></button>
          <button class="menu-entry" data-menu="credits"><b>${num(base + 2)}</b><span>${esc(t('menu.credits'))}</span></button>
          <button class="menu-entry menu-entry-journal" data-menu="endings"><b>${num(base + 3)}</b><span>${esc(t('menu.endings'))}<small>${esc(t('menu.endingsMeta', { found: endingCount, total: ENDINGS.length }))}</small></span></button>
        </div>
        <div class="title-footer">
          <button class="title-lang" data-menu="lang">${esc(t('menu.language'))}</button>
          <span>${esc(t('menu.version'))}</span>
          <span>${esc(t('menu.autosave'))}</span>
        </div>
      </div>
      <div class="title-side" aria-hidden="true">
        <span>2031</span><span>RUTA 2</span><span>ACCESO SUR</span>
      </div>
    `;
    node.querySelector('[data-menu="new"]').addEventListener('click', () => this._titleAction('new'));
    node.querySelector('[data-menu="continue"]').addEventListener('click', () => this._titleAction('continue'));
    node.querySelector('[data-menu="how"]').addEventListener('click', () => this.showHowTo());
    node.querySelector('[data-menu="settings"]').addEventListener('click', () => this.showSettings());
    node.querySelector('[data-menu="credits"]').addEventListener('click', () => this.showCredits());
    node.querySelector('[data-menu="endings"]').addEventListener('click', () => this.showEndings());
    node.querySelector('[data-menu="lang"]').addEventListener('click', () => {
      this._setSetting({ lang: this.lang === 'es' ? 'en' : 'es' });
    });
    this._open('title', node, { closable: false });
    this.audio?.ui?.();
  }

  _titleAction(action) {
    this.audio?.init?.(this.audio.currentScene || 'menu');
    this.audio?.ui?.();
    if (action === 'new') this.onNewGame?.();
    if (action === 'continue') this.onContinue?.();
  }

  hideTitle() {
    this._removeKind('title');
    this.titleState = null;
  }

  // ── Day intro ────────────────────────────────────────────────────────────

  showDayIntro({ day, story, rumor, alert, level = 2, rules = [], event = null, date, resumed = false, onStart }) {
    this.closeAllOverlays();
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'modal-backdrop day-intro-backdrop');
    node.innerHTML = `
      <article class="day-brief">
        <div class="day-brief-side">
          <span class="paper-eyebrow">${esc(t('game.checkpoint'))}</span>
          <b class="day-number">${String(day).padStart(2, '0')}</b>
          <span class="day-of">/ 07</span>
          <span class="day-date">${esc(date || '')}</span>
          <span class="day-alert" data-level="${level}">${esc(t('day.startAlert', { name: alert }))}</span>
          <div class="day-weather" aria-hidden="true">
            <i></i><i></i><i></i><i></i><i></i>
          </div>
          <span class="day-city">CHASCOMÚS · RUTA 2</span>
        </div>
        <div class="day-brief-main">
          <p class="day-kicker">${esc(t('day.start', { day }))}</p>
          <p class="day-story">${esc(story)}</p>
          <p class="day-rumor">${esc(rumor)}</p>
          ${event ? `
            <section class="day-event">
              <span class="paper-eyebrow">${esc(event.title)}</span>
              <p>${esc(event.text)}</p>
            </section>` : ''}
          <section class="day-rules">
            <h3>${esc(t('rules.current'))}</h3>
            <ol>${rules.map((rule) => `<li>${esc(rule)}</li>`).join('')}</ol>
          </section>
          <footer class="day-start">
            <span>${esc(t('hud.stampHint'))}</span>
            <button class="btn btn-primary" data-start>${esc(resumed ? t('common.continue') : t('day.begin'))}</button>
          </footer>
        </div>
      </article>
    `;
    node.querySelector('[data-start]').addEventListener('click', () => {
      this.audio?.door?.();
      onStart?.();
    });
    this._open('dayintro', node, { closable: false });
    this.audio?.paper?.();
  }

  // ── HUD ──────────────────────────────────────────────────────────────────

  showBoothHud() {
    this.mode = 'booth';
    this._buildHud();
    this.hud.classList.remove('hidden');
  }

  showHomeHud() {
    this.mode = 'home';
    this._buildHud();
    this.hud.classList.remove('hidden');
  }

  hideHud() {
    if (!this.hud) return;
    this.hud.classList.add('hidden');
    this.hud.replaceChildren();
    this.hudMode = null;
  }

  _buildHud() {
    if (!this.hud) return;
    const t = (key, vars) => this.locale.t(key, vars);
    if (!this.lastState) {
      this.hud.innerHTML = '';
      return;
    }
    this.hud.dataset.mode = this.mode;
    this.hudMode = this.mode;

    if (this.mode === 'booth') {
      this.hud.innerHTML = `
        <div class="hud-top">
          <div class="hud-loc">
            <span class="hud-kicker">${esc(t('game.checkpoint'))}</span>
            <div class="hud-dayline"><strong data-day></strong><span data-date></span></div>
          </div>
          <div class="hud-top-right">
            <div class="hud-alert" data-alert></div>
            <div class="hud-clock"><span data-clock>06:40</span><small>${esc(t('hud.time'))}</small></div>
          </div>
        </div>
        <div class="hud-indicators" data-indicators>
          ${this._indicatorMarkup(t)}
        </div>
        <aside class="hud-traveler" data-traveler-card>
          <span class="hud-kicker" data-person></span>
          <div class="traveler-portrait"><i data-face></i><b data-hair></b><span data-initials></span></div>
          <div class="traveler-data">
            <h2 data-name></h2>
            <p data-origin></p>
            <p data-motive></p>
            <dl>
              <div><dt>${esc(t('field.age'))}</dt><dd data-age></dd></div>
              <div><dt>${esc(t('field.temperature'))}</dt><dd data-temp></dd></div>
            </dl>
            <div class="traveler-health" data-health></div>
          </div>
          <button class="hud-docs" data-open-docs>${esc(t('hud.docs'))} <kbd>Q</kbd></button>
        </aside>
        <div class="hud-ledger hud-ledger-booth">
          <span>${esc(t('hud.money'))} <b data-money></b></span>
          <span>${esc(t('hud.debt'))} <b data-debt></b></span>
          <span>${esc(t('hud.quarantineSlots', { n: 0 })).replace('0', '')}<b data-quarantine></b></span>
        </div>
        <div class="hud-actions" data-actions>
          <button class="stamp stamp-allow" data-action="allow"><span>${esc(t('action.allowShort'))}</span><kbd>1</kbd></button>
          <button class="stamp stamp-quarantine" data-action="quarantine"><span>${esc(t('action.quarantineShort'))}</span><kbd>2</kbd></button>
          <button class="stamp stamp-deny" data-action="deny"><span>${esc(t('action.denyShort'))}</span><kbd>3</kbd></button>
          <div class="hud-action-hint" data-stamp-hint>${esc(t('hud.stampHint'))}</div>
        </div>
        <div class="hud-utility">
          <button data-open-docs>${esc(t('hud.docs'))} <kbd>Q</kbd></button>
          <button data-open-rules>${esc(t('hud.rules'))} <kbd>R</kbd></button>
          <button data-pause>${esc(t('hud.pause'))} <kbd>ESC</kbd></button>
        </div>
      `;
      this.hud.querySelectorAll('[data-open-docs]').forEach((b) => b.addEventListener('click', () => this.onOpenDocs?.()));
      this.hud.querySelector('[data-open-rules]').addEventListener('click', () => this.onOpenRules?.());
      this.hud.querySelector('[data-pause]').addEventListener('click', () => this.onPause?.());
      this.hud.querySelectorAll('[data-action]').forEach((button) => {
        button.addEventListener('click', () => this.handleDecision(button.dataset.action));
      });
    } else {
      this.hud.innerHTML = `
        <div class="hud-top">
          <div class="hud-loc">
            <span class="hud-kicker">${esc(t('home.ledger'))}</span>
            <div class="hud-dayline"><strong data-night></strong><span data-date></span></div>
          </div>
          <div class="hud-top-right">
            <div class="hud-clock"><span>${esc(t('home.time'))}</span><small>${esc(t('hud.time'))}</small></div>
            <button class="hud-icon-button" data-pause>${esc(t('hud.pause'))}</button>
          </div>
        </div>
        <div class="hud-timmy-card">
          <span class="hud-kicker">${esc(t('timmy.name'))}</span>
          <div class="hud-timmy-line" data-timmy-line></div>
          ${this._barMarkup('health', t('hud.timmyHealth'))}
          ${this._barMarkup('mood', t('hud.timmyMood'))}
          ${this._barMarkup('relation', t('hud.relation'))}
          <div class="hud-heat" data-heat></div>
        </div>
        <div class="hud-ledger hud-ledger-home">
          <span>${esc(t('hud.money'))} <b data-money></b></span>
          <span>${esc(t('hud.debt'))} <b data-debt></b></span>
          <span>${esc(t('hud.heat'))} <b data-heat-value></b></span>
        </div>
        <div class="hud-home-actions">
          <button data-home="timmy">${esc(t('timmy.talk'))}</button>
          <button data-home="fridge">${esc(t('timmy.feed'))}</button>
          <button data-home="medicine">${esc(t('timmy.medicine'))}</button>
          <button data-home="phone">${esc(t('home.phone.title'))}</button>
          <button data-home="bed">${esc(t('home.sleep.confirm'))}</button>
        </div>
        <div class="hud-utility">
          <button data-pause>${esc(t('hud.pause'))} <kbd>ESC</kbd></button>
        </div>
      `;
      this.hud.querySelector('[data-pause]').addEventListener('click', () => this.onPause?.());
      this.hud.querySelectorAll('[data-home]').forEach((button) => {
        button.addEventListener('click', () => this.onHomeAction?.(button.dataset.home));
      });
    }

    this._refreshHudValues();
  }

  _indicatorMarkup(t) {
    const keys = [
      ['infections', 'indicator.infections'],
      ['economy', 'indicator.economy'],
      ['trust', 'indicator.trust'],
      ['medical', 'indicator.medical'],
      ['quarantine', 'indicator.quarantine']
    ];
    return keys
      .map(
        ([key, label]) => `
        <div class="indicator" data-ind="${key}">
          <span class="indicator-label">${esc(t(label))}</span>
          <span class="indicator-track"><i></i></span>
          <span class="indicator-value">0</span>
        </div>`
      )
      .join('');
  }

  _barMarkup(key, label) {
    return `
      <div class="mini-bar" data-bar="${key}">
        <span>${esc(label)}</span>
        <span class="mini-bar-track"><i></i></span>
        <b>0</b>
      </div>`;
  }

  updateHud(state, traveler, meta = {}) {
    if (!state) return;
    this.lastState = state;
    this.lastTraveler = traveler;
    this.lastMeta = meta;
    if (!this.hud || this.hud.classList.contains('hidden')) return;
    if (this.hudMode !== this.mode) this._buildHud();
    this._refreshHudValues();
  }

  /** Called as soon as a traveller reaches the window, before the HUD tick. */
  setTraveler(traveler, docs = null) {
    this.lastTraveler = traveler || null;
    if (docs) this.lastDocs = docs;
    if (!this.hud || this.hud.classList.contains('hidden')) return;
    if (this.hudMode !== this.mode) this._buildHud();
    this._refreshHudValues();
  }

  clearTraveler() {
    this.lastTraveler = null;
    if (!this.hud || this.hud.classList.contains('hidden')) return;
    if (this.hudMode !== this.mode) this._buildHud();
    this._refreshHudValues();
  }

  _refreshHudValues() {
    if (!this.hud || !this.lastState) return;
    const state = this.lastState;
    const traveler = this.lastTraveler;
    const meta = this.lastMeta || {};
    const t = (key, vars) => this.locale.t(key, vars);
    const set = (sel, text) => {
      const node = this.hud.querySelector(sel);
      if (node && node.textContent !== String(text)) node.textContent = text;
    };

    if (this.mode === 'booth') {
      set('[data-day]', t('hud.day', { day: state.day, total: 7 }));
      set('[data-date]', formatDate(state.day));
      const total = meta.dayTotal || travelersForDay(state.day);
      const current = Math.min(state.travelerIndex + (traveler ? 1 : 0), total);
      set('[data-person]', t('hud.person', { current, total }));
      const level = meta.alert || alertLevelOf(state);
      set('[data-alert]', t('hud.alert', { name: meta.alertName || t(ALERT_KEYS[level - 1]) }));
      const alert = this.hud.querySelector('[data-alert]');
      if (alert) {
        alert.dataset.level = String(level);
      }
      const queue = Math.max(0, state.queue?.length - state.travelerIndex);
      const clock = timeForProgress(state.travelerIndex, total);
      set('[data-clock]', `${clock} · ${t('hud.remaining', { n: queue })}`);
      set('[data-money]', formatMoney(state.money));
      set('[data-debt]', formatMoney(state.debt));
      set('[data-quarantine]', `${Math.round(state.indicators.quarantine)}`);

      this.hud.querySelectorAll('[data-ind]').forEach((node) => {
        const key = node.dataset.ind;
        const value = clamp(state.indicators[key] ?? 0, 0, 100);
        const fill = node.querySelector('.indicator-track i');
        const text = node.querySelector('.indicator-value');
        if (fill) {
          fill.style.width = `${key === 'infections' ? value : value}%`;
          fill.dataset.danger = key === 'infections' ? (value > 55 ? 'red' : 'normal') : (value < 25 ? 'red' : 'normal');
        }
        if (text) text.textContent = Math.round(state.indicators[key] ?? 0);
      });

      const card = this.hud.querySelector('[data-traveler-card]');
      if (card) {
        card.classList.toggle('empty', !traveler);
        const portrait = card.querySelector('.traveler-portrait');
        if (traveler) {
          const appearance = traveler.appearance || {};
          card.style.setProperty('--face', appearance.face || '#b57a55');
          card.style.setProperty('--hair', appearance.hair || '#2a2018');
          if (portrait) portrait.dataset.mask = appearance.mask ? 'true' : 'false';
          set('[data-initials]', traveler.name.split(' ').map((p) => p[0]).slice(0, 2).join(''));
          set('[data-name]', traveler.name);
          set('[data-origin]', `${t('field.origin')}: ${t(`origin.${traveler.originId}`)}`);
          set('[data-motive]', `${t('field.motive')}: ${t(`motive.${traveler.motive}`)}`);
          set('[data-age]', `${traveler.age}`);
          set('[data-temp]', `${traveler.temp} °C`);
          const health = card.querySelector('[data-health]');
          if (health) {
            health.textContent = traveler.symptoms
              ? `${t('health.symptoms')} · ${t(`symptom.${traveler.symptomType || 'fever'}`)}`
              : t('health.noSymptoms');
            health.dataset.sick = traveler.symptoms ? 'true' : 'false';
          }
        } else {
          set('[data-initials]', '—');
          set('[data-name]', t('traveler.waiting'));
          set('[data-origin]', '');
          set('[data-motive]', '');
          set('[data-age]', '');
          set('[data-temp]', '');
          const health = card.querySelector('[data-health]');
          if (health) health.textContent = '';
        }
      }
    } else {
      set('[data-night]', t('home.title', { night: state.day }).replace(' · ', ' · '));
      set('[data-date]', formatDate(state.day));
      set('[data-money]', formatMoney(state.money));
      set('[data-debt]', formatMoney(state.debt));
      set('[data-heat-value]', state.gamblingHeat.toFixed(1));
      const line = this.hud.querySelector('[data-timmy-line]');
      if (line) {
        line.textContent = state.timmyOrganSold
          ? t('timmy.organ')
          : state.hunger
            ? t('timmy.status.hungry')
            : state.timmyHealth < 50
              ? t('timmy.status.sick')
              : state.timmyMood <= 35
                ? t('timmy.status.low')
                : t('timmy.status.ok');
      }
      const values = {
        health: state.timmyHealth,
        mood: state.timmyMood,
        relation: state.relation
      };
      this.hud.querySelectorAll('[data-bar]').forEach((node) => {
        const key = node.dataset.bar;
        const value = clamp(values[key] ?? 0, 0, 100);
        const fill = node.querySelector('i');
        const text = node.querySelector('b');
        if (fill) fill.style.width = `${value}%`;
        if (fill) fill.dataset.danger = value < 30 ? 'red' : value < 55 ? 'amber' : 'normal';
        if (text) text.textContent = Math.round(value);
      });
      const heat = this.hud.querySelector('[data-heat]');
      if (heat) {
        heat.textContent = state.gamblingHeat > 0
          ? t('gamble.heat', { n: state.gamblingHeat.toFixed(1) })
          : '';
        heat.hidden = state.gamblingHeat <= 0;
      }
    }
  }

  setDecisionEnabled(enabled) {
    this.decisionEnabled = Boolean(enabled);
    if (!this.hud) return;
    this.hud.querySelectorAll('[data-action]').forEach((button) => {
      button.classList.toggle('locked', !this.decisionEnabled);
      button.setAttribute('aria-disabled', String(!this.decisionEnabled));
    });
    const hint = this.hud.querySelector('[data-stamp-hint]');
    if (hint && this.mode === 'booth') {
      hint.textContent = this.decisionEnabled
        ? this.locale.t('hud.stampHint')
        : this.locale.t('action.locked');
    }
  }

  setPointerHint(visible) {
    if (!this.pointerHint) return;
    const show = Boolean(visible);
    this.pointerHint.classList.toggle('hidden', !show);
    if (show) {
      const text = this.locale.t('hud.pointerHint');
      if (this.pointerHint.textContent !== text) this.pointerHint.textContent = text;
    }
  }

  handleDecision(action) {
    const documentsOpen = this.stack.some((entry) => entry.kind === 'documents');
    if (!this.decisionEnabled && !documentsOpen) {
      this.toast(this.locale.t('action.locked'), 'amber');
      this.audio?.error?.();
      return;
    }
    this.audio?.ui?.();
    this.onDecision?.(action);
  }

  // ── Prompt ───────────────────────────────────────────────────────────────

  setPrompt(text) {
    this.basePrompt = text || null;
    this._renderPrompt();
  }

  setTarget(target) {
    this.lastTarget = target || null;
    this._renderPrompt();
  }

  _renderPrompt() {
    if (!this.prompt) return;
    let text = this.basePrompt;
    if (this.lastTarget?.labelKey) {
      text = this.locale.t('prompt.interact', {
        label: this.locale.t(this.lastTarget.labelKey)
      });
    }
    if (!text || this.isBlockingInput()) {
      this.prompt.classList.add('hidden');
      this.prompt.replaceChildren();
      return;
    }
    this.prompt.classList.remove('hidden');
    this.prompt.replaceChildren(make('span', 'prompt-text', text));
  }

  // ── Toasts ───────────────────────────────────────────────────────────────

  toast(text, tone = 'neutral') {
    if (!this.toasts || !text) return;
    while (this.toasts.children.length >= 5) this.toasts.firstElementChild?.remove();
    const node = make('div', `toast toast-${tone}`);
    node.innerHTML = `<i aria-hidden="true"></i><span>${esc(String(text))}</span>`;
    this.toasts.appendChild(node);
    requestAnimationFrame(() => node.classList.add('show'));
    setTimeout(() => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 450);
    }, 4600);
    this.audio?.notify?.(tone);
  }

  // ── Documents ────────────────────────────────────────────────────────────

  showDocuments(traveler, docs) {
    this._removeKind('documents');
    const node = make('div', 'doc-overlay');
    node.appendChild(make('div', 'doc-backdrop'));
    const shell = make('div', 'doc-shell');
    node.appendChild(shell);
    this._open('documents', node, { closable: true });
    this.docBoard.mount(shell, traveler, docs);
  }

  // ── Rules ────────────────────────────────────────────────────────────────

  showRules(day) {
    this._removeKind('rules');
    const t = (key, vars) => this.locale.t(key, vars);
    const rules = rulesForDay(day);
    const state = this.lastState;
    const level = alertLevelOf(state);
    const count = travelersForDay(day);
    const node = make('div', 'modal-backdrop');
    node.innerHTML = `
      <article class="paper-modal rules-paper">
        <header class="paper-head">
          <span class="paper-eyebrow">${esc(t('rules.official'))}</span>
          <h2>${esc(t('rules.title'))}</h2>
          <p>${esc(t('rules.day', { day, date: formatDate(day) }))} · ${esc(t('rules.alert', { name: t(ALERT_KEYS[level - 1]) }))}</p>
        </header>
        <div class="rules-body">
          <p class="rules-goal">${esc(t('rules.goal', { count, accuracy: targetAccuracy(day) }))}</p>
          <h3>${esc(t('rules.current'))}</h3>
          <ol class="rules-list">
            ${rules.map((rule) => `<li>${esc(t(rule.key, rule.vars))}</li>`).join('')}
          </ol>
          <p class="rules-note">${esc(t('rules.note'))}</p>
        </div>
        <footer class="paper-foot">
          <button class="btn btn-ghost" data-close>${esc(t('rules.close'))}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-close]').addEventListener('click', () => this.closeTopOverlay());
    this._open('rules', node, { closable: true });
  }

  // ── Decisions ────────────────────────────────────────────────────────────

  showDecisionResult({ correct, action, correctAction, reason, deltas, last, onNext }) {
    this._removeKind('result');
    const t = (key, vars) => this.locale.t(key, vars);
    const labels = {
      infections: t('indicator.infections'),
      economy: t('indicator.economy'),
      trust: t('indicator.trust'),
      medical: t('indicator.medical'),
      quarantine: t('indicator.quarantine')
    };
    const deltaChips = Object.entries(deltas || {})
      .filter(([, value]) => Math.abs(value) >= 0.01)
      .map(([key, value]) => {
        const bad = key === 'infections' ? value > 0 : value < 0;
        return `<span class="delta ${bad ? 'bad' : 'good'}">${esc(labels[key] || key)} <b>${signed(value)}</b></span>`;
      })
      .join('');
    const node = make('div', 'modal-backdrop decision-backdrop');
    node.innerHTML = `
      <article class="decision-card ${correct ? 'correct' : 'wrong'}">
        <span class="decision-stamp">${correct ? esc(t('decision.correct')) : esc(t('decision.wrong'))}</span>
        <p class="decision-action">${esc(t(`action.${action}`))}</p>
        ${correct ? '' : `<p class="decision-correct">${esc(t('decision.correctWas', { action: t(`action.${correctAction}`) }))}</p>`}
        <p class="decision-reason">${esc(t('decision.why', { reason }))}</p>
        <div class="decision-deltas">${deltaChips || `<span class="delta neutral">${esc(t('reason.allGood'))}</span>`}</div>
        <button class="btn btn-primary" data-next>${esc(last ? t('day.report.continue') : t('decision.next'))}</button>
      </article>
    `;
    const advance = () => {
      if (this._advancing) return;
      this._advancing = true;
      this._removeKind('result');
      this._advancing = false;
      onNext?.();
    };
    node.querySelector('[data-next]').addEventListener('click', advance);
    node.addEventListener('keydown', (event) => {
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        advance();
      }
    });
    this._open('result', node, { closable: false });
    setTimeout(() => node.querySelector('[data-next]')?.focus(), 30);
  }

  // ── Shift completion ─────────────────────────────────────────────────────
  showShiftOverButton(onCloseBooth) {
    if (this.shiftOverNode) this.shiftOverNode.remove();
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'shift-over-card');
    node.innerHTML = `
      <span>${esc(t('hud.shiftOver'))}</span>
      <p>${esc(t('hud.goDoor'))}</p>
      <button class="btn btn-primary" data-finish>${esc(t('day.report.continue'))}</button>
    `;
    node.querySelector('[data-finish]').addEventListener('click', () => {
      this.audio?.door?.();
      onCloseBooth?.();
    });
    this.overlay.appendChild(node);
    this.shiftOverNode = node;
  }

  // ── Day / night reports ──────────────────────────────────────────────────

  showDayReport(report, onContinue) {
    this.closeAllOverlays();
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'modal-backdrop report-backdrop');
    const row = (label, value, cls = '') => `<div class="report-row ${cls}"><span>${esc(label)}</span><b>${value}</b></div>`;
    const change = (label, before, after, invert = false) => {
      const delta = after - before;
      const good = invert ? delta < 0 : delta > 0;
      return `<div class="report-change ${Math.abs(delta) < 0.5 ? 'flat' : good ? 'good' : 'bad'}">
        <span>${esc(label)}</span><b>${Math.round(before)} → ${Math.round(after)}</b><i>${signed(delta)}</i>
      </div>`;
    };
    node.innerHTML = `
      <article class="report-sheet">
        <header class="report-head">
          <div>
            <span class="paper-eyebrow">${esc(t('day.report.title', { day: report.day }))}</span>
            <h2>${esc(report.date)}</h2>
          </div>
          <span class="report-goal-stamp ${report.goalMet ? 'met' : 'missed'}">${esc(report.goalMet ? t('day.report.met') : t('day.report.notMet'))}</span>
        </header>
        <div class="report-body">
          <section class="report-stats">
            ${row(t('day.report.processed'), report.processed)}
            ${row(t('day.report.allowed'), report.allowed)}
            ${row(t('day.report.denied'), report.denied)}
            ${row(t('day.report.quarantined'), report.quarantined)}
            ${row(t('day.report.accuracy'), `${report.accuracy}% / ${report.target}%`, report.goalMet ? 'good' : 'bad')}
          </section>
          <section class="report-indicators">
            ${change(t('indicator.infections'), report.before.c, report.after.c, true)}
            ${change(t('indicator.economy'), report.before.e, report.after.e)}
            ${change(t('indicator.trust'), report.before.t, report.after.t)}
            ${change(t('indicator.medical'), report.before.m, report.after.m)}
          </section>
          <section class="report-pay">
            <span class="paper-eyebrow">${esc(t('day.report.salary'))}</span>
            <div class="pay-line"><span>${esc(t('day.report.result'))}</span><b>${formatMoney(report.salaryBase)}</b></div>
            <div class="pay-line"><span>${esc(t('day.report.bonus'))}</span><b>+${formatMoney(report.bonus)}</b></div>
            <div class="pay-line"><span>${esc(t('day.report.fine'))}</span><b>-${formatMoney(report.fine)}</b></div>
            <div class="pay-total"><span>${esc(t('hud.money'))}</span><b>${formatMoney(report.net)}</b></div>
          </section>
        </div>
        <p class="report-hint">${esc(t('day.report.nightHint'))}</p>
        <footer class="paper-foot">
          <button class="btn btn-primary" data-continue>${esc(report.day >= 7 ? t('day.report.final') : t('day.report.continue'))}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-continue]').addEventListener('click', () => {
      this._removeKind('report');
      onContinue?.();
    });
    this._open('report', node, { closable: false });
    this.audio?.paper?.();
  }

  showNightReport(report, onContinue) {
    this.closeAllOverlays();
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'modal-backdrop report-backdrop');
    const bar = (label, before, after) => `
      <div class="night-bar">
        <span>${esc(label)}</span>
        <div class="night-bar-track"><i style="width:${clamp(before, 0, 100)}%"></i><b style="width:${clamp(after, 0, 100)}%"></b></div>
        <em>${Math.round(before)} → ${Math.round(after)}</em>
      </div>`;
    const days = report.day >= 7 ? t('ending.finalNight') : t('home.sleep.next', { day: report.day + 1 });
    node.innerHTML = `
      <article class="report-sheet night-sheet">
        <header class="report-head">
          <div>
            <span class="paper-eyebrow">${esc(t('home.sleep.report'))}</span>
            <h2>${esc(t('hud.night', { night: report.day }))}</h2>
          </div>
          <span class="report-goal-stamp ${report.starved || report.sick ? 'missed' : 'met'}">${esc(report.starved ? t('home.sleep.starve') : report.sick ? t('home.sleep.sick') : t('timmy.status.ok'))}</span>
        </header>
        <div class="report-body night-body">
          <section class="report-stats">
            <div class="report-row"><span>${esc(t('home.sleep.interest'))}</span><b class="bad">-${formatMoney(report.interest)}</b></div>
            <div class="report-row"><span>${esc(t('hud.money'))}</span><b>${formatMoney(report.after.money)}</b></div>
            <div class="report-row"><span>${esc(t('hud.debt'))}</span><b>${formatMoney(report.after.debt)}</b></div>
            <div class="report-row"><span>${esc(t('hud.heat'))}</span><b>${report.heat?.toFixed?.(1) ?? '0.0'}</b></div>
          </section>
          <section class="night-bars">
            ${bar(t('home.sleep.health'), report.before.health, report.after.health)}
            ${bar(t('home.sleep.mood'), report.before.mood, report.after.mood)}
            ${bar(t('home.sleep.relation'), report.before.relation, report.after.relation)}
          </section>
        </div>
        ${report.organ ? `<p class="report-hint danger">${esc(t('home.blackMarket.after'))}</p>` : ''}
        ${report.fired ? `<p class="report-hint danger">${esc(t('gamble.firedWarning'))}</p>` : ''}
        <footer class="paper-foot">
          <button class="btn btn-primary" data-continue>${esc(days)}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-continue]').addEventListener('click', () => {
      this._removeKind('report');
      onContinue?.();
    });
    this._open('report', node, { closable: false });
    this.audio?.setScene?.('house');
  }

  showSleepConfirm({ state, onConfirm, onCancel }) {
    this.showConfirm({
      title: this.locale.t('home.sleep.title'),
      text: this.locale.t('home.sleep.text'),
      acceptLabel: this.locale.t('home.sleep.confirm'),
      declineLabel: this.locale.t('home.sleep.cancel'),
      tone: 'red',
      onAccept: onConfirm,
      onDecline: onCancel
    });
  }

  // ── Generic dialogs ──────────────────────────────────────────────────────

  showConfirm({ title, text, acceptLabel, declineLabel, tone = 'amber', danger = false, onAccept, onDecline }) {
    const node = make('div', `modal-backdrop confirm-backdrop ${danger ? 'danger' : ''}`);
    node.innerHTML = `
      <article class="confirm-card tone-${esc(tone)}">
        <span class="paper-eyebrow">${esc(title)}</span>
        <h2>${esc(title)}</h2>
        <p>${esc(text).replace(/\n/g, '<br>')}</p>
        <div class="confirm-actions">
          <button class="btn btn-ghost" data-decline>${esc(declineLabel || this.locale.t('common.decline'))}</button>
          <button class="btn ${danger ? 'btn-danger' : tone === 'red' ? 'btn-danger' : 'btn-primary'}" data-accept>${esc(acceptLabel || this.locale.t('common.accept'))}</button>
        </div>
      </article>
    `;
    node.querySelector('[data-decline]').addEventListener('click', () => {
      this._removeTop(false);
      onDecline?.();
    });
    node.querySelector('[data-accept]').addEventListener('click', () => {
      this._removeTop(false);
      onAccept?.();
    });
    this._open('confirm', node, { closable: true, onClose: onDecline });
    setTimeout(() => node.querySelector('[data-decline]')?.focus(), 30);
  }

  showDialogue({ title, text, speaker, onClose }) {
    const node = make('div', 'modal-backdrop dialogue-backdrop');
    node.innerHTML = `
      <article class="dialogue-card">
        <span class="paper-eyebrow">${esc(speaker || title)}</span>
        <h2>${esc(title)}</h2>
        <p>${esc(text).replace(/\n/g, '<br>')}</p>
        <div class="confirm-actions">
          <button class="btn btn-primary" data-close>${esc(this.locale.t('common.close'))}</button>
        </div>
      </article>
    `;
    node.querySelector('[data-close]').addEventListener('click', () => {
      this._removeTop(false);
      onClose?.();
    });
    this._open('dialogue', node, { closable: true, onClose });
  }

  // ── Timmy ────────────────────────────────────────────────────────────────

  showTimmy(ctx) {
    this._removeKind('timmy');
    const t = (key, vars) => this.locale.t(key, vars);
    const state = ctx.state;
    const node = make('div', 'modal-backdrop timmy-backdrop');
    const status = state.timmyOrganSold
      ? t('timmy.organ')
      : state.hunger
        ? t('timmy.status.hungry')
        : state.timmyHealth < 50
          ? t('timmy.status.sick')
          : state.timmyMood <= 35
            ? t('timmy.status.low')
            : t('timmy.status.ok');
    const bar = (key, label, value, max = 100) => `
      <div class="timmy-bar ${key}">
        <span>${esc(label)}</span>
        <div class="timmy-bar-track"><i style="width:${clamp((value / max) * 100, 0, 100)}%"></i></div>
        <b>${Math.round(value)}</b>
      </div>`;
    node.innerHTML = `
      <article class="timmy-card">
        <div class="timmy-portrait" aria-hidden="true">
          <div class="timmy-hair"></div>
          <div class="timmy-face"></div>
          <div class="timmy-body"></div>
          <span>${esc(t('timmy.name'))}</span>
        </div>
        <div class="timmy-copy">
          <span class="paper-eyebrow">${esc(t('home.title', { night: state.day }))}</span>
          <h2>${esc(t('timmy.name'))}</h2>
          <p class="timmy-status">${esc(status)}</p>
          <blockquote>${esc(ctx.line)}</blockquote>
          ${ctx.flash ? `<p class="timmy-flash">${esc(t(ctx.flash))}</p>` : ''}
          <div class="timmy-bars">
            ${bar('health', t('hud.timmyHealth'), state.timmyHealth, state.timmyHealthMax || 100)}
            ${bar('mood', t('hud.timmyMood'), state.timmyMood)}
            ${bar('relation', t('hud.relation'), state.relation)}
          </div>
          <div class="timmy-actions">
            <button class="btn btn-ghost" data-timmy="comfort">${esc(t('timmy.comfort'))}</button>
            <button class="btn btn-ghost" data-timmy="play">${esc(t('timmy.play'))}</button>
            <button class="btn btn-ghost" data-timmy="feed">${esc(t('timmy.feed'))}</button>
            <button class="btn btn-ghost" data-timmy="medicine">${esc(t('timmy.medicine'))}</button>
          </div>
          <button class="btn btn-primary timmy-leave" data-timmy="close">${esc(t('timmy.leave'))}</button>
        </div>
      </article>
    `;
    node.querySelectorAll('[data-timmy]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.timmy;
        if (action === 'comfort') ctx.onComfort?.();
        if (action === 'play') ctx.onPlay?.();
        if (action === 'feed') ctx.onFeed?.();
        if (action === 'medicine') ctx.onMedicine?.();
        if (action === 'close') {
          this._removeTop(false);
          ctx.onClose?.();
        }
      });
    });
    this._open('timmy', node, { closable: true, onClose: ctx.onClose });
    this.audio?.ui?.();
  }

  // ── Phone / gambling ─────────────────────────────────────────────────────

  showPhone(ctx) {
    this._removeKind('phone');
    this.phoneCtx = { ...ctx, state: ctx.state };
    const node = make('div', 'modal-backdrop phone-backdrop');
    node.innerHTML = `<div class="phone-shell" data-phone-shell></div>`;
    this._open('phone', node, { closable: true, onClose: ctx.onClose });
    this._renderPhone();
    this.audio?.phone?.();
  }

  _renderPhone() {
    const shell = this.overlay.querySelector('[data-phone-shell]');
    if (!shell || !this.phoneCtx) return;
    const t = (key, vars) => this.locale.t(key, vars);
    const ctx = this.phoneCtx;
    const state = ctx.state;
    const sold = state.timmyOrganSold;
    shell.innerHTML = `
      <header class="phone-head">
        <span>EL TUERTO · 03:12</span>
        <b>${esc(t('home.phone.title'))}</b>
        <i class="phone-signal">▮▮▮</i>
      </header>
      <div class="phone-money">${esc(t('home.moneyLine', { money: formatMoney(state.money), debt: formatMoney(state.debt) }))}</div>
      <div class="phone-list">
        <button class="phone-contact" data-phone="loan">
          <span>${esc(t('home.phone.loan'))}</span>
          <small>${esc(t('home.loan.text'))}</small>
        </button>
        <div class="phone-contact casino-contact">
          <span>${esc(t('home.phone.casino'))}</span>
          <small>${esc(t('home.phone.casinoSub'))}</small>
          <div class="phone-casino-buttons">
            <button class="btn btn-ghost" data-phone="slots">${esc(t('gamble.slots.title'))}</button>
            <button class="btn btn-ghost" data-phone="roulette">${esc(t('gamble.roulette.title'))}</button>
          </div>
        </div>
        <button class="phone-contact danger" data-phone="blackMarket" ${sold ? 'aria-disabled="true"' : ''}>
          <span>${esc(t('home.phone.blackMarket'))}</span>
          <small>${esc(sold ? t('home.blackMarket.after') : t('home.blackMarket.warning'))}</small>
        </button>
        <button class="phone-contact" data-phone="creditors">
          <span>${esc(t('home.phone.creditors'))}</span>
          <small>${esc(t('home.phone.creditors.text', { debt: formatMoney(state.debt) }))}</small>
        </button>
      </div>
      <footer class="phone-foot">
        <button class="btn btn-ghost" data-phone="payDebt">${esc(t('home.phone.creditors.pay'))}</button>
        <button class="btn btn-primary" data-phone="close">${esc(t('home.phone.close'))}</button>
      </footer>
    `;
    shell.querySelectorAll('[data-phone]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.phone;
        if (action === 'loan') ctx.onLoan?.();
        if (action === 'slots') ctx.onSlots?.();
        if (action === 'roulette') ctx.onRoulette?.();
        if (action === 'blackMarket') ctx.onBlackMarket?.();
        if (action === 'creditors') ctx.onPayDebt?.();
        if (action === 'payDebt') ctx.onPayDebt?.();
        if (action === 'close') {
          this._removeTop(false);
          ctx.onClose?.();
        }
      });
    });
  }

  refreshPhone(state) {
    if (this.phoneCtx) {
      this.phoneCtx.state = state;
      this._renderPhone();
    }
  }

  showSlots({ state, onSpin, onClose }) {
    this._removeKind('slots');
    const node = make('div', 'modal-backdrop casino-backdrop');
    const shell = make('div', 'casino-shell slots-shell');
    node.appendChild(shell);
    this._open('slots', node, { closable: true, onClose });
    this.slotsTable.mount(shell, {
      state,
      onSpin,
      onClose: () => {
        this._removeTop(false);
        onClose?.();
      }
    });
  }

  showRoulette({ state, onStart, onPull, onCashout, onClose }) {
    this._removeKind('roulette');
    const node = make('div', 'modal-backdrop casino-backdrop');
    const shell = make('div', 'casino-shell roulette-shell');
    node.appendChild(shell);
    this._open('roulette', node, { closable: true, onClose });
    this.rouletteTable.mount(shell, {
      state,
      onStart,
      onPull,
      onCashout,
      onClose: () => {
        this._removeTop(false);
        onClose?.();
      }
    });
  }

  // ── Settings / pause ─────────────────────────────────────────────────────

  showSettings() {
    this._removeKind('settings');
    const t = (key, vars) => this.locale.t(key, vars);
    const s = this.settings;
    const node = make('div', 'modal-backdrop settings-backdrop');
    node.innerHTML = `
      <article class="settings-card">
        <span class="paper-eyebrow">${esc(t('settings.title'))}</span>
        <h2>${esc(t('settings.title'))}</h2>
        <section class="settings-section">
          <h3>${esc(t('settings.audio'))}</h3>
          ${this._rangeRow('master', t('settings.master'), s.master)}
          ${this._rangeRow('music', t('settings.music'), s.music)}
          ${this._rangeRow('ambience', t('settings.ambience'), s.ambience)}
          ${this._rangeRow('sfx', t('settings.sfx'), s.sfx)}
          ${this._rangeRow('ui', t('settings.uiVolume'), s.ui)}
          <label class="toggle-row">
            <span>${esc(t('settings.mute'))}</span>
            <input type="checkbox" data-toggle="muted" ${s.muted ? 'checked' : ''}>
            <i></i>
          </label>
          <button class="btn btn-ghost sound-test" data-test-sound>${esc(t('settings.test'))}</button>
        </section>
        <section class="settings-section">
          <h3>${esc(t('settings.look'))}</h3>
          ${this._rangeRow('sensitivityX', t('settings.sensitivityX'), s.sensitivityX, 0.2, 2.2, 0.05)}
          ${this._rangeRow('sensitivityY', t('settings.sensitivityY'), s.sensitivityY, 0.2, 2.2, 0.05)}
          ${this._rangeRow('fov', t('settings.fov'), s.fov, 55, 85, 1)}
          <label class="toggle-row">
            <span>${esc(t('settings.invertY'))}</span>
            <input type="checkbox" data-toggle="invertY" ${s.invertY ? 'checked' : ''}>
            <i></i>
          </label>
          <p class="settings-hint">${esc(t('settings.lookModeHint'))}</p>
          <div class="segment-row" role="group" aria-label="${esc(t('settings.lookMode'))}">
            <button class="segment ${s.lookMode !== 'drag' ? 'active' : ''}" data-look-mode="lock">${esc(t('settings.lookModeLock'))}</button>
            <button class="segment ${s.lookMode === 'drag' ? 'active' : ''}" data-look-mode="drag">${esc(t('settings.lookModeDrag'))}</button>
          </div>
        </section>
        <section class="settings-section">
          <h3>${esc(t('settings.video'))}</h3>
          <div class="segment-row" role="group" aria-label="${esc(t('settings.quality'))}">
            <button class="segment ${s.quality === 'low' ? 'active' : ''}" data-quality="low">${esc(t('settings.qualityLow'))}</button>
            <button class="segment ${s.quality === 'medium' ? 'active' : ''}" data-quality="medium">${esc(t('settings.qualityMedium'))}</button>
            <button class="segment ${s.quality === 'high' ? 'active' : ''}" data-quality="high">${esc(t('settings.qualityHigh'))}</button>
          </div>
          <p class="settings-hint">${esc(t('settings.qualityHint'))}</p>
        </section>
        <section class="settings-section">
          <h3>${esc(t('settings.accessibility'))}</h3>
          <label class="toggle-row">
            <span>${esc(t('settings.grain'))}</span>
            <input type="checkbox" data-toggle="grain" ${s.grain !== false ? 'checked' : ''}>
            <i></i>
          </label>
          <label class="toggle-row">
            <span>${esc(t('settings.reducedMotion'))}</span>
            <input type="checkbox" data-toggle="reducedMotion" ${s.reducedMotion ? 'checked' : ''}>
            <i></i>
          </label>
          <p class="settings-hint">${esc(t('settings.reducedMotionHint'))}</p>
        </section>
        <section class="settings-section">
          <h3>${esc(t('settings.language'))}</h3>
          <div class="lang-switch">
            <button class="${this.lang === 'es' ? 'active' : ''}" data-lang="es">ESPAÑOL</button>
            <button class="${this.lang === 'en' ? 'active' : ''}" data-lang="en">ENGLISH</button>
          </div>
        </section>
        <section class="settings-section controls-note">
          <h3>${esc(t('settings.controls'))}</h3>
          <p>${esc(t('settings.controlsText'))}</p>
        </section>
        <footer class="settings-actions">
          <button class="btn btn-ghost" data-delete>${esc(t('settings.reset'))}</button>
          <button class="btn btn-primary" data-close>${esc(t('settings.close'))}</button>
        </footer>
      </article>
    `;
    node.querySelectorAll('input[type="range"]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.range;
        const value = Number(input.value);
        const output = node.querySelector(`[data-output="${key}"]`);
        if (output) output.textContent = this._formatSetting(key, value);
        this._setSetting({ [key]: value });
      });
    });
    node.querySelector('[data-toggle="muted"]').addEventListener('change', (event) => {
      this._setSetting({ muted: event.target.checked });
    });
    node.querySelectorAll('[data-toggle]').forEach((input) => {
      if (input.dataset.toggle === 'muted') return;
      input.addEventListener('change', () => {
        if (input.dataset.toggle === 'reducedMotion') {
          document.body.classList.toggle('reduced-motion', input.checked);
        }
        this._setSetting({ [input.dataset.toggle]: input.checked });
      });
    });
    node.querySelectorAll('[data-lang]').forEach((button) => {
      button.addEventListener('click', () => {
        this._setSetting({ lang: button.dataset.lang });
      });
    });
    node.querySelectorAll('[data-quality]').forEach((button) => {
      button.addEventListener('click', () => {
        node.querySelectorAll('[data-quality]').forEach((other) => {
          other.classList.toggle('active', other === button);
        });
        this._setSetting({ quality: button.dataset.quality });
      });
    });
    node.querySelectorAll('[data-look-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        node.querySelectorAll('[data-look-mode]').forEach((other) => {
          other.classList.toggle('active', other === button);
        });
        this._setSetting({ lookMode: button.dataset.lookMode });
      });
    });
    node.querySelector('[data-test-sound]').addEventListener('click', () => {
      this.audio?.init?.(this.audio.currentScene || 'menu');
      this.audio?.stamp?.();
    });
    node.querySelector('[data-delete]').addEventListener('click', () => {
      this.showConfirm({
        title: this.locale.t('menu.deleteSave'),
        text: this.locale.t('menu.deleteConfirm'),
        acceptLabel: this.locale.t('common.confirm'),
        declineLabel: this.locale.t('menu.cancel'),
        danger: true,
        tone: 'red',
        onAccept: () => this.onDeleteSave?.()
      });
    });
    node.querySelector('[data-close]').addEventListener('click', () => this.closeTopOverlay());
    this._open('settings', node, { closable: true });
  }

  _formatSetting(key, value) {
    if (key.startsWith('sensitivity')) return Number(value).toFixed(2);
    if (key === 'fov') return `${Math.round(Number(value))}°`;
    return `${Math.round(Number(value) * 100)}%`;
  }

  _rangeRow(key, label, value, min = 0, max = 1, step = 0.01) {
    return `
      <label class="range-row">
        <span>${esc(label)}</span>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-range="${key}">
        <b data-output="${key}">${this._formatSetting(key, value)}</b>
      </label>`;
  }

  _setSetting(partial) {
    this.settings = { ...this.settings, ...partial };
    this.onSettingsChange?.(partial);
  }

  showPause() {
    this._removeKind('pause');
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'modal-backdrop pause-backdrop');
    node.innerHTML = `
      <article class="pause-card">
        <span class="paper-eyebrow">${esc(t('game.checkpoint'))}</span>
        <h2>${esc(t('pause.title'))}</h2>
        <p class="pause-saved">${esc(t('pause.saved'))}</p>
        <div class="pause-menu">
          <button class="menu-entry" data-pause-action="resume"><b>01</b><span>${esc(t('pause.resume'))}</span></button>
          <button class="menu-entry" data-pause-action="settings"><b>02</b><span>${esc(t('pause.settings'))}</span></button>
          <button class="menu-entry" data-pause-action="title"><b>03</b><span>${esc(t('pause.titleScreen'))}</span></button>
        </div>
        <p class="settings-controls">${esc(t('settings.controlsText'))}</p>
      </article>
    `;
    node.querySelectorAll('[data-pause-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.pauseAction;
        if (action === 'resume') this.onResume?.();
        if (action === 'settings') this.showSettings();
        if (action === 'title') this.onTitle?.();
      });
    });
    this._open('pause', node, { closable: true, onClose: () => this.onResume?.() });
  }

  showHowTo() {
    this._removeKind('howto');
    const t = (key, vars) => this.locale.t(key, vars);
    const steps = [1, 2, 3, 4, 5, 6, 7];
    const node = make('div', 'modal-backdrop howto-backdrop');
    node.innerHTML = `
      <article class="paper-modal howto-paper">
        <header class="paper-head">
          <span class="paper-eyebrow">${esc(t('game.checkpoint'))}</span>
          <h2>${esc(t('howto.title'))}</h2>
        </header>
        <ol class="howto-list">
          ${steps.map((n) => `<li><b>${String(n).padStart(2, '0')}</b><p>${esc(t(`howto.${n}`))}</p></li>`).join('')}
        </ol>
        <footer class="paper-foot">
          <button class="btn btn-primary" data-close>${esc(t('howto.close'))}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-close]').addEventListener('click', () => this.closeTopOverlay());
    this._open('howto', node, { closable: true });
  }

  showCredits() {
    this._removeKind('credits');
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', 'modal-backdrop credits-backdrop');
    node.innerHTML = `
      <article class="paper-modal credits-paper">
        <header class="paper-head">
          <span class="paper-eyebrow">${esc(t('game.project'))}</span>
          <h2>${esc(t('credits.title'))}</h2>
        </header>
        <div class="credits-body">
          <p class="credits-studio">${esc(t('credits.studio'))}</p>
          <p>${esc(t('credits.engine'))}</p>
          <p>${esc(t('credits.model'))}</p>
          <p>${esc(t('credits.fonts'))}</p>
          <p>${esc(t('credits.art'))}</p>
          <p class="credits-note">${esc(t('credits.note'))}</p>
        </div>
        <footer class="paper-foot">
          <button class="btn btn-ghost" data-close>${esc(t('credits.close'))}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-close]').addEventListener('click', () => this.closeTopOverlay());
    this._open('credits', node, { closable: true });
  }

  showEndings() {
    this._removeKind('endings');
    const t = (key, vars) => this.locale.t(key, vars);
    const journal = this.save?.loadEndings?.() || {};
    const found = ENDINGS.filter((ending) => journal[ending.id]).length;
    const node = make('div', 'modal-backdrop endings-backdrop');
    node.innerHTML = `
      <article class="paper-modal endings-paper">
        <header class="paper-head">
          <span class="paper-eyebrow">${esc(t('game.project'))}</span>
          <h2>${esc(t('endings.title'))}</h2>
          <p class="endings-subtitle">${esc(t('endings.subtitle'))}</p>
        </header>
        <div class="endings-progress">
          <b>${found}</b><span>/ ${ENDINGS.length}</span>
          <p>${esc(t('endings.progress', { found, total: ENDINGS.length }))}</p>
        </div>
        <ol class="endings-list">
          ${ENDINGS.map((ending, index) => {
            const record = journal[ending.id];
            return `
              <li class="ending-entry ${record ? 'found' : 'locked'}" data-tone="${ending.tone}">
                <span class="ending-index">${String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h3>${esc(record ? t(ending.title) : t('endings.locked'))}</h3>
                  <p>${esc(record ? t(ending.text) : t(`ending.${ending.id}.hint`))}</p>
                  ${record ? `<small>${esc(t('endings.best', { score: record.score || 0 }))}</small>` : ''}
                </div>
              </li>`;
          }).join('')}
        </ol>
        <footer class="paper-foot">
          <button class="btn btn-primary" data-close>${esc(t('endings.close'))}</button>
        </footer>
      </article>
    `;
    node.querySelector('[data-close]').addEventListener('click', () => this.closeTopOverlay());
    this._open('endings', node, { closable: true });
  }

  // ── Ending ───────────────────────────────────────────────────────────────

  showEnding({ state, endingId, accuracy, score, isNewEnding = false, isBest = false, onRestart, onTitle }) {
    this.closeAllOverlays();
    this.hideHud();
    const t = (key, vars) => this.locale.t(key, vars);
    const node = make('div', `ending-screen ending-${esc(endingId)}`);
    const bar = (label, value, invert = false) => `
      <div class="ending-bar ${invert && value > 55 ? 'bad' : value < 30 ? 'bad' : ''}">
        <span>${esc(label)}</span>
        <div><i style="width:${clamp(value, 0, 100)}%"></i></div>
        <b>${Math.round(value)}</b>
      </div>`;
    node.innerHTML = `
      <div class="ending-grain" aria-hidden="true"></div>
      <div class="ending-frame">
        <header class="ending-head">
          <span class="paper-eyebrow">${esc(t('ending.title'))}</span>
          ${isNewEnding ? `<span class="ending-badge new">${esc(t('ending.newDiscovery'))}</span>` : isBest ? `<span class="ending-badge">${esc(t('ending.newRecord'))}</span>` : ''}
          <h1>${esc(t(`ending.${endingId}.title`))}</h1>
          <p class="ending-no-happy">${esc(t('ending.noHappy'))}</p>
        </header>
        <div class="ending-body">
          <div class="ending-copy">
            <p>${esc(t(`ending.${endingId}.text`))}</p>
            <h3>${esc(t('ending.epilogue'))}</h3>
            <p>${esc(t(`ending.${endingId}.epilogue`))}</p>
          </div>
          <aside class="ending-stats">
            <div class="ending-score"><span>${esc(t('ending.score'))}</span><b>${score}</b></div>
            <div class="ending-score small"><span>${esc(t('ending.accuracy'))}</span><b>${accuracy}%</b></div>
            <h4>${esc(t('ending.stats'))}</h4>
            ${bar(t('indicator.infections'), state.indicators.infections, true)}
            ${bar(t('indicator.economy'), state.indicators.economy)}
            ${bar(t('indicator.trust'), state.indicators.trust)}
            ${bar(t('indicator.medical'), state.indicators.medical)}
            ${bar(t('hud.timmyHealth'), state.timmyHealth, false)}
            ${bar(t('hud.relation'), state.relation, false)}
          </aside>
        </div>
        <footer class="ending-foot">
          <button class="btn btn-primary" data-restart>${esc(t('ending.restart'))}</button>
          <button class="btn btn-ghost" data-title>${esc(t('ending.toTitle'))}</button>
        </footer>
      </div>
    `;
    node.querySelector('[data-restart]').addEventListener('click', () => onRestart?.());
    node.querySelector('[data-title]').addEventListener('click', () => onTitle?.());
    this._open('ending', node, { closable: false });
    this.audio?.heartbeat?.();
  }

  // ── Language ─────────────────────────────────────────────────────────────

  setLanguage(lang) {
    this.lang = lang === 'en' ? 'en' : 'es';
    document.documentElement.lang = this.lang;
    if (this.hudMode) this._buildHud();
    this._renderPrompt();
    this._applyLoadingTip();
  }

  onLanguageChanged() {
    this.lang = this.locale.lang;
    this._applyLoadingTip();
    const hasSettings = this.stack.some((entry) => entry.kind === 'settings');
    if (this.titleState) {
      this.showTitle(this.titleState);
      // Changing the language happens inside Settings. Keep it open instead
      // of dropping the player back on the title with no explanation.
      if (hasSettings) this.showSettings();
      return;
    }
    const hasPause = this.stack.some((entry) => entry.kind === 'pause');
    if (hasSettings) this._removeKind('settings');
    if (hasPause) this._removeKind('pause');
    if (this.mode) this._buildHud();
    this._renderPrompt();
    if (hasPause) this.showPause();
    if (hasSettings) this.showSettings();
    this.toast(this.locale.t('settings.saved'), 'neutral');
  }
}
