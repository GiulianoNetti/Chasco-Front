import '@fontsource/bebas-neue/latin-ext-400.css';
import '@fontsource/special-elite/latin-ext-400.css';
import '@fontsource/ibm-plex-mono/latin-ext-400.css';
import '@fontsource/ibm-plex-mono/latin-ext-600.css';
import './styles.css';

import { Locale } from './core/Locale.js';
import { SaveManager } from './core/SaveManager.js';
import { AudioManager } from './core/AudioManager.js';
import { World } from './world/World.js';
import { MenuScene } from './world/scenes/MenuScene.js';
import { Game } from './game/Game.js';
import { UI } from './ui/UI.js';

function fatal(message) {
  console.error(message);
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.remove('hidden', 'done');
    const title = loading.querySelector('.loading-title');
    const text = loading.querySelector('.loading-text');
    if (title) title.textContent = 'CHASCOMÚS FRONTERA';
    if (text) {
      text.textContent = message;
      text.classList.add('error');
    }
    const bar = loading.querySelector('.loading-bar i');
    if (bar) bar.style.width = '100%';
  }
}

async function boot() {
  const canvas = document.getElementById('world');
  if (!canvas) throw new Error('No se encontró el canvas del mundo.');

  const save = new SaveManager();
  const settings = save.loadSettings();
  const locale = new Locale(settings.lang);
  document.documentElement.lang = locale.lang;

  const audio = new AudioManager(settings);
  const ui = new UI({ locale, audio, save, settings });

  ui.showLoading(locale.t('loading.scene'));

  const world = new World(canvas, { audio, locale });

  // The GLB is loaded during world.init; the bar is intentionally smooth
  // rather than jumping from 0 to 100 between parse milestones.
  let progress = 0.06;
  const ticker = setInterval(() => {
    progress = Math.min(0.86, progress + 0.022 + Math.random() * 0.012);
    ui.setLoadingProgress(progress);
  }, 110);

  try {
    await world.init();
  } catch (err) {
    clearInterval(ticker);
    fatal(
      locale.lang === 'en'
        ? 'The 3D engine could not start. Check that WebGL is enabled and reload.'
        : 'No se pudo iniciar el motor 3D. Verificá que WebGL esté habilitado y recargá.'
    );
    throw err;
  }
  clearInterval(ticker);
  ui.setLoadingProgress(0.92);

  const menu = new MenuScene(world);
  menu.build();

  const game = new Game({ world, ui, audio, save, locale });
  game.menu = menu;

  // Title / campaign callbacks.
  ui.onNewGame = () => game.newGame();
  ui.onContinue = () => game.continueGame();
  ui.onPause = () => game.pause();
  ui.onResume = () => game.resume();
  ui.onTitle = () => game.backToTitle();
  ui.onSettingsChange = (partial) => game.applySettings(partial);
  ui.onDeleteSave = () => game.deleteSave();

  // Gameplay intent.
  ui.onDecision = (action) => game.decide(action);
  ui.onBribe = () => game.acceptBribe();
  ui.onOpenDocs = () => game.toggleDocuments();
  ui.onOpenRules = () => game.openRules();
  ui.onHomeAction = (id) => game.interact(id);
  ui.onCloseDocuments = () => game.closeDocuments();

  // Modal state drives pointer capture and world simulation.
  ui.onOverlayState = (open) => {
    if (!game.state) return;
    if (open) {
      world.releaseLock();
      world.setPaused(true);
    } else if (!game.paused) {
      world.setPaused(false);
    }
    game.refreshPointerHint?.();
  };

  // 3D interaction routing.
  world.player.onInteract = (target) => {
    audio?.ui?.();
    game.interact(target.id);
  };
  world.player.onTargetChange = (target) => ui.setTarget(target);
  world.player.onLockChange = () => game.refreshPointerHint?.();
  world.player.onPauseRequest = () => {
    if (game.state && !ui.isOverlayOpen()) game.pause();
  };

  world.setScene(menu);
  game.backToTitle();
  ui.hideLoading();
  world.start();

  // The game is intentionally inspectable: this makes local QA and browser
  // automation possible without fighting pointer lock.
  window.__world = world;
  window.__ui = ui;
}

boot().catch((err) => {
  fatal(
    document.documentElement.lang === 'en'
      ? 'The game failed to start. See the browser console for details.'
      : 'El juego no pudo iniciarse. Revisá la consola del navegador.'
  );
});
