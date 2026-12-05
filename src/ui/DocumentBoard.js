const escape = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);

const DOC_ORDER = ['id', 'cert', 'permit', 'test'];

/**
 * The four papers on the desk. Readable at a glance, but with the density of
 * real bureaucracy. Clicking a field marks it as suspect; the three stamps are
 * always available, even while a paper fills the screen.
 */
export class DocumentBoard {
  constructor({ locale, audio, onDecision, onBribe, onClose }) {
    this.locale = locale;
    this.audio = audio;
    this.onDecision = onDecision;
    this.onBribe = onBribe;
    this.onClose = onClose;
    this.root = null;
    this.traveler = null;
    this.docs = [];
    this.selected = 'id';
    this.flags = new Set();
    this.bound = false;
  }

  t(key, vars) {
    return this.locale.t(key, vars);
  }

  mount(root, traveler, docs) {
    this.root = root;
    this.traveler = traveler;
    this.docs = [...(docs || [])].sort(
      (a, b) => DOC_ORDER.indexOf(a.id) - DOC_ORDER.indexOf(b.id)
    );
    this.selected = this.docs[0]?.id || 'id';
    this.flags = new Set();
    // The shell is recreated for every inspection, so the listener belongs to
    // the current root rather than an earlier one.
    this.root.addEventListener('click', (event) => this._onClick(event));
    this.bound = true;
    this.render();
  }

  hide() {
    this.root?.replaceChildren();
    this.root = null;
    this.bound = false;
    this.traveler = null;
    this.docs = [];
    this.flags = new Set();
  }

  _onClick(event) {
    const tab = event.target.closest('[data-doc]');
    if (tab) {
      this.selected = tab.dataset.doc;
      this.audio?.paper?.();
      this.render();
      return;
    }
    const field = event.target.closest('[data-flag]');
    if (field) {
      const key = field.dataset.flag;
      if (this.flags.has(key)) this.flags.delete(key);
      else this.flags.add(key);
      this.audio?.ui?.();
      this.render();
      return;
    }
    const action = event.target.closest('[data-action]');
    if (action) {
      this.audio?.stamp?.();
      this.onDecision?.(action.dataset.action);
      return;
    }
    if (event.target.closest('[data-bribe]')) {
      this.audio?.coin?.();
      this.onBribe?.();
      return;
    }
    if (event.target.closest('[data-clear-flags]')) {
      this.flags.clear();
      this.render();
      return;
    }
    if (event.target.closest('[data-close]')) {
      this.audio?.paper?.();
      this.onClose?.();
    }
  }

  render() {
    if (!this.root) return;
    const traveler = this.traveler;
    const doc = this.docs.find((d) => d.id === this.selected) || this.docs[0];
    if (!doc) return;
    const appearance = traveler?.appearance || {};
    const flaggedCount = this.flags.size;
    const flaggedOnDoc = [...this.flags].filter((key) => key.startsWith(`${doc.id}:`)).length;

    this.root.innerHTML = `
      <header class="doc-topbar">
        <div class="doc-case">
          <span class="paper-eyebrow">${escape(this.t('doc.source'))}</span>
          <b>${escape(traveler?.name || '')}</b>
          <small>DNI ${escape(traveler?.dni || '')} · ${escape(this.t('field.age'))} ${escape(traveler?.age ?? '')}</small>
        </div>
        <p class="doc-keyhint">${escape(this.t('doc.flagHint'))}</p>
        <button class="doc-close" data-close aria-label="${escape(this.t('common.close'))}">
          <span>${escape(this.t('common.close'))}</span><b>×</b>
        </button>
      </header>
      <div class="doc-layout">
        <nav class="doc-tabs" aria-label="${escape(this.t('interact.docs'))}">
          ${this.docs.map((entry) => this._tab(entry)).join('')}
          <div class="doc-flag-summary">
            <b>${flaggedCount}</b>
            <span>${escape(this.t('doc.notes'))}</span>
            ${flaggedCount ? `<button data-clear-flags>${escape(this.t('common.cancel'))}</button>` : ''}
          </div>
        </nav>
        <article class="doc-sheet" style="--doc-color:${escape(doc.color || '#2f4a6b')}">
          <div class="doc-watermark" aria-hidden="true">${escape(this.t('doc.watermark'))}</div>
          <header class="doc-head">
            <div>
              <span class="doc-republic">${escape(this.t('doc.republic'))}</span>
              <h2>${escape(doc.titleText)}</h2>
              <p>${escape(doc.subtitleText)}</p>
            </div>
            <div class="doc-file">
              <span>${escape(this.t('doc.fileNo', { n: doc.fileNo }))}</span>
              <em>2031</em>
            </div>
          </header>
          <div class="doc-body">
            <div class="doc-fields">
              ${doc.fields.map((field) => this._field(doc, field)).join('')}
            </div>
            ${doc.photo ? this._photo(appearance, traveler) : ''}
          </div>
          <footer class="doc-foot">
            <div class="doc-barcode">
              <i>${'<b></b>'.repeat(28)}</i>
              <span>CF-${escape(doc.barcodeSeed ?? '0000')}</span>
            </div>
            <div class="doc-seal" aria-label="${escape(this.t('doc.officialSeal'))}">
              <span>${escape(this.t('doc.republic'))}</span>
              <b>2031</b>
              <em>${escape(this.t('doc.officialSeal'))}</em>
            </div>
            <div class="doc-stamp-slot ${flaggedOnDoc ? 'flagged' : ''}">
              <span>${escape(this.t('doc.stampHere'))}</span>
              <small>${escape(this.t(`doc.${doc.id}.title`))}</small>
            </div>
          </footer>
          <p class="doc-footer">${escape(this.t(doc.footer))}</p>
        </article>
        <aside class="doc-stamp-rail">
          <span class="paper-eyebrow">${escape(this.t('rules.official'))}</span>
          <h3>${escape(this.t('doc.stampHere'))}</h3>
          <p>${escape(this.t('hud.stampHint'))}</p>
          ${this._stamp('allow', '1')}
          ${this._stamp('quarantine', '2')}
          ${this._stamp('deny', '3')}
          ${traveler?.bribe && !traveler.bribeAccepted ? `
            <button class="doc-bribe" data-bribe>
              <span>${escape(this.t('traveler.bribe', { amount: traveler.bribe }))}</span>
              <b>$${escape(traveler.bribe)}</b>
            </button>` : ''}
          <div class="doc-rail-foot">
            <span>${escape(this.t('action.allow'))}</span>
            <span>${escape(this.t('action.quarantine'))}</span>
            <span>${escape(this.t('action.deny'))}</span>
          </div>
        </aside>
      </div>
    `;
  }

  _tab(entry) {
    const count = [...this.flags].filter((key) => key.startsWith(`${entry.id}:`)).length;
    const active = entry.id === this.selected ? 'active' : '';
    return `
      <button class="doc-tab ${active}" data-doc="${escape(entry.id)}" style="--doc-color:${escape(entry.color || '#2f4a6b')}">
        <i></i>
        <span>${escape(entry.titleText)}</span>
        <small>${escape(entry.subtitleText)}</small>
        ${count ? `<b class="doc-tab-flag">${count}</b>` : ''}
      </button>`;
  }

  _field(doc, field) {
    const key = `${doc.id}:${field.key}`;
    const flagged = this.flags.has(key);
    return `
      <button class="doc-field ${flagged ? 'flagged' : ''} ${field.strong ? 'strong' : ''}" data-flag="${escape(key)}">
        <span class="doc-field-label">${escape(field.label)}</span>
        <span class="doc-field-value">${escape(field.value)}</span>
        <i class="doc-flag-mark" aria-hidden="true">⚑</i>
      </button>`;
  }

  _photo(appearance, traveler) {
    return `
      <div class="doc-photo" style="--face:${escape(appearance.face || '#b57a55')};--hair:${escape(appearance.hair || '#2a2018')}">
        <div class="photo-bg"></div>
        <div class="photo-head"></div>
        <div class="photo-hair"></div>
        <div class="photo-shoulders"></div>
        <span>${escape(this.t('doc.photo'))}</span>
        <small>${escape(traveler?.name || '')}</small>
      </div>`;
  }

  _stamp(action, key) {
    const labelKey = action === 'allow' ? 'action.allow' : action === 'deny' ? 'action.deny' : 'action.quarantine';
    const stampKey = action === 'allow' ? 'action.allowStamp' : action === 'deny' ? 'action.denyStamp' : 'action.quarantineStamp';
    return `
      <button class="doc-stamp doc-stamp-${action}" data-action="${action}">
        <kbd>${key}</kbd>
        <span>${escape(this.t(labelKey))}</span>
        <em>${escape(this.t(stampKey))}</em>
      </button>`;
  }
}
