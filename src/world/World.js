import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CharacterFactory } from './CharacterFactory.js';
import { PlayerController } from './PlayerController.js';
import { MaterialLibrary } from './Materials.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 1.05 },
    uGrain: { value: 0.035 },
    uAlert: { value: 0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAlert;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float dist = dot(centered, centered);
      vec2 offset = centered * dist * 0.012;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + offset).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - offset).b;

      // cool shadows, slightly warm highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * vec3(0.92, 0.98, 1.06), (1.0 - luma) * 0.22);
      col = mix(col, col * vec3(1.06, 1.01, 0.94), luma * 0.14);

      float vig = smoothstep(0.92, 0.28, length(centered) * uVignette);
      col *= mix(0.72, 1.0, vig);
      col += vec3(0.018, 0.008, 0.004) * (1.0 - vig);
      col.r += uAlert * 0.025;
      col.g -= uAlert * 0.01;

      float grain = (hash(uv * 1100.0) - 0.5) * uGrain;
      col += grain;
      col = max(vec3(0.0), col);
      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export class World {
  constructor(canvas, { audio, locale }) {
    this.canvas = canvas;
    this.audio = audio;
    this.locale = locale;
    this.renderer = null;
    this.camera = null;
    this.composer = null;
    this.grade = null;
    this.bloom = null;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.active = null;
    this.characterFactory = new CharacterFactory();
    this.materials = null;
    this.player = null;
    this.running = false;
    this.paused = false;
    this.lightning = 0;
    this.grainEnabled = true;
    this.reducedMotion = false;
    this._lastFrame = performance.now();
    this._fpsSamples = [];
    this._qualityReduced = false;
    this._baseVignette = 1.05;
  }

  async init() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x05070a, 1);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.05, 140);
    this.camera.rotation.order = 'YXZ';
    this.materials = new MaterialLibrary(renderer);

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();

    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(new THREE.Scene(), this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.55, 0.88);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this.player = new PlayerController({
      camera: this.camera,
      canvas: this.canvas,
      audio: this.audio,
      locale: this.locale
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    await this.characterFactory.load();
    return this;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!this.renderer) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  setScene(scene) {
    this.active = scene;
    if (!scene) return;
    const renderPass = this.composer.passes[0];
    renderPass.scene = scene.threeScene;
    renderPass.camera = this.camera;
    this.camera.fov = scene.fov ?? 68;
    this.camera.updateProjectionMatrix();
    scene.onActivate?.(this.camera);
    if (scene.usesPlayer) {
      this.player.setScene(scene.getPlayerSetup());
      this.player.setInteractables(scene.getInteractables());
      this.player.setEnabled(true);
    } else {
      this.player.setEnabled(false);
    }
    this.audio?.setScene?.(scene.audioScene || 'menu');
    this.resize();
  }

  refreshInteractables() {
    if (this.active?.getInteractables) {
      this.player.setInteractables(this.active.getInteractables());
    }
  }

  setPaused(paused) {
    this.paused = paused;
    this.player?.setEnabled(!paused && Boolean(this.active?.usesPlayer));
  }

  flashLightning() {
    this.lightning = 1;
    this.audio?.thunder?.();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this._loop();
  }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const rawDt = Math.min((now - this._lastFrame) / 1000, 0.05);
    this._lastFrame = now;
    const dt = this.paused ? Math.min(rawDt, 0.016) : rawDt;
    this.elapsed += dt;

    if (this.active) {
      this.active.update?.(dt, this.elapsed);
      if (this.active.usesPlayer) {
        this.player.update(dt);
        this.active.syncInteractables?.();
        this.player.setInteractables(this.active.getInteractables());
      } else {
        this.active.updateCamera?.(this.camera, this.elapsed, dt);
        this.player.updateCamera(dt, true);
      }
    }

    if (this.lightning > 0) {
      this.lightning = Math.max(0, this.lightning - dt * 3.5);
    }
    if (this.grade) {
      this.grade.uniforms.uTime.value = this.elapsed % 1000;
      this.grade.uniforms.uAlert.value = this.active?.alertLevel ? (this.active.alertLevel - 1) / 3 : 0;
      this.grade.uniforms.uGrain.value = this.grainEnabled
        ? this.reducedMotion
          ? 0.01
          : 0.035
        : 0;
      this.grade.uniforms.uVignette.value = this.reducedMotion ? 0.88 : this._baseVignette;
    }
    if (this.renderer) this.composer.render();

    // Adaptive resolution on very slow machines.
    this._fpsSamples.push(rawDt);
    if (this._fpsSamples.length > 120) this._fpsSamples.shift();
    if (!this._qualityReduced && this._fpsSamples.length === 120) {
      const avg = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length;
      if (avg > 0.036) {
        this._qualityReduced = true;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.2));
        this.bloom.enabled = false;
        this.resize();
      }
    }
  }

  get isLocked() {
    return this.player?.locked;
  }

  requestLock() {
    this.player?.requestLock();
  }

  releaseLock() {
    this.player?.releaseLock();
  }

  setSensitivity(value) {
    this.player?.setSensitivity(value);
  }

  setGrain(enabled) {
    this.grainEnabled = Boolean(enabled);
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    this.player?.setReducedMotion?.(this.reducedMotion);
    document.body.classList.toggle('reduced-motion', this.reducedMotion);
  }
}
