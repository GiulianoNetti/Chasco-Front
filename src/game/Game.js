import {
  initialGameState,
  TOTAL_DAYS,
  START_YEAR
} from '../data/worldData.js';
import { buildQueue } from './TravelerGenerator.js';
import {
  evaluateTraveler,
  targetAccuracy,
  travelersForDay,
  rulesForDay
} from './RuleEngine.js';
import { EVENTS, DAY_INTROS, TIMMY_LINES } from '../data/story.js';
import {
  SELLABLE_ITEMS,
  FOOD_COST,
  MEDICINE_COST,
  MIN_DEBT_PAYMENT,
  LOAN_AMOUNT,
  LOAN_DEBT,
  ORGAN_PRICE,
  DEBT_INTEREST,
  DEBT_ENDING
} from '../data/items.js';
import { evaluateEnding, endingScore } from '../data/endings.js';
import { buildDocuments } from './Documents.js';
import { BoothScene } from '../world/scenes/BoothScene.js';
import { HouseScene } from '../world/scenes/HouseScene.js';
import { clamp, pick, formatDate, formatMoney } from '../core/utils.js';

const ALERT_NAMES = ['alert.1', 'alert.2', 'alert.3', 'alert.4'];

/** Number of quarantine slots a single quarantine decision consumes. */
const QUARANTINE_COST = 4;

/** Hard limits that end the campaign before day 7. */
const EARLY_FAIL = {
  infections: 100,
  medical: 0,
  economy: 0,
  trust: 0,
  debt: DEBT_ENDING,
  timmyHealth: 0
};

export class Game {
  constructor({ world, ui, audio, save, locale }) {
    this.world = world;
    this.ui = ui;
    this.audio = audio;
    this.save = save;
    this.locale = locale;

    this.state = null;
    this.booth = null;
    this.house = null;
    this.menu = null;

    this.docs = [];
    this.docsOpen = false;
    this.awaitingDecision = true;
    this.decisionLocked = false;
    this.shiftEnded = false;
    this.paused = false;
    this.endingShown = false;
    this.roulette = null;
    this.pendingTimeouts = new Set();
    this.lastHudRefresh = 0;

    this._bindInput();
    this._hudTimer = setInterval(() => this.refreshHud(), 600);

    // Expose a small debugging surface so tests and curious players can inspect
    // the simulation without fighting with pointer lock.
    if (typeof window !== 'undefined') {
      window.__game = this;
    }
    this.world.setGrain?.(this.ui.settings.grain !== false);
    this.world.setReducedMotion?.(Boolean(this.ui.settings.reducedMotion));
    this.world.setLookSettings?.(this.ui.settings);
    this.world.setQuality?.(this.ui.settings.quality);
    this.world.setFov?.(this.ui.settings.fov);
  }

  _bindInput() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const key = event.code;
      // Escape must keep working on the title screen, where no campaign state
      // exists yet but Settings/Credits/Endings can still be open.
      if (key === 'Escape') {
        if (performance.now() - (this._pauseOpenedAt || 0) < 260) {
          event.preventDefault();
          return;
        }
        if (this.ui.isOverlayOpen()) {
          this.ui.closeTopOverlay();
          event.preventDefault();
        } else if (this.state && this.state.phase !== 'menu' && !this.paused) {
          this.pause();
          event.preventDefault();
        }
        return;
      }
      if (!this.state) return;
      if (this.state.phase === 'work' && !this.paused && !this.ui.isBlockingInput()) {
        if (key === 'KeyQ' || key === 'KeyD') {
          // D is also movement, so only Q toggles documents to avoid surprises.
          if (key === 'KeyQ') {
            this.toggleDocuments();
            event.preventDefault();
          }
        }
        if (key === 'Digit1') this.decide('allow');
        if (key === 'Digit2') this.decide('quarantine');
        if (key === 'Digit3') this.decide('deny');
        if (key === 'KeyR') this.openRules();
      }
      if (this.state.phase === 'home' && !this.paused && !this.ui.isBlockingInput()) {
        if (key === 'KeyQ') this.ui.toast(this.locale.t('home.hint'));
        if (key === 'KeyR') this.ui.toast(this.locale.t('home.hint'));
      }
    });
  }

  schedule(fn, delay) {
    const id = setTimeout(() => {
      this.pendingTimeouts.delete(id);
      if (this.state && this.state.phase !== 'ending') fn();
    }, delay);
    this.pendingTimeouts.add(id);
    return id;
  }

  clearScheduled() {
    for (const id of this.pendingTimeouts) clearTimeout(id);
    this.pendingTimeouts.clear();
  }

  get alertLevel() {
    const infections = this.state?.indicators?.infections ?? 0;
    if (infections < 15) return 1;
    if (infections < 32) return 2;
    if (infections < 52) return 3;
    return 4;
  }

  alertName() {
    return this.locale.t(ALERT_NAMES[this.alertLevel - 1]);
  }

  get currentTraveler() {
    if (!this.state || !this.state.queue) return null;
    return this.state.queue[this.state.travelerIndex] || null;
  }

  // ── Campaign flow ────────────────────────────────────────────────────────

  async newGame() {
    this.clearScheduled();
    this.save.clear();
    this.state = initialGameState();
    this.state.phase = 'work';
    this.state.totals = { processed: 0, correct: 0 };
    this.endingShown = false;
    this.docsOpen = false;
    this.ui.hideTitle();
    this.ui.closeAllOverlays();
    this.ui.setLanguage(this.locale.lang);
    await this.ensureCharacterModel();
    this.startDay(true);
  }

  async continueGame() {
    const loaded = this.save.load();
    if (!loaded) {
      this.ui.toast(this.locale.t('menu.continueEmpty'));
      return;
    }
    this.clearScheduled();
    this.state = loaded;
    this.state.phase = this.state.phase || 'work';
    this.state.totals = this.state.totals || { processed: 0, correct: 0 };
    this.state.storyFlags = this.state.storyFlags || {};
    this.endingShown = false;
    this.docsOpen = false;
    this.ui.hideTitle();
    this.ui.closeAllOverlays();
    this.ui.setLanguage(this.locale.lang);
    await this.ensureCharacterModel();

    if (this.state.phase === 'ending') {
      this.showEnding(this.state.endingId || evaluateEnding(this.state, this.overallAccuracy()));
      return;
    }
    // Reports are persisted before the overlay opens, so resuming must show
    // the same report instead of re-applying night penalties or skipping it.
    if (this.state.phase === 'report' && this.state.lastDayReport) {
      this.openBoothReportScene();
      this.presentDayReport(this.state.lastDayReport);
      return;
    }
    if (this.state.phase === 'nightReport' && this.state.lastNightReport) {
      this.openHomeScene();
      this.presentNightReport(this.state.lastNightReport);
      return;
    }
    if (this.state.phase === 'home' || this.state.phase === 'report' || this.state.phase === 'nightReport') {
      this.goHome(true);
      return;
    }

    // Work phase: rebuild the booth and resume at the current traveller.
    this.state.phase = 'work';
    this.buildBooth();
    this.booth.setDay(this.state.day, this.alertLevel);
    this.world.setScene(this.booth);
    this.ui.showBoothHud();
    this.ui.showDayIntro({
      day: this.state.day,
      story: this.locale.t(DAY_INTROS[this.state.day - 1].story),
      rumor: this.locale.t(DAY_INTROS[this.state.day - 1].rumor),
      alert: this.alertName(),
      rules: this.rulesLines(),
      date: formatDate(this.state.day),
      resumed: true,
      onStart: () => this.beginShift()
    });
  }

  backToTitle() {
    this.clearScheduled();
    this.ui.closeAllOverlays();
    this.ui.hideHud();
    this.ui.setPrompt(null);
    const saved = this.save.load();
    const saveSummary = saved
      ? this.locale.t('menu.continueMeta', {
          day: saved.day ?? 1,
          money: formatMoney(saved.money ?? 0)
        })
      : '';
    this.ui.showTitle({ hasSave: this.save.hasSave(), saveSummary });
    if (this.menu) this.world.setScene(this.menu);
    this.audio?.setScene?.('menu');
    this.world.setPaused(false);
    this.world.releaseLock();
    this.state = null;
    this.paused = false;
    this.docsOpen = false;
  }

  // Scenes are built once and then reused for every day/night. This keeps the
  // expensive procedural textures and the character rig in memory instead of
  // rebuilding the world at every transition.
  buildBooth() {
    if (!this.booth) {
      this.booth = new BoothScene(this.world, { locale: this.locale });
      this.booth.build();
    }
    this.booth.alertLevel = this.alertLevel;
    return this.booth;
  }

  buildHouse() {
    if (!this.house) {
      this.house = new HouseScene(this.world, { locale: this.locale });
      this.house.build();
    }
    return this.house;
  }

  async ensureCharacterModel() {
    if (!this.world.characterFactory.gltf) {
      this.ui.showLoading(this.locale.t('loading.model'));
      try {
        await this.world.characterFactory.load((progress) => {
          this.ui.setLoadingProgress(progress);
        });
      } catch (err) {
        console.error('Model load failed', err);
        this.ui.toast('No se pudo cargar el modelo de personajes.');
      }
    }
    this.ui.hideLoading();
  }

  // ── Day ──────────────────────────────────────────────────────────────────

  startDay(fresh = false) {
    const state = this.state;
    state.phase = 'work';
    state.shiftOver = false;
    state.dayStats = {
      processed: 0,
      allowed: 0,
      denied: 0,
      quarantined: 0,
      correct: 0,
      errors: 0,
      c0: state.indicators.infections,
      e0: state.indicators.economy,
      t0: state.indicators.trust,
      m0: state.indicators.medical
    };
    state.storyFlags = state.storyFlags || {};
    state.storyFlags.usedEvents = state.storyFlags.usedEvents || [];
    state.fed = false;
    state.medicineUsed = false;
    state.hunger = false;
    this.shiftEnded = false;
    this.awaitingDecision = false;
    this.decisionLocked = false;
    this.docsOpen = false;
    this.endingShown = false;

    const event = this.rollEvent();
    state.currentEvent = event ? event.id : null;
    const eventText = event
      ? { title: this.locale.t(event.title), text: this.locale.t(event.text) }
      : null;

    state.queue = buildQueue(state);
    state.travelerIndex = 0;
    state.eventAt = state.queue.length > 2 ? 1 + Math.floor(Math.random() * (state.queue.length - 2)) : -1;
    state.eventDone = false;

    this.buildBooth();
    this.booth.setDay(state.day, this.alertLevel);
    this.booth.setShiftOver(false);
    this.booth.clearTraveler();
    this.world.setScene(this.booth);
    this.ui.showBoothHud();
    this.ui.clearTraveler();
    this.ui.setDecisionEnabled(false);
    this.audio?.setScene?.('booth');
    this.save.save(state);

    const intro = DAY_INTROS[Math.min(state.day, TOTAL_DAYS) - 1];
    this.ui.showDayIntro({
      day: state.day,
      story: this.locale.t(intro.story),
      rumor: this.locale.t(intro.rumor),
      alert: this.alertName(),
      level: this.alertLevel,
      rules: this.rulesLines(),
      event: eventText,
      date: formatDate(state.day),
      onStart: () => this.beginShift()
    });
  }

  rollEvent() {
    const used = this.state.storyFlags.usedEvents;
    const day = this.state.day;
    const candidates = EVENTS.filter(
      (e) => e.minDay <= day && !used.includes(e.id) && e.id !== 'blackout'
    );
    if (!candidates.length || Math.random() > 0.78) return null;
    const event = pick(candidates);
    used.push(event.id);
    for (const [key, delta] of Object.entries(event.effects)) {
      if (this.state.indicators[key] !== undefined) {
        this.state.indicators[key] = clamp(this.state.indicators[key] + delta, 0, 100);
      }
    }
    return event;
  }

  rulesLines() {
    return rulesForDay(this.state.day).map((rule) =>
      this.locale.t(rule.key, rule.vars)
    );
  }

  beginShift() {
    this.ui.closeAllOverlays();
    this.world.setPaused(false);
    this.ui.setDecisionEnabled(false);
    this.shiftEnded = false;
    this.refreshPointerHint();
    this.schedule(() => this.presentTraveler(), 700);
  }

  async presentTraveler() {
    if (!this.state || this.state.phase !== 'work') return;
    const traveler = this.currentTraveler;
    if (!traveler) {
      this.onShiftComplete();
      return;
    }
    this.docs = buildDocuments(traveler, this.state.day, this.locale);
    this.awaitingDecision = true;
    this.decisionLocked = false;
    this.booth.setTraveler(traveler, { walkIn: true });
    this.ui.setTraveler(traveler, this.docs);
    this.ui.setDecisionEnabled(true);
    this.ui.setPrompt(this.locale.t('prompt.docs'));
    if (traveler.symptoms) this.schedule(() => this.audio?.cough?.(), 700);
    if (traveler.bribe) {
      this.schedule(
        () => this.ui.toast(this.locale.t('traveler.bribe', { amount: traveler.bribe }), 'amber'),
        1800
      );
    }
    // Recurring faces speak once and are then remembered by the campaign, so
    // the same character does not reappear every day with the same line.
    if (traveler.specialId) {
      const flags = this.state.storyFlags;
      flags.specialSeen = flags.specialSeen || [];
      if (!flags.specialSeen.includes(traveler.specialId)) flags.specialSeen.push(traveler.specialId);
      if (traveler.specialLine && !traveler.specialLineShown) {
        const specialIndex = this.state.travelerIndex;
        this.schedule(() => {
          // The player may have stamped the file before the line lands.
          if (this.state.travelerIndex !== specialIndex) return;
          traveler.specialLineShown = true;
          this.save.save(this.state);
          this.ui.toast(this.locale.t(traveler.specialLine), 'amber');
          this.audio?.ui?.();
        }, 2300);
      }
      this.save.save(this.state);
    }
    if (!this.state.storyFlags.docsHintShown) {
      this.state.storyFlags.docsHintShown = true;
      this.schedule(
        () => this.ui.toast(this.locale.t('toast.docsReady'), 'neutral'),
        1300
      );
    }
    this.save.save(this.state);
    this.refreshHud();
  }

  toggleDocuments() {
    if (this.state?.phase !== 'work') return;
    if (this.docsOpen) {
      this.closeDocuments();
      return;
    }
    if (!this.currentTraveler || !this.awaitingDecision) return;
    this.docsOpen = true;
    this.world.setPaused(true);
    this.ui.showDocuments(this.currentTraveler, this.docs);
    this.audio?.paper?.();
  }

  closeDocuments() {
    if (!this.docsOpen) {
      this.ui.closeDocuments();
      return;
    }
    this.docsOpen = false;
    this.ui.closeDocuments();
    if (this.state?.phase === 'work' && !this.paused) {
      this.world.setPaused(false);
      this.world.requestLock?.();
    }
    this.refreshPointerHint();
  }

  openRules() {
    if (!this.state) return;
    this.ui.showRules(this.state.day);
    this.audio?.paper?.();
  }

  decide(action) {
    if (this.state?.phase !== 'work' || !this.awaitingDecision || this.decisionLocked) return;
    if (action === 'quarantine' && this.state.indicators.quarantine < QUARANTINE_COST) {
      this.ui.toast(this.locale.t('action.noSlots'), 'red');
      this.audio?.error?.();
      return;
    }
    const traveler = this.currentTraveler;
    if (!traveler) return;

    const before = { ...this.state.indicators };
    const verdict = evaluateTraveler(traveler, this.state.day);
    const correct = action === verdict.action;
    const st = this.state;
    const delta = { infections: 0, economy: 0, trust: 0, medical: 0, quarantine: 0 };

    const allowInfected = action === 'allow' && (traveler.infected || traveler.symptoms);
    if (allowInfected) {
      delta.infections += traveler.symptoms ? 7 : 9;
      delta.trust -= 2.2;
    } else if (action === 'allow') {
      delta.economy += traveler.motive === 'trade' ? 1.8 : 0.8;
      delta.trust += 0.3;
    }
    if (action === 'deny') {
      delta.economy -= 1.2;
      if (!correct) delta.trust -= 1.5;
      if (traveler.infected) delta.infections += 0.4;
    }
    if (action === 'quarantine') {
      delta.quarantine -= QUARANTINE_COST;
      delta.medical -= 1.1;
      if (correct) delta.infections -= 0.8;
      else delta.trust -= 1.3;
    }
    if (correct) {
      delta.trust += 0.35;
      if (verdict.action === 'deny' && traveler.infected) delta.infections -= 0.4;
    } else {
      delta.trust -= 1.1;
    }
    if (traveler.motive === 'trade' && action === 'deny' && correct) {
      delta.economy -= 0.6;
    }

    for (const key of Object.keys(delta)) {
      st.indicators[key] = clamp(st.indicators[key] + delta[key], 0, 100);
    }
    st.indicators.infections = clamp(st.indicators.infections, 0, 120);

    st.dayStats.processed += 1;
    st.totals.processed += 1;
    if (action === 'allow') st.dayStats.allowed += 1;
    if (action === 'deny') st.dayStats.denied += 1;
    if (action === 'quarantine') st.dayStats.quarantined += 1;
    if (correct) {
      st.dayStats.correct += 1;
      st.totals.correct += 1;
    } else {
      st.dayStats.errors += 1;
    }

    this.awaitingDecision = false;
    this.decisionLocked = true;
    this.docsOpen = false;
    this.ui.closeDocuments();
    this.world.setPaused(false);
    this.ui.setDecisionEnabled(false);
    this.booth.dismissTraveler(action);
    this.audio?.stamp?.();
    if (correct) this.schedule(() => this.audio?.success?.(), 350);
    else this.schedule(() => this.audio?.error?.(), 350);
    this.ui.setPrompt(null);
    this.save.save(st);
    this.refreshHud();

    const reason = verdict.issues
      .map((issue) => {
        const text = this.locale.t(issue.key, issue.vars || {});
        const suffix = issue.suffix ? ` ${this.locale.t(issue.suffix)}` : '';
        return text + suffix;
      })
      .join(' · ');

    this.schedule(() => {
      this.ui.showDecisionResult({
        correct,
        action,
        correctAction: verdict.action,
        reason,
        deltas: {
          infections: st.indicators.infections - before.infections,
          economy: st.indicators.economy - before.economy,
          trust: st.indicators.trust - before.trust,
          medical: st.indicators.medical - before.medical,
          quarantine: st.indicators.quarantine - before.quarantine
        },
        last: st.travelerIndex >= st.queue.length - 1,
        onNext: () => this.nextTraveler()
      });
    }, 620);
  }

  acceptBribe() {
    if (!this.awaitingDecision || !this.state) return;
    const traveler = this.currentTraveler;
    if (!traveler || !traveler.bribe || traveler.bribeAccepted) return;
    traveler.bribeAccepted = true;
    this.state.money += traveler.bribe;
    this.state.corruption += 1;
    this.ui.toast(this.locale.t('toast.bribe', { amount: traveler.bribe }), 'red');
    this.audio?.coin?.();
    this.ui.setTraveler(traveler, this.docs);
    this.save.save(this.state);
    this.decide('allow');
  }

  nextTraveler() {
    if (!this.state) return;
    this.state.travelerIndex += 1;
    this.ui.clearTraveler();
    this.save.save(this.state);
    if (this.state.travelerIndex >= this.state.queue.length) {
      this.onShiftComplete();
    } else {
      this.schedule(() => this.presentTraveler(), 550);
    }
  }

  onShiftComplete() {
    if (!this.state || this.shiftEnded) return;
    this.shiftEnded = true;
    this.awaitingDecision = false;
    this.state.shiftOver = true;
    this.booth.setShiftOver(true);
    this.ui.clearTraveler();
    this.ui.setDecisionEnabled(false);
    this.ui.setPrompt(this.locale.t('prompt.doorOpen'));
    this.ui.toast(this.locale.t('toast.shiftComplete'), 'amber');
    this.ui.showShiftOverButton(() => this.finishShift());
    this.refreshHud();
    this.save.save(this.state);
  }

  finishShift() {
    if (!this.state || this.state.phase !== 'work') return;
    this.state.phase = 'report';
    const stats = this.state.dayStats;
    const processed = Math.max(1, stats.processed);
    const accuracy = Math.round((stats.correct / processed) * 100);
    const target = targetAccuracy(this.state.day);
    const goalMet = accuracy >= target;
    const base = 24 + stats.correct * 3;
    const bonus = goalMet ? 16 : 0;
    const fine = stats.errors * 2;
    const net = Math.max(0, base + bonus - fine);
    this.state.money += net;
    const report = {
      day: this.state.day,
      date: formatDate(this.state.day),
      processed: stats.processed,
      allowed: stats.allowed,
      denied: stats.denied,
      quarantined: stats.quarantined,
      correct: stats.correct,
      errors: stats.errors,
      accuracy,
      target,
      goalMet,
      salaryBase: base,
      bonus,
      fine,
      net,
      before: { c: stats.c0, e: stats.e0, t: stats.t0, m: stats.m0 },
      after: {
        c: this.state.indicators.infections,
        e: this.state.indicators.economy,
        t: this.state.indicators.trust,
        m: this.state.indicators.medical
      }
    };
    this.state.lastDayReport = report;
    this.save.save(this.state);
    this.refreshHud();
    this.presentDayReport(report);
  }

  openBoothReportScene() {
    this.buildBooth();
    this.booth.setDay(this.state.day, this.alertLevel);
    this.booth.setShiftOver(true);
    this.world.setScene(this.booth);
    this.ui.showBoothHud();
    this.ui.clearTraveler();
    this.ui.setDecisionEnabled(false);
    this.ui.setPrompt(this.locale.t('prompt.doorOpen'));
    this.audio?.setScene?.('booth');
    this.refreshHud();
  }

  presentDayReport(report) {
    const state = this.state;
    const early = this.earlyEndingId();
    this.ui.showDayReport(report, () => {
      state.lastDayReport = null;
      if (early) {
        this.showEnding(early);
      } else {
        this.goHome();
      }
    });
    this.audio?.paper?.();
  }

  continueToNight() {
    this.goHome();
  }

  // ── Home / night ─────────────────────────────────────────────────────────

  goHome(resumed = false) {
    const state = this.state;
    if (!state) return;
    state.phase = 'home';
    state.fed = state.fed ?? false;
    state.medicineUsed = state.medicineUsed ?? false;
    this.awaitingDecision = false;
    this.shiftEnded = true;
    state.shiftOver = false;
    this.docsOpen = false;
    this.buildHouse();
    this.house.setNight(state.day);
    this.house.refreshSold(state.soldItems);
    this.house.setTimmyState(state);
    this.world.setScene(this.house);
    this.ui.showHomeHud();
    this.ui.clearTraveler();
    this.ui.setPrompt(null);
    this.audio?.setScene?.('house');
    this.save.save(state);
    this.refreshHud();
    this.audio?.door?.();
    if (!resumed) {
      this.schedule(() => {
        this.ui.toast(this.locale.t('home.arrive'), 'neutral');
        this.audio?.door?.();
      }, 600);
      this.schedule(() => {
        this.ui.toast(this.locale.t('home.objective.talk'), 'amber');
      }, 3400);
    }
  }

  sleepWarning() {
    const state = this.state;
    if (!state) return;
    this.world.setPaused(true);
    this.ui.showSleepConfirm({
      state,
      onConfirm: () => this.sleep(),
      onCancel: () => {
        this.ui.closeAllOverlays();
        this.world.setPaused(false);
      }
    });
  }

  sleep() {
    const state = this.state;
    if (!state || state.phase !== 'home') return;
    this.ui.closeAllOverlays();
    const before = {
      money: state.money,
      debt: state.debt,
      health: state.timmyHealth,
      mood: state.timmyMood,
      relation: state.relation
    };
    const interest = Math.round(state.debt * DEBT_INTEREST);
    state.debt += interest;

    let starved = false;
    if (!state.fed) {
      starved = true;
      state.hunger = true;
      state.timmyHealth = clamp(state.timmyHealth - 9, 0, state.timmyHealthMax);
      state.timmyMood = clamp(state.timmyMood - 12, 0, 100);
      state.relation = clamp(state.relation - 3, 0, 100);
    } else {
      state.hunger = false;
      state.timmyHealth = clamp(state.timmyHealth + 2, 0, state.timmyHealthMax);
    }
    if (state.hunger && state.timmyHealth < 45) {
      state.timmyHealth = clamp(state.timmyHealth - 5, 0, state.timmyHealthMax);
      state.timmyMood = clamp(state.timmyMood - 5, 0, 100);
    }
    if (state.medicineUsed) {
      state.timmyHealth = clamp(state.timmyHealth + 3, 0, state.timmyHealthMax);
    }
    if (state.timmyHealth < 30) {
      state.timmyMood = clamp(state.timmyMood - 4, 0, 100);
    }

    if (state.gamblingHeat >= 10 && !state.fired) {
      state.fired = true;
      state.firedReason = 'gambling';
    }
    if (state.gamblingHeat > 0) state.gamblingHeat = Math.max(0, state.gamblingHeat - 0.5);

    const report = {
      day: state.day,
      interest,
      starved,
      sick: state.timmyHealth < before.health,
      before,
      after: {
        money: state.money,
        debt: state.debt,
        health: state.timmyHealth,
        mood: state.timmyMood,
        relation: state.relation
      },
      fired: state.fired,
      organ: state.timmyOrganSold,
      healthMax: state.timmyHealthMax
    };
    state.lastNightReport = report;
    state.phase = 'nightReport';
    this.save.save(state);
    this.presentNightReport(report);
  }

  openHomeScene() {
    const state = this.state;
    this.buildHouse();
    this.house.setNight(state.day);
    this.house.refreshSold(state.soldItems);
    this.house.setTimmyState(state);
    this.world.setScene(this.house);
    this.ui.showHomeHud();
    this.ui.clearTraveler();
    this.ui.setPrompt(null);
    this.audio?.setScene?.('house');
    this.refreshHud();
  }

  presentNightReport(report) {
    const state = this.state;
    const early = this.earlyEndingId();
    this.ui.showNightReport(report, () => {
      state.lastNightReport = null;
      if (early) {
        this.showEnding(early);
        return;
      }
      if (state.day >= TOTAL_DAYS) {
        this.showEnding(evaluateEnding(state, this.overallAccuracy()));
        return;
      }
      state.day += 1;
      this.startDay();
    });
    this.audio?.setScene?.('house');
  }

  earlyEndingId() {
    const state = this.state;
    if (!state) return null;
    if (state.dead) return 'bullet';
    if (state.fired) return 'fired';
    if (state.timmyHealth <= EARLY_FAIL.timmyHealth) return 'timmySick';
    if (state.debt >= EARLY_FAIL.debt) return 'debt';
    const i = state.indicators;
    if (i.infections >= EARLY_FAIL.infections || i.medical <= EARLY_FAIL.medical) return 'collapse';
    if (i.economy <= EARLY_FAIL.economy) return 'economy';
    if (i.trust <= EARLY_FAIL.trust) return 'emergency';
    return null;
  }

  // ── Timmy ────────────────────────────────────────────────────────────────

  talkTimmy() {
    const state = this.state;
    if (!state) return;
    let pool = TIMMY_LINES.moodMid;
    if (state.timmyOrganSold) pool = TIMMY_LINES.organ;
    else if (state.hunger) pool = TIMMY_LINES.hungry;
    else if (state.timmyHealth < 50) pool = TIMMY_LINES.sick;
    else if (!state.storyFlags.timmyFirstTalk) pool = TIMMY_LINES.first;
    else if (state.timmyMood >= 70) pool = TIMMY_LINES.moodHigh;
    else if (state.timmyMood <= 35) pool = TIMMY_LINES.moodLow;
    else if (state.soldItems?.length) pool = TIMMY_LINES.soldToy;

    const line = this.locale.t(pick(pool));
    state.storyFlags.timmyFirstTalk = true;
    state.relation = clamp(state.relation + 3, 0, 100);
    state.timmyMood = clamp(state.timmyMood + 2, 0, 100);
    this.audio?.ui?.();
    this.world.setPaused(true);
    this.ui.showTimmy({
      state,
      line,
      onComfort: () => this.comfortTimmy(),
      onPlay: () => this.playTimmy(),
      onFeed: () => this.feedTimmy(true),
      onMedicine: () => this.giveMedicine(true),
      onClose: () => this.closeHomeOverlay()
    });
    this.save.save(state);
    this.refreshHud();
  }

  comfortTimmy() {
    const state = this.state;
    if (!state) return;
    state.relation = clamp(state.relation + 6, 0, 100);
    state.timmyMood = clamp(state.timmyMood + 6, 0, 100);
    this.ui.showTimmy({
      state,
      line: this.locale.t(pick(TIMMY_LINES.comfort)),
      flash: 'timmy.comforted',
      onComfort: () => this.comfortTimmy(),
      onPlay: () => this.playTimmy(),
      onFeed: () => this.feedTimmy(true),
      onMedicine: () => this.giveMedicine(true),
      onClose: () => this.closeHomeOverlay()
    });
    this.audio?.ui?.();
    this.save.save(state);
    this.refreshHud();
  }

  playTimmy() {
    const state = this.state;
    if (!state) return;
    const remaining = SELLABLE_ITEMS.filter(
      (item) => ['toys', 'console', 'tablet'].includes(item.id) && !state.soldItems.includes(item.id)
    );
    if (!remaining.length) {
      this.ui.toast(this.locale.t('timmy.noToy'), 'red');
      return;
    }
    state.timmyMood = clamp(state.timmyMood + 10, 0, 100);
    state.relation = clamp(state.relation + 5, 0, 100);
    state.timmyHealth = clamp(state.timmyHealth + 1, 0, state.timmyHealthMax);
    this.audio?.coin?.();
    this.ui.showTimmy({
      state,
      line: this.locale.t(pick(TIMMY_LINES.play)),
      flash: 'timmy.played',
      onComfort: () => this.comfortTimmy(),
      onPlay: () => this.playTimmy(),
      onFeed: () => this.feedTimmy(true),
      onMedicine: () => this.giveMedicine(true),
      onClose: () => this.closeHomeOverlay()
    });
    this.save.save(state);
    this.refreshHud();
  }

  closeHomeOverlay() {
    this.ui.closeAllOverlays();
    this.world.setPaused(false);
    this.refreshHud();
  }

  // ── House economy ────────────────────────────────────────────────────────

  feedTimmy(fromDialog = false) {
    const state = this.state;
    if (!state) return;
    if (state.fed) {
      this.ui.toast(this.locale.t('home.food.already'), 'neutral');
      return;
    }
    if (state.money < FOOD_COST) {
      this.ui.toast(this.locale.t('home.food.noMoney'), 'red');
      this.audio?.error?.();
      return;
    }
    state.money -= FOOD_COST;
    state.fed = true;
    state.hunger = false;
    state.timmyHealth = clamp(state.timmyHealth + 5, 0, state.timmyHealthMax);
    state.timmyMood = clamp(state.timmyMood + 8, 0, 100);
    state.relation = clamp(state.relation + 3, 0, 100);
    this.audio?.ui?.();
    this.ui.toast(this.locale.t('home.food.bought'), 'green');
    if (fromDialog) this.closeHomeOverlay();
    this.save.save(state);
    this.refreshHud();
  }

  giveMedicine(fromDialog = false) {
    const state = this.state;
    if (!state) return;
    if (state.medicineUsed) {
      this.ui.toast(this.locale.t('home.medicine.full'), 'neutral');
      return;
    }
    if (state.timmyHealth >= state.timmyHealthMax) {
      this.ui.toast(this.locale.t('home.medicine.full'), 'neutral');
      return;
    }
    if (state.money < MEDICINE_COST) {
      this.ui.toast(this.locale.t('home.medicine.noMoney'), 'red');
      this.audio?.error?.();
      return;
    }
    state.money -= MEDICINE_COST;
    state.timmyHealth = clamp(state.timmyHealth + 22, 0, state.timmyHealthMax);
    state.timmyMood = clamp(state.timmyMood + 4, 0, 100);
    state.medicineUsed = true;
    this.audio?.ui?.();
    this.ui.toast(this.locale.t('home.medicine.bought'), 'green');
    if (fromDialog) this.closeHomeOverlay();
    this.save.save(state);
    this.refreshHud();
  }

  payDebt(amount = MIN_DEBT_PAYMENT) {
    const state = this.state;
    if (!state) return;
    const pay = Math.min(amount, state.debt);
    if (pay <= 0) {
      this.ui.toast(this.locale.t('home.debt.paid'), 'neutral');
      return;
    }
    if (state.money < pay) {
      this.ui.toast(this.locale.t('home.debt.noMoney'), 'red');
      this.audio?.error?.();
      return;
    }
    state.money -= pay;
    state.debt -= pay;
    state.relation = clamp(state.relation + 1, 0, 100);
    this.audio?.coin?.();
    this.ui.toast(this.locale.t('home.debt.paid'), 'green');
    this.ui.refreshPhone?.(state);
    this.save.save(state);
    this.refreshHud();
  }

  takeLoan() {
    const state = this.state;
    if (!state) return;
    if (state.storyFlags.loanTakenTonight) {
      this.ui.toast(this.locale.t('home.debt.min'), 'neutral');
      return;
    }
    this.world.setPaused(true);
    this.ui.showConfirm({
      title: this.locale.t('home.loan.title'),
      text: this.locale.t('home.loan.text'),
      acceptLabel: this.locale.t('home.loan.accept'),
      declineLabel: this.locale.t('home.loan.decline'),
      tone: 'red',
      onAccept: () => {
        state.money += LOAN_AMOUNT;
        state.debt += LOAN_DEBT;
        state.storyFlags.loanTakenTonight = true;
        state.gamblingHeat += 0.5;
        this.audio?.coin?.();
        this.ui.toast(this.locale.t('home.loan.taken'), 'red');
        this.ui.closeAllOverlays();
        this.world.setPaused(false);
        this.save.save(state);
        this.refreshHud();
      },
      onDecline: () => this.closeHomeOverlay()
    });
  }

  sellItem(itemId) {
    const state = this.state;
    const item = SELLABLE_ITEMS.find((entry) => entry.id === itemId);
    if (!state || !item || state.soldItems.includes(itemId)) return;
    this.world.setPaused(true);
    this.ui.showConfirm({
      title: this.locale.t('home.sell.title'),
      text: `${this.locale.t('home.sell.text')}\n\n${this.locale.t(item.name)} · $${item.price}`,
      acceptLabel: this.locale.t('home.sell.confirm', {
        item: this.locale.t(item.name),
        price: item.price
      }),
      declineLabel: this.locale.t('common.decline'),
      tone: 'amber',
      onAccept: () => {
        state.money += item.price;
        state.soldItems.push(itemId);
        state.timmyMood = clamp(state.timmyMood - Math.round(item.mood * 0.65), 0, 100);
        state.relation = clamp(state.relation - Math.round(item.relation * 0.65), 0, 100);
        this.house?.removeItem(itemId);
        this.audio?.coin?.();
        this.ui.closeAllOverlays();
        this.world.setPaused(false);
        this.ui.toast(
          this.locale.t('home.sell.done', {
            item: this.locale.t(item.name),
            price: item.price
          }),
          'amber'
        );
        if (state.timmyMood < 35) {
          this.schedule(() => this.ui.toast(this.locale.t('home.sell.timmyReaction'), 'red'), 2400);
        }
        this.house?.setTimmyState(state);
        this.save.save(state);
        this.refreshHud();
      },
      onDecline: () => this.closeHomeOverlay()
    });
  }

  blackMarket() {
    const state = this.state;
    if (!state) return;
    if (state.timmyOrganSold) {
      this.ui.toast(this.locale.t('home.blackMarket.after'), 'red');
      return;
    }
    this.ui.showConfirm({
      title: this.locale.t('home.blackMarket.title'),
      text: `${this.locale.t('home.blackMarket.text')}\n\n${this.locale.t('home.blackMarket.warning')}`,
      acceptLabel: this.locale.t('home.blackMarket.confirm', { amount: ORGAN_PRICE }),
      declineLabel: this.locale.t('home.blackMarket.decline'),
      tone: 'red',
      danger: true,
      onAccept: () => {
        state.money += ORGAN_PRICE;
        state.timmyOrganSold = true;
        state.timmyHealthMax = Math.min(state.timmyHealthMax, 55);
        state.timmyHealth = clamp(state.timmyHealth - 15, 1, state.timmyHealthMax);
        state.timmyMood = 22;
        state.relation = 5;
        state.gamblingHeat += 2;
        this.audio?.heartbeat?.();
        this.ui.closeAllOverlays();
        this.world.setPaused(false);
        this.ui.toast(this.locale.t('home.blackMarket.done'), 'red');
        this.schedule(() => this.ui.toast(this.locale.t('home.blackMarket.after'), 'red'), 3200);
        this.house?.setTimmyState(state);
        this.save.save(state);
        this.refreshHud();
      },
      onDecline: () => this.closeHomeOverlay()
    });
  }

  // ── Casino ───────────────────────────────────────────────────────────────

  openSlots() {
    this.audio?.setScene?.('casino');
    this.world.setPaused(true);
    this.ui.showSlots({
      state: this.state,
      onSpin: (bet) => this.slotsSpin(bet),
      onClose: () => this.closeCasino()
    });
  }

  slotsSpin(bet) {
    const state = this.state;
    if (!state) return null;
    if (state.money < bet) {
      this.ui.toast(this.locale.t('gamble.slots.noMoney'), 'red');
      return null;
    }
    state.money -= bet;
    state.totalBets += 1;
    const symbols = ['cherry', 'bell', 'star', 'seven', 'skull'];
    const weights = [30, 25, 20, 12, 8];
    const total = weights.reduce((a, b) => a + b, 0);
    const roll = () => {
      let n = Math.random() * total;
      for (let i = 0; i < symbols.length; i++) {
        n -= weights[i];
        if (n <= 0) return symbols[i];
      }
      return symbols[0];
    };
    const reels = [roll(), roll(), roll()];
    let multiplier = 0;
    const [a, b, c] = reels;
    if (a === b && b === c) {
      multiplier = a === 'seven' ? 12 : a === 'skull' ? 14 : 7;
    } else if (a === b || a === c || b === c) {
      multiplier = 1.6;
    }
    const payout = Math.round(bet * multiplier);
    if (payout > 0) {
      state.money += payout;
      state.totalGamblingWin += payout;
      this.audio?.coin?.();
    } else {
      state.totalGamblingLoss += bet;
      state.gamblingHeat += 0.7;
      this.audio?.error?.();
    }
    this.audio?.slot?.();
    this.save.save(state);
    this.refreshHud();
    return { reels, payout, multiplier, money: state.money, heat: state.gamblingHeat };
  }

  openRoulette() {
    this.audio?.setScene?.('casino');
    this.world.setPaused(true);
    this.ui.showRoulette({
      state: this.state,
      onStart: (bet) => this.rouletteStart(bet),
      onPull: () => this.roulettePull(),
      onCashout: () => this.rouletteCashout(),
      onClose: () => this.closeCasino()
    });
  }

  rouletteStart(bet) {
    const state = this.state;
    if (!state || state.money < bet) {
      this.ui.toast(this.locale.t('gamble.roulette.noMoney'), 'red');
      return null;
    }
    state.money -= bet;
    state.totalBets += 1;
    this.roulette = {
      bet,
      pot: bet,
      chambers: 6,
      pulls: 0,
      alive: true
    };
    this.audio?.heartbeat?.();
    this.save.save(state);
    this.refreshHud();
    return { ...this.roulette };
  }

  roulettePull() {
    const r = this.roulette;
    const state = this.state;
    if (!r || !r.alive || !state) return null;
    if (state.money < r.bet) {
      this.ui.toast(this.locale.t('gamble.roulette.noMoney'), 'red');
      return { error: 'money', ...r };
    }
    state.money -= r.bet;
    r.chambers -= 1;
    const dead = Math.random() < 1 / (r.chambers + 1);
    if (dead) {
      r.alive = false;
      state.dead = true;
      state.totalGamblingLoss += r.pot;
      this.audio?.gunshot?.();
      this.world.player?.shake?.(0.35);
      this.save.save(state);
      this.refreshHud();
      this.schedule(() => this.showEnding('bullet'), 1600);
      return { dead: true, ...r };
    }
    r.pot += r.bet;
    r.pulls += 1;
    state.totalGamblingWin += r.bet;
    state.gamblingHeat += 0.5;
    this.audio?.dryFire?.();
    this.save.save(state);
    this.refreshHud();
    return { dead: false, ...r };
  }

  rouletteCashout() {
    const r = this.roulette;
    const state = this.state;
    if (!r || !this.state) return null;
    if (r.alive && r.pot > 0) {
      state.money += r.pot;
      state.gamblingHeat += 0.8;
      this.audio?.coin?.();
      this.ui.toast(this.locale.t('gamble.roulette.cashout', { amount: r.pot }), 'green');
    }
    this.roulette = null;
    this.save.save(state);
    this.refreshHud();
    this.closeCasino();
    return { pot: r.pot };
  }

  closeCasino() {
    this.ui.closeAllOverlays();
    this.world.setPaused(false);
    this.audio?.setScene?.('house');
    this.refreshHud();
  }

  // ── Interaction routing ──────────────────────────────────────────────────

  interact(id) {
    if (!this.state) return;
    if (this.state.phase === 'work') {
      if (id === 'docs') this.toggleDocuments();
      if (id === 'rules') this.openRules();
      if (id === 'radio') {
        this.audio?.radio?.();
        this.ui.toast(this.locale.t('news.' + (1 + Math.floor(Math.random() * 6))), 'neutral');
      }
      if (id === 'monitor') {
        this.ui.toast(this.locale.t('hud.remaining', { n: this.state.queue.length - this.state.travelerIndex }), 'neutral');
      }
      if (id === 'door') {
        if (this.shiftEnded || this.state.shiftOver) this.finishShift();
        else this.ui.toast(this.locale.t('prompt.doorLocked'), 'amber');
      }
      return;
    }
    if (this.state.phase === 'home') {
      if (id === 'timmy') this.talkTimmy();
      if (id === 'homeDoor') {
        this.ui.toast(this.locale.t('home.door.locked'), 'amber');
        this.audio?.error?.();
        return;
      }
      if (id === 'fridge') {
        this.ui.toast(
          this.state.fed
            ? this.locale.t('home.food.already')
            : this.state.money >= FOOD_COST
              ? this.locale.t('home.fridgeEmpty')
              : this.locale.t('home.noFood'),
          'neutral'
        );
        if (this.state.money >= FOOD_COST) this.feedTimmy();
      }
      if (id === 'medicine') {
        this.ui.toast(this.locale.t('home.medicineCabinet'), 'neutral');
        this.schedule(() => this.giveMedicine(), 500);
      }
      if (id === 'phone') this.openPhone();
      if (id === 'tv') this.watchTv();
      if (id === 'console') this.playConsole();
      if (id === 'bed' || id === 'sleep') this.sleepWarning();
      if (id === 'photo') this.ui.toast(this.locale.t('home.photoText'), 'neutral');
      if (id === 'window') this.ui.toast(this.locale.t('home.windowText'), 'neutral');
      if (id === 'shelf') this.ui.toast(this.locale.t('home.shelfText'), 'neutral');
      if (id === 'clock') this.ui.toast(this.locale.t('home.time'), 'neutral');
      if (id.startsWith('sell:')) this.sellItem(id.slice(5));
    }
  }

  openPhone() {
    this.world.setPaused(true);
    this.audio?.phone?.();
    this.ui.showPhone({
      state: this.state,
      onLoan: () => this.takeLoan(),
      onSlots: () => this.openSlots(),
      onRoulette: () => this.openRoulette(),
      onBlackMarket: () => this.blackMarket(),
      onPayDebt: () => this.payDebt(),
      onClose: () => this.closeHomeOverlay()
    });
  }

  watchTv() {
    this.ui.showDialogue({
      title: this.locale.t('home.tv.title'),
      text: `${this.locale.t('home.tv.text')}\n\n${this.locale.t('home.tv.news')}`,
      speaker: this.locale.t('home.tv.title'),
      onClose: () => this.closeHomeOverlay()
    });
    this.world.setPaused(true);
    this.audio?.phone?.();
  }

  playConsole() {
    const state = this.state;
    if (state.soldItems.includes('console') || state.soldItems.includes('tablet')) {
      this.ui.toast(this.locale.t('timmy.noToy'), 'red');
      return;
    }
    state.timmyMood = clamp(state.timmyMood + 4, 0, 100);
    state.relation = clamp(state.relation + 2, 0, 100);
    this.ui.toast(this.locale.t('timmy.played'), 'green');
    this.audio?.coin?.();
    this.save.save(state);
    this.refreshHud();
  }

  // ── Settings / pause ─────────────────────────────────────────────────────

  pause() {
    if (!this.state || this.paused) return;
    this.paused = true;
    this._pauseOpenedAt = performance.now();
    this.world.setPaused(true);
    this.ui.setPointerHint?.(false);
    this.ui.showPause();
  }

  resume() {
    this.paused = false;
    this.ui.closeAllOverlays();
    this.world.setPaused(false);
    if (this.state?.phase === 'work' || this.state?.phase === 'home') {
      this.world.requestLock?.();
    }
    this.refreshPointerHint();
    this.refreshHud();
  }

  refreshPointerHint() {
    if (!this.ui) return;
    const active = this.state && (this.state.phase === 'work' || this.state.phase === 'home');
    const visible = Boolean(
      active &&
        !this.paused &&
        !this.ui.isOverlayOpen() &&
        !this.world.isLocked &&
        this.ui.settings?.lookMode !== 'drag'
    );
    this.ui.setPointerHint(visible);
  }

  applySettings(partial) {
    const settings = { ...this.ui.settings, ...partial };
    this.ui.settings = settings;
    this.save.saveSettings(settings);
    this.audio?.applySettings?.(settings);
    this.world.setLookSettings?.(settings);
    this.world.setQuality?.(settings.quality);
    this.world.setFov?.(settings.fov);
    this.world.setGrain?.(settings.grain !== false);
    this.world.setReducedMotion?.(Boolean(settings.reducedMotion));
    if (partial.lang && partial.lang !== this.locale.lang) {
      this.locale.setLanguage(partial.lang);
      document.documentElement.lang = partial.lang;
      this.ui.onLanguageChanged();
    }
    this.refreshHud();
    this.refreshPointerHint();
  }

  deleteSave() {
    this.save.clear();
    this.ui.toast(this.locale.t('menu.deleted'), 'neutral');
    // Refresh title so "Continuar" disappears immediately.
    if (!this.state) this.backToTitle();
  }

  // ── Ending ───────────────────────────────────────────────────────────────

  overallAccuracy() {
    if (!this.state?.totals || this.state.totals.processed === 0) return 0;
    return Math.round((this.state.totals.correct / this.state.totals.processed) * 100);
  }

  showEnding(endingId) {
    if (!this.state) return;
    this.clearScheduled();
    this.state.phase = 'ending';
    this.state.endingId = endingId;
    this.awaitingDecision = false;
    this.docsOpen = false;
    this.ui.closeAllOverlays();
    this.ui.clearTraveler();
    this.ui.setDecisionEnabled(false);
    this.world.setPaused(true);
    this.audio?.setScene?.('menu');
    this.audio?.heartbeat?.();
    this.endingShown = true;
    this.save.save(this.state);
    const accuracy = this.overallAccuracy();
    const score = endingScore(this.state, accuracy);
    const previous = this.save.loadEndings?.()?.[endingId];
    const isNewEnding = !previous;
    const isBest = !previous || score > (Number(previous.score) || 0);
    this.save.recordEnding?.(endingId, score);
    this.ui.showEnding({
      state: this.state,
      endingId,
      accuracy,
      score,
      isNewEnding,
      isBest,
      onRestart: () => {
        this.state = null;
        this.newGame();
      },
      onTitle: () => this.backToTitle()
    });
    this.ui.hideHud();
  }

  refreshHud() {
    if (!this.state) return;
    const now = performance.now();
    if (now - this.lastHudRefresh < 250) return;
    this.lastHudRefresh = now;
    this.ui.updateHud(this.state, this.currentTraveler, {
      alert: this.alertLevel,
      alertName: this.alertName(),
      shiftEnded: this.shiftEnded,
      dayTotal: travelersForDay(this.state.day)
    });
  }
}

export { QUARANTINE_COST, EARLY_FAIL };
