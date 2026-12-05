const escape = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);

const SYMBOLS = {
  cherry: { glyph: '✦', className: 'cherry' },
  bell: { glyph: '◉', className: 'bell' },
  star: { glyph: '★', className: 'star' },
  seven: { glyph: '7', className: 'seven' },
  skull: { glyph: '☠', className: 'skull' }
};

const REEL_KEYS = Object.keys(SYMBOLS);
const randomSymbol = () => REEL_KEYS[Math.floor(Math.random() * REEL_KEYS.length)];

const symbolMarkup = (key) => {
  const symbol = SYMBOLS[key] || SYMBOLS.cherry;
  return `<span class="reel-symbol ${symbol.className}">${symbol.glyph}</span>`;
};

const money = (value) => `$${Math.max(0, Math.round(value))}`;

/** Slot machine at El Tuerto's. The house always wins; the player can still pull. */
export class SlotsTable {
  constructor({ locale, audio }) {
    this.locale = locale;
    this.audio = audio;
    this.root = null;
    this.state = null;
    this.onSpin = null;
    this.onClose = null;
    this.bet = 10;
    this.spinning = false;
    this.timer = null;
    this.tick = null;
  }

  t(key, vars) {
    return this.locale.t(key, vars);
  }

  mount(root, { state, onSpin, onClose }) {
    this.root = root;
    this.state = state;
    this.onSpin = onSpin;
    this.onClose = onClose;
    this.bet = 10;
    this.spinning = false;
    this.render();
    this.root.addEventListener('click', (event) => this._onClick(event));
  }

  _onClick(event) {
    const betButton = event.target.closest('[data-bet]');
    if (betButton) {
      this.bet = Number(betButton.dataset.bet) || 10;
      this.audio?.ui?.();
      this.render();
      return;
    }
    if (event.target.closest('[data-spin]')) {
      this.spin();
      return;
    }
    if (event.target.closest('[data-close]')) {
      this.destroy();
      this.onClose?.();
    }
  }

  spin() {
    if (this.spinning) return;
    const result = this.onSpin?.(this.bet);
    if (!result) {
      this.render();
      return;
    }
    this.spinning = true;
    const btn = this.root.querySelector('[data-spin]');
    if (btn) btn.disabled = true;
    this.root.querySelectorAll('.reel').forEach((reel) => reel.classList.add('spinning'));
    this.audio?.slot?.();
    let tick = 0;
    this.tick = setInterval(() => {
      tick += 1;
      const reels = this.root?.querySelectorAll('.reel');
      if (!reels) return;
      reels.forEach((reel) => {
        const key = randomSymbol();
        reel.innerHTML = symbolMarkup(key);
      });
      if (tick % 3 === 0) this.audio?.ui?.();
    }, 105);
    this.timer = setTimeout(() => {
      clearInterval(this.tick);
      this.tick = null;
      this.spinning = false;
      this._reveal(result);
    }, 980);
  }

  _reveal(result) {
    if (!this.root) return;
    const reels = this.root.querySelectorAll('.reel');
    reels.forEach((reel, index) => {
      reel.classList.remove('spinning');
      reel.classList.add('landed');
      reel.style.animationDelay = `${index * 70}ms`;
      reel.innerHTML = symbolMarkup(result.reels[index]);
    });
    const message = this.root.querySelector('[data-result]');
    if (message) {
      const win = result.payout > 0;
      message.className = `slot-result ${win ? 'win' : 'lose'}`;
      message.textContent = win
        ? this.t('gamble.slots.win', { amount: money(result.payout) })
        : this.t('gamble.slots.lose', { amount: money(this.bet) });
    }
    if (result.payout > 0) this.audio?.coin?.();
    this._updateLedger();
  }

  _updateLedger() {
    const moneyNode = this.root?.querySelector('[data-money]');
    if (moneyNode) moneyNode.textContent = money(this.state.money);
    const heatNode = this.root?.querySelector('[data-heat]');
    if (heatNode) heatNode.textContent = this.t('gamble.heat', { n: Number(this.state.gamblingHeat || 0).toFixed(1) });
    const lossNode = this.root?.querySelector('[data-loss]');
    if (lossNode) lossNode.textContent = this.t('gamble.lossTotal', { amount: money(this.state.totalGamblingLoss || 0) });
  }

  render() {
    if (!this.root) return;
    const moneyValue = money(this.state.money);
    const bets = [5, 10, 25, 50];
    this.root.innerHTML = `
      <header class="casino-head">
        <span class="casino-sign">EL TUERTO</span>
        <div>
          <h2>${escape(this.t('gamble.slots.title'))}</h2>
          <p>${escape(this.t('gamble.slots.intro'))}</p>
        </div>
        <button class="casino-close" data-close aria-label="${escape(this.t('common.close'))}">×</button>
      </header>
      <div class="slot-body">
        <section class="slot-machine">
          <div class="slot-top">
            <span>CHASCOMÚS</span><b>03:12</b>
          </div>
          <div class="slot-reels">
            <div class="reel">${symbolMarkup('seven')}</div>
            <div class="reel">${symbolMarkup('bell')}</div>
            <div class="reel">${symbolMarkup('cherry')}</div>
          </div>
          <div class="slot-result" data-result>${escape(this.t('gamble.slots.result'))}</div>
          <div class="slot-lever"><i></i><button class="btn btn-primary" data-spin>${escape(this.t('gamble.slots.spin'))}</button></div>
          <div class="slot-foot">
            <span>${escape(this.t('gamble.slots.money', { money: moneyValue }))}</span>
            <span data-loss>${escape(this.t('gamble.lossTotal', { amount: money(this.state.totalGamblingLoss || 0) }))}</span>
          </div>
        </section>
        <aside class="casino-console">
          <div class="casino-ledger">
            <span>${escape(this.t('hud.money'))}</span>
            <b data-money>${moneyValue}</b>
            <small data-heat>${escape(this.t('gamble.heat', { n: Number(this.state.gamblingHeat || 0).toFixed(1) }))}</small>
          </div>
          <h3>${escape(this.t('gamble.slots.bet', { amount: '' }))}</h3>
          <div class="bet-row">
            ${bets.map((value) => `<button class="bet ${value === this.bet ? 'active' : ''}" data-bet="${value}">$${value}</button>`).join('')}
          </div>
          <p class="casino-hint">${escape(this.t('gamble.slots.intro'))}</p>
          <button class="btn btn-ghost" data-close>${escape(this.t('gamble.slots.back'))}</button>
        </aside>
      </div>
    `;
  }

  destroy() {
    if (this.tick) clearInterval(this.tick);
    if (this.timer) clearTimeout(this.timer);
    this.tick = null;
    this.timer = null;
    this.root = null;
  }
}

/** Russian roulette with a revolver cylinder. Non-graphic, but not gentle. */
export class RouletteTable {
  constructor({ locale, audio }) {
    this.locale = locale;
    this.audio = audio;
    this.root = null;
    this.state = null;
    this.onStart = null;
    this.onPull = null;
    this.onCashout = null;
    this.onClose = null;
    this.bet = 10;
    this.round = null;
    this.busy = false;
    this.message = '';
    this.dead = false;
  }

  t(key, vars) {
    return this.locale.t(key, vars);
  }

  mount(root, { state, onStart, onPull, onCashout, onClose }) {
    this.root = root;
    this.state = state;
    this.onStart = onStart;
    this.onPull = onPull;
    this.onCashout = onCashout;
    this.onClose = onClose;
    this.bet = 10;
    this.round = null;
    this.busy = false;
    this.message = '';
    this.dead = false;
    this.render();
    this.root.addEventListener('click', (event) => this._onClick(event));
  }

  _onClick(event) {
    const betButton = event.target.closest('[data-bet]');
    if (betButton) {
      this.bet = Number(betButton.dataset.bet) || 10;
      this.audio?.ui?.();
      this.render();
      return;
    }
    if (event.target.closest('[data-start]')) {
      this.start();
      return;
    }
    if (event.target.closest('[data-pull]')) {
      this.pull();
      return;
    }
    if (event.target.closest('[data-cashout]')) {
      this.cashout();
      return;
    }
    if (event.target.closest('[data-close]')) {
      this.onClose?.();
    }
  }

  start() {
    const round = this.onStart?.(this.bet);
    if (!round) return;
    this.round = round;
    this.message = this.t('gamble.roulette.ready');
    this.audio?.heartbeat?.();
    this.render();
    this._animateCylinder();
  }

  pull() {
    if (this.busy || !this.round?.alive) return;
    const result = this.onPull?.();
    if (!result) return;
    if (result.error) {
      this.message = this.t('gamble.roulette.noMoney');
      this.render();
      return;
    }
    this.busy = true;
    this._animateCylinder();
    this.audio?.heartbeat?.();
    setTimeout(() => {
      this.busy = false;
      if (!this.root) return;
      this.round = result;
      if (result.dead) {
        this.dead = true;
        this.message = this.t('gamble.roulette.dead');
        this.render();
        this.root.querySelector('.roulette-room')?.classList.add('red');
        return;
      }
      this.message = this.t('gamble.roulette.empty');
      this.render();
    }, 520);
  }

  cashout() {
    if (!this.round?.alive) return;
    this.onCashout?.();
  }

  _animateCylinder() {
    const cylinder = this.root?.querySelector('.revolver');
    if (!cylinder) return;
    cylinder.classList.remove('spin');
    // Restart the CSS animation on the next frame.
    void cylinder.offsetWidth;
    cylinder.classList.add('spin');
    setTimeout(() => cylinder.classList.remove('spin'), 620);
  }

  _chambers() {
    const left = this.round?.chambers ?? 6;
    return Array.from({ length: 6 }, (_, i) => {
      const spent = i >= left;
      return `<i class="chamber ${spent ? 'spent' : ''}" style="--i:${i}"></i>`;
    }).join('');
  }

  render() {
    if (!this.root) return;
    const round = this.round;
    const moneyValue = money(this.state.money);
    const dead = this.dead;
    const active = round?.alive && !dead;
    this.root.innerHTML = `
      <header class="casino-head">
        <span class="casino-sign danger">EL TUERTO</span>
        <div>
          <h2>${escape(this.t('gamble.roulette.title'))}</h2>
          <p>${escape(this.t('gamble.roulette.intro'))}</p>
        </div>
        <button class="casino-close" data-close aria-label="${escape(this.t('common.close'))}">×</button>
      </header>
      <div class="roulette-body">
        <section class="roulette-room ${dead ? 'red' : ''}">
          <div class="revolver ${active ? 'loaded' : ''}">
            <div class="revolver-barrel"></div>
            <div class="revolver-cylinder">${this._chambers()}</div>
            <div class="revolver-grip"></div>
            <div class="revolver-shadow"></div>
          </div>
          <div class="roulette-copy">
            <span class="paper-eyebrow">${escape(this.t('gamble.roulette.title'))}</span>
            <h3 data-message>${escape(dead ? this.t('gamble.roulette.bang') : this.message || this.t('gamble.roulette.ready'))}</h3>
            <p>${escape(dead ? this.t('gamble.roulette.dead') : this.t('gamble.roulette.intro'))}</p>
          </div>
        </section>
        <aside class="casino-console">
          <div class="casino-ledger">
            <span>${escape(this.t('hud.money'))}</span>
            <b data-money>${moneyValue}</b>
            <small data-heat>${escape(this.t('gamble.heat', { n: Number(this.state.gamblingHeat || 0).toFixed(1) }))}</small>
          </div>
          ${round ? `
            <div class="roulette-stats">
              <span>${escape(this.t('gamble.roulette.pot', { pot: money(round.pot) }))}</span>
              <span>${escape(this.t('gamble.roulette.chambers', { n: round.chambers }))}</span>
              <span>${escape(this.t('gamble.roulette.safe', { n: round.pulls }))}</span>
            </div>` : `
            <h3>${escape(this.t('gamble.roulette.choose'))}</h3>
            <div class="bet-row">
              ${[5, 10, 25, 50].map((value) => `<button class="bet ${value === this.bet ? 'active' : ''}" data-bet="${value}">$${value}</button>`).join('')}
            </div>
            <button class="btn btn-primary" data-start>${escape(this.t('gamble.roulette.bet', { amount: this.bet }))}</button>
          `}
          ${active ? `
            <button class="btn btn-danger" data-pull>${escape(this.t('gamble.roulette.pull'))}</button>
            <button class="btn btn-ghost" data-cashout>${escape(this.t('gamble.roulette.walk'))}</button>
          ` : ''}
          ${dead ? `<button class="btn btn-ghost" data-close>${escape(this.t('gamble.roulette.back'))}</button>` : ''}
          <p class="casino-hint">${escape(this.t('gamble.lossTotal', { amount: money(this.state.totalGamblingLoss || 0) }))}</p>
          ${round ? `<button class="btn btn-ghost" data-close>${escape(this.t('gamble.roulette.back'))}</button>` : ''}
        </aside>
      </div>
    `;
  }
}
