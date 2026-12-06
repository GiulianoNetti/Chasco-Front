import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { applyLookDelta, resolveLookSettings } from './lookMath.js';

const EYE_HEIGHT = 1.62;
const DRAG_GAIN = 1.35;
/** Ignore the first mouse events after lock acquisition: browsers can emit a
 * large synthetic delta that would snap the camera. */
const LOCK_SETTLE_MS = 90;

export class PlayerController {
  constructor({ camera, canvas, audio, locale }) {
    this.camera = camera;
    this.canvas = canvas;
    this.audio = audio;
    this.locale = locale;
    this.position = new THREE.Vector3(0, EYE_HEIGHT, 0.6);
    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();
    this.enabled = false;
    this.locked = false;
    this.colliders = [];
    this.bounds = { x0: -2, x1: 2, z0: -1, z1: 2 };
    this.surface = 'tile';
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 2.9;
    this.currentTarget = null;
    this.walkDistance = 0;
    this.lastStepAt = 0;
    this.bob = 0;
    this.shakeAmount = 0;
    this.interactables = [];
    this.onTargetChange = null;
    this.onInteract = null;
    this.onPauseRequest = null;
    this.onLockChange = null;
    this.onLockError = null;
    this.lookMode = 'lock';
    this.look = { sensitivityX: 1, sensitivityY: 1, invertY: false };
    this.dragLook = false;
    this.dragMoved = 0;
    this.lastX = 0;
    this.lastY = 0;
    this._suppressUnlockPause = false;
    this._ignoreLookUntil = 0;
    this._bind();
  }

  setLookSettings(settings = {}) {
    this.look = resolveLookSettings(settings);
    this.lookMode = settings.lookMode === 'drag' ? 'drag' : 'lock';
    if (this.lookMode === 'lock') {
      this.dragLook = false;
    } else if (this.locked) {
      this.releaseLock();
    }
  }

  /** Backwards-compatible helper used by older call sites. */
  setSensitivity(value) {
    const sensitivity = clamp(Number(value) || 1, 0.2, 2.2);
    this.setLookSettings({ ...this.look, sensitivityX: sensitivity, sensitivityY: sensitivity });
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    if (this.reducedMotion) {
      this.shakeAmount = 0;
      this.bob = 0;
    }
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE' && this.currentTarget) {
        e.preventDefault();
        this.onInteract?.(this.currentTarget);
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    this.canvas.addEventListener('click', () => {
      if (!this.enabled) return;
      this.audio?.init?.();
      if (this.lookMode === 'lock' && !this.locked) this.requestLock();
    });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) {
        this._ignoreLookUntil = performance.now() + LOCK_SETTLE_MS;
      }
      this.onLockChange?.(this.locked);
      if (wasLocked && !this.locked) {
        const suppressed = this._suppressUnlockPause;
        this._suppressUnlockPause = false;
        if (!suppressed && this.enabled) this.onPauseRequest?.();
      }
    });

    document.addEventListener('pointerlockerror', () => {
      this._suppressUnlockPause = false;
      this.onLockError?.();
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        if (performance.now() < this._ignoreLookUntil) return;
        this._applyLook(e.movementX, e.movementY, 1);
      } else if (this.lookMode === 'drag' && this.dragLook) {
        this.dragMoved += Math.abs(e.movementX) + Math.abs(e.movementY);
        this._applyLook(e.movementX, e.movementY, DRAG_GAIN);
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.locked || this.lookMode !== 'drag' || e.button !== 0) return;
      this.dragLook = true;
      this.dragMoved = 0;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => {
      this.dragLook = false;
    });
  }

  _applyLook(deltaX, deltaY, gain) {
    const next = applyLookDelta(this.yaw, this.pitch, deltaX, deltaY, this.look, gain);
    this.yaw = next.yaw;
    this.pitch = next.pitch;
  }

  requestLock() {
    if (!this.enabled || this.lookMode !== 'lock') return;
    if (document.pointerLockElement === this.canvas) return;
    if (!this.canvas.requestPointerLock) return;
    try {
      const promise = this.canvas.requestPointerLock();
      if (promise?.catch) promise.catch(() => {});
    } catch {
      /* Pointer lock can be unavailable in iframes; the hint keeps the player informed. */
    }
  }

  releaseLock() {
    if (document.pointerLockElement !== this.canvas) return;
    this._suppressUnlockPause = true;
    try {
      document.exitPointerLock();
    } catch {
      /* ignore */
    }
  }

  setScene({ spawn, yaw = 0, pitch = 0, colliders = [], bounds, surface = 'wood', interactables = [] }) {
    this.position.copy(spawn);
    this.position.y = EYE_HEIGHT;
    this.yaw = yaw;
    this.pitch = pitch;
    this.colliders = colliders;
    this.bounds = bounds;
    this.surface = surface;
    this.interactables = interactables;
    this.currentTarget = null;
    this.onTargetChange?.(null);
    this.walkDistance = 0;
    this.bob = 0;
    this.updateCamera(0);
  }

  setInteractables(list) {
    this.interactables = list;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.releaseLock();
      this.keys.clear();
      this.dragLook = false;
    }
  }

  shake(amount = 0.1) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  _resolveAxis(axis, amount) {
    if (!amount) return;
    const next = this.position.clone();
    next[axis] += amount;
    const r = 0.27;
    for (const c of this.colliders) {
      if (
        next.x > c.x0 - r &&
        next.x < c.x1 + r &&
        next.z > c.z0 - r &&
        next.z < c.z1 + r
      ) {
        return;
      }
    }
    this.position[axis] = next[axis];
  }

  update(dt) {
    if (!this.enabled) {
      this.updateCamera(dt, true);
      return;
    }
    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3.1 : 2.15;

    if (this.keys.has('ArrowLeft')) this.yaw += 1.7 * dt * this.look.sensitivityX;
    if (this.keys.has('ArrowRight')) this.yaw -= 1.7 * dt * this.look.sensitivityX;

    const length = Math.hypot(forward, strafe);
    if (length > 0) {
      const inv = 1 / length;
      const dx =
        (-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe) *
        inv *
        speed *
        dt;
      const dz =
        (-Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe) *
        inv *
        speed *
        dt;
      this._resolveAxis('x', dx);
      this._resolveAxis('z', dz);
      this.position.x = clamp(this.position.x, this.bounds.x0, this.bounds.x1);
      this.position.z = clamp(this.position.z, this.bounds.z0, this.bounds.z1);
      const moved = Math.hypot(dx, dz);
      this.walkDistance += moved;
      this.bob += moved * 5.5;
      if (this.walkDistance - this.lastStepAt > 0.7) {
        this.lastStepAt = this.walkDistance;
        this.audio?.footstep?.(this.surface);
      }
    } else {
      this.bob += dt * 1.2;
    }

    const lookActive = this.locked || (this.lookMode === 'drag' && this.dragLook);
    if (lookActive) {
      this._updateTarget();
    } else if (this.currentTarget) {
      this.currentTarget = null;
      this.onTargetChange?.(null);
    }
    this.updateCamera(dt);
  }

  _updateTarget() {
    if (!this.interactables.length) return;
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const visible = this.interactables.filter((o) => {
      let obj = o;
      while (obj) {
        if (!obj.visible) return false;
        obj = obj.parent;
      }
      return true;
    });
    const hits = this.raycaster.intersectObjects(visible, true);
    let target = null;
    if (hits.length) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.interact) obj = obj.parent;
      if (obj?.userData?.interact) {
        target = { ...obj.userData.interact, object: obj, distance: hits[0].distance };
      }
    }
    const prev = this.currentTarget?.id;
    this.currentTarget = target;
    if (target?.id !== prev) this.onTargetChange?.(target);
    if (target) {
      this.raycaster.far = 2.9;
    }
  }

  updateCamera(dt, idle = false) {
    let bobY = 0;
    let bobX = 0;
    if (!this.reducedMotion && !idle && this.enabled) {
      const moving = this.keys.has('KeyW') || this.keys.has('KeyS') || this.keys.has('KeyA') || this.keys.has('KeyD');
      if (moving) {
        bobY = Math.sin(this.bob * 2) * 0.013;
        bobX = Math.cos(this.bob) * 0.008;
      } else {
        bobY = Math.sin(this.bob * 0.7) * 0.003;
      }
    }
    if (!this.reducedMotion && this.shakeAmount > 0.0001) {
      bobY += (Math.random() - 0.5) * this.shakeAmount;
      bobX += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 0.5);
    }
    this.camera.position.set(
      this.position.x + bobX,
      this.position.y + bobY,
      this.position.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  get isLooking() {
    return this.locked || (this.lookMode === 'drag' && this.dragLook);
  }
}
