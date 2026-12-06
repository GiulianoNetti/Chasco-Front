import * as THREE from 'three';
import { RainField } from '../Rain.js';
import { PuddleRipples } from '../PuddleRipples.js';
import { makeDocumentTexture } from '../../game/Documents.js';
import { formatDate } from '../../core/utils.js';
import { mergeStaticMeshes } from '../mergeStatic.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class BoothScene {
  constructor(world, { locale } = {}) {
    this.world = world;
    this.locale = locale;
    this.threeScene = null;
    this.audioScene = 'booth';
    this.usesPlayer = true;
    this.alertLevel = 2;
    this.day = 1;
    this.colliders = [];
    this.bounds = { x0: -1.62, x1: 1.62, z0: -0.62, z1: 1.78 };
    this.interactables = [];
    this.traveler = null;
    this.travelerState = 'none';
    this.travelerZ = -2.12;
    this.leavingTimer = 0;
    this.rain = null;
    this.flash = null;
    this.nextLightning = rand(8, 16);
    this.beacon = null;
    this.beaconLight = null;
    this.doorLight = null;
    this.doorSign = null;
    this.monitorScreen = null;
    this.calendar = null;
    this.calendarTexture = null;
    this.docTexture = null;
    this.docMesh = null;
    this.queuePeople = [];
    this.stampMeshes = [];
    this.monitorTime = 0;
    this.shiftOver = false;
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  box(w, h, d, x, y, z, mat, parent = this.threeScene, collide = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (parent) parent.add(mesh);
    if (collide) {
      this.colliders.push({
        x0: x - w / 2,
        x1: x + w / 2,
        z0: z - d / 2,
        z1: z + d / 2
      });
    }
    return mesh;
  }

  plane(w, h, x, y, z, mat, rx = 0, ry = 0, parent = this.threeScene) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  cylinder(rt, rb, h, x, y, z, mat, seg = 16, parent = this.threeScene) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  register(obj, id, labelKey) {
    obj.userData.interact = { id, labelKey };
    this.interactables.push(obj);
    return obj;
  }

  labelMat(text, opts = {}) {
    const tex = this.world.materials.label(text, opts);
    return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  }

  // ── build ────────────────────────────────────────────────────────────────

  build() {
    const scene = new THREE.Scene();
    this.threeScene = scene;
    const mats = this.world.materials;
    scene.background = new THREE.Color(0x04070a);
    scene.fog = new THREE.FogExp2(0x060a0d, 0.042);
    scene.environment = this.world.environment;
    scene.environmentIntensity = 0.28;

    scene.add(new THREE.AmbientLight(0x46505c, 0.38));
    scene.add(new THREE.HemisphereLight(0x93a7c4, 0x211c13, 0.34));

    // ── interior shell ──
    const plaster = mats.plaster('#727664');
    const panel = mats.paneling();
    const tile = mats.floorTile();
    const metal = mats.metal();
    const darkMetal = mats.metal(true);
    const wood = mats.wood();
    const darkWood = mats.wood(true);

    const floor = this.plane(4.1, 3.75, 0, 0, 0.25, tile, -Math.PI / 2);
    floor.receiveShadow = true;
    // ceiling
    const ceiling = this.plane(4.1, 3.75, 0, 2.7, 0.25, new THREE.MeshStandardMaterial({ color: 0x3c4038, roughness: 1 }), Math.PI / 2);
    ceiling.receiveShadow = true;

    // front wall segments around the window
    this.box(4.1, 1.02, 0.18, 0, 0.51, -1.62, plaster);
    this.box(4.1, 0.44, 0.18, 0, 2.48, -1.62, plaster);
    this.box(0.52, 1.24, 0.18, -1.79, 1.63, -1.62, plaster);
    this.box(0.52, 1.24, 0.18, 1.79, 1.63, -1.62, plaster);
    this.colliders.push({ x0: -2.05, x1: 2.05, z0: -1.72, z1: -1.52 });

    // window frame + glass
    this.box(3.06, 0.09, 0.2, 0, 2.25, -1.6, darkMetal);
    this.box(3.06, 0.09, 0.2, 0, 1.02, -1.6, darkMetal);
    this.box(0.09, 1.23, 0.2, -1.5, 1.63, -1.6, darkMetal);
    this.box(0.09, 1.23, 0.2, 1.5, 1.63, -1.6, darkMetal);
    this.box(0.06, 1.2, 0.12, 0, 1.64, -1.58, darkMetal);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.92, 1.16),
      new THREE.MeshPhysicalMaterial({
        color: 0x8fa4ad,
        transparent: true,
        opacity: 0.16,
        roughness: 0.12,
        metalness: 0.1,
        transmission: 0.35,
        envMapIntensity: 0.8,
        side: THREE.DoubleSide
      })
    );
    glass.position.set(0, 1.63, -1.59);
    scene.add(glass);

    // Rain and condensation on the inside of the glass. The texture scrolls
    // in update() so the window never looks like a photograph.
    const rainGlass = mats.rainGlass(0.5);
    const glassRain = this.plane(2.9, 1.14, 0, 1.63, -1.575, rainGlass.material, 0, 0);
    glassRain.renderOrder = 2;
    this.glassRain = rainGlass;

    // side walls and back wall with door opening
    this.box(0.18, 2.7, 3.75, -2.0, 1.35, 0.25, panel, scene, true);
    this.box(0.18, 2.7, 3.75, 2.0, 1.35, 0.25, panel, scene, true);
    this.colliders.push({ x0: -2.1, x1: 2.1, z0: 1.95, z1: 2.15 });
    // back wall split around a door
    this.box(1.0, 2.7, 0.18, -1.5, 1.35, 2.05, panel);
    this.box(2.6, 2.7, 0.18, 0.7, 1.35, 2.05, panel);
    this.box(1.2, 0.5, 0.18, -0.5, 2.45, 2.05, panel);
    // door
    const door = this.box(0.92, 2.12, 0.09, -0.5, 1.06, 2.0, new THREE.MeshStandardMaterial({ color: 0x4a331c, roughness: 0.75 }));
    this.register(door, 'door', 'interact.door');
    this.box(0.06, 0.06, 0.1, -0.13, 1.02, 1.94, metal);
    const exitPanel = this.plane(0.52, 0.19, -0.5, 2.32, 1.95, this.labelMat('SALIDA', {
      w: 512, h: 190, bg: '#08200f', fg: '#65e88a', font: 'bold 90px "Bebas Neue", sans-serif', sub: 'EXIT'
    }), 0, Math.PI);
    exitPanel.userData.exit = true;
    this.doorSign = exitPanel;
    this.doorLight = new THREE.PointLight(0x65e88a, 0.35, 3, 2);
    this.doorLight.position.set(-0.5, 2.25, 1.7);
    scene.add(this.doorLight);

    // ceiling lamp + light
    this.box(0.9, 0.08, 0.34, 0, 2.66, -0.15, darkMetal);
    const tube = this.box(0.78, 0.035, 0.2, 0, 2.61, -0.15, new THREE.MeshStandardMaterial({
      color: 0xfff1c9, emissive: 0xffd79a, emissiveIntensity: 3.1, roughness: 0.4
    }));
    tube.castShadow = false;
    const ceilingLight = new THREE.PointLight(0xffc684, 9, 7.5, 1.7);
    ceilingLight.position.set(0, 2.42, -0.1);
    // A cube shadow map costs six render passes. The floodlight keeps the
    // single shadow map for the exterior; the interior relies on contrast,
    // ambient and the lamp fixtures instead of a second omnidirectional pass.
    ceilingLight.castShadow = false;
    scene.add(ceilingLight);
    this.ceilingLight = ceilingLight;

    // ── desk ──
    const deskMat = darkWood;
    this.box(3.15, 0.07, 0.66, 0, 0.76, -1.1, wood);
    this.box(3.15, 0.55, 0.04, 0, 0.48, -1.41, deskMat);
    this.box(0.06, 0.74, 0.58, -1.53, 0.37, -1.1, deskMat);
    this.box(0.06, 0.74, 0.58, 1.53, 0.37, -1.1, deskMat);
    this.box(1.3, 0.42, 0.05, 0, 0.52, -0.8, deskMat);
    this.colliders.push({ x0: -1.6, x1: 1.6, z0: -1.45, z1: -0.76 });

    // desk front lip + worn kick plate
    this.box(3.1, 0.12, 0.03, 0, 0.69, -0.775, metal);

    // papers on the desk
    const docGroup = new THREE.Group();
    docGroup.position.set(0.03, 0.805, -1.06);
    scene.add(docGroup);
    const blotter = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x1e241c, roughness: 0.98 })
    );
    blotter.rotation.x = -Math.PI / 2;
    blotter.position.y = 0.002;
    docGroup.add(blotter);
    const docPaper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.27),
      new THREE.MeshStandardMaterial({ color: 0xd9d1b4, roughness: 0.92 })
    );
    docPaper.rotation.set(-Math.PI / 2, 0, 0.08);
    docPaper.position.set(-0.07, 0.012, 0.015);
    docGroup.add(docPaper);
    this.docMesh = docPaper;
    const docTop = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.27),
      new THREE.MeshStandardMaterial({ map: null, roughness: 0.9 })
    );
    docTop.rotation.set(-Math.PI / 2, 0, -0.04);
    docTop.position.set(0.02, 0.014, -0.008);
    docGroup.add(docTop);
    this.docTop = docTop;
    const folder = this.box(0.46, 0.012, 0.31, 0.04, 0.795, -1.08, new THREE.MeshStandardMaterial({ color: 0x7c6c43, roughness: 0.9 }), scene);
    this.register(docGroup, 'docs', 'interact.docs');
    this.register(folder, 'docs', 'interact.docs');

    // rulebook
    const book = this.box(0.34, 0.045, 0.26, -1.18, 0.82, -1.02, new THREE.MeshStandardMaterial({ color: 0x5a1f22, roughness: 0.8 }));
    book.rotation.y = 0.16;
    this.box(0.28, 0.008, 0.2, -1.18, 0.845, -1.02, new THREE.MeshStandardMaterial({ color: 0xd5cdb0, roughness: 0.9 }));
    this.register(book, 'rules', 'interact.rules');
    const bookLabel = this.plane(0.2, 0.06, -1.18, 0.848, -1.02, this.labelMat('REGLAMENTO', {
      w: 512, h: 150, bg: '#5a1f22', fg: '#e7ddc0', font: 'bold 46px "Bebas Neue", sans-serif'
    }), -Math.PI / 2, 0.16);
    bookLabel.rotation.z = 0.16;

    // monitor
    this.box(0.6, 0.05, 0.34, 1.02, 0.795, -1.18, darkMetal);
    this.box(0.08, 0.22, 0.08, 1.02, 0.92, -1.24, darkMetal);
    const monitorCase = this.box(0.62, 0.44, 0.07, 1.02, 1.18, -1.24, new THREE.MeshStandardMaterial({ color: 0x252a26, roughness: 0.52, metalness: 0.2 }));
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0c2019,
      emissive: 0x2ca77a,
      emissiveIntensity: 0.8,
      roughness: 0.2
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.36), screenMat);
    screen.position.set(1.02, 1.18, -1.202);
    scene.add(screen);
    this.monitorScreen = screen;
    const screenGlow = new THREE.PointLight(0x58c9a0, 1.6, 2.4, 2);
    screenGlow.position.set(1.0, 1.2, -0.95);
    scene.add(screenGlow);
    this.monitorGlow = screenGlow;
    this.register(monitorCase, 'monitor', 'interact.monitor');

    // keyboard
    this.box(0.44, 0.022, 0.15, 1.0, 0.79, -0.94, new THREE.MeshStandardMaterial({ color: 0x2e312c, roughness: 0.8 }));

    // radio
    this.box(0.36, 0.16, 0.19, -1.26, 0.87, -1.15, new THREE.MeshStandardMaterial({ color: 0x33352f, roughness: 0.7 }));
    const radioScreen = this.plane(0.18, 0.05, -1.26, 0.9, -1.052, this.labelMat('AM 710', {
      w: 512, h: 150, bg: '#0d100c', fg: '#d7a94b', font: 'bold 58px "IBM Plex Mono", monospace'
    }), 0, 0);
    radioScreen.userData.radio = true;
    this.register(radioScreen, 'radio', 'interact.radio');
    this.box(0.02, 0.1, 0.02, -1.12, 0.95, -1.16, metal);

    // thermos, mate and stamps
    this.cylinder(0.045, 0.045, 0.24, -0.55, 0.9, -1.24, new THREE.MeshStandardMaterial({ color: 0x3a4a3b, roughness: 0.5, metalness: 0.3 }), 14);
    this.cylinder(0.04, 0.052, 0.09, -0.42, 0.84, -1.2, new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.85 }), 12);
    this.cylinder(0.008, 0.008, 0.16, -0.44, 0.94, -1.19, metal, 6);
    for (let i = 0; i < 3; i++) {
      const colors = [0x8a2424, 0x37557a, 0x3d6b3a];
      const base = this.box(0.075, 0.045, 0.075, 0.55 + i * 0.1, 0.81, -0.98, new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.6 }));
      this.box(0.05, 0.09, 0.05, 0.55 + i * 0.1, 0.88, -0.98, darkWood);
      this.stampMeshes.push(base);
    }
    // claimant's documents tray
    this.box(0.4, 0.035, 0.3, 1.12, 0.8, -0.98, metal);

    // desk lamp
    this.cylinder(0.09, 0.11, 0.03, -1.36, 0.8, -0.9, darkMetal, 14);
    const lampArm = this.cylinder(0.016, 0.016, 0.4, -1.36, 1.0, -0.9, darkMetal, 8);
    lampArm.rotation.z = 0.16;
    const lampHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.13, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x30342e, roughness: 0.6, side: THREE.DoubleSide })
    );
    lampHead.position.set(-1.28, 1.19, -0.9);
    lampHead.rotation.z = -0.7;
    lampHead.castShadow = true;
    scene.add(lampHead);
    const lampInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 14),
      new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc06a, emissiveIntensity: 2.4 })
    );
    lampInner.position.set(-1.245, 1.17, -0.9);
    lampInner.rotation.y = Math.PI / 2;
    lampInner.rotation.x = 0.6;
    scene.add(lampInner);
    const deskLight = new THREE.PointLight(0xffc27a, 3.1, 2.4, 2);
    deskLight.position.set(-1.18, 1.1, -0.86);
    scene.add(deskLight);

    // chair silhouette behind the player
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x2a2c27, roughness: 0.9 });
    this.box(0.5, 0.06, 0.48, 0.1, 0.46, 0.72, chairMat);
    this.cylinder(0.03, 0.03, 0.4, 0.1, 0.24, 0.72, darkMetal, 8);
    this.box(0.44, 0.5, 0.05, 0.1, 0.74, 0.95, chairMat);

    // heater
    this.box(0.5, 0.35, 0.12, 1.55, 0.27, -0.2, new THREE.MeshStandardMaterial({ color: 0x767d70, roughness: 0.5, metalness: 0.4 }));
    const heaterFinMat = new THREE.MeshStandardMaterial({ color: 0x2e332c, roughness: 0.6 });
    for (let i = 0; i < 6; i++) {
      this.box(0.42, 0.012, 0.02, 1.55, 0.14 + i * 0.035, -0.135, heaterFinMat);
    }

    // wall details: clock, calendar, posters, map, cables
    const clockTex = mats.clockTexture(6, 40, 512);
    this.plane(0.34, 0.34, -1.94, 2.05, 0.45, new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false }), 0, Math.PI / 2);
    this.calendar = this.plane(0.36, 0.44, 1.94, 1.85, 1.2, new THREE.MeshStandardMaterial({ color: 0xd5cdb1, roughness: 0.9 }), 0, -Math.PI / 2);
    const poster1 = this.plane(0.48, 0.66, -1.94, 1.55, -0.4, new THREE.MeshStandardMaterial({ map: mats.poster('health'), roughness: 0.92 }), 0, Math.PI / 2);
    poster1.receiveShadow = true;
    const poster2 = this.plane(0.44, 0.6, 1.94, 1.5, -0.6, new THREE.MeshStandardMaterial({ map: mats.poster('rules'), roughness: 0.92 }), 0, -Math.PI / 2);
    poster2.receiveShadow = true;
    // map of the district
    const mapCanvas = document.createElement('canvas');
    mapCanvas.width = 512;
    mapCanvas.height = 384;
    const mg = mapCanvas.getContext('2d');
    mg.fillStyle = '#cfc7a6';
    mg.fillRect(0, 0, 512, 384);
    mg.strokeStyle = '#8d8565';
    mg.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      mg.beginPath();
      mg.moveTo(Math.random() * 512, Math.random() * 384);
      mg.bezierCurveTo(Math.random() * 512, Math.random() * 384, Math.random() * 512, Math.random() * 384, Math.random() * 512, Math.random() * 384);
      mg.stroke();
    }
    mg.fillStyle = '#6c8a9a';
    mg.beginPath();
    mg.ellipse(300, 250, 90, 46, 0.3, 0, 7);
    mg.fill();
    mg.fillStyle = '#8a2020';
    mg.beginPath();
    mg.arc(110, 140, 9, 0, 7);
    mg.fill();
    mg.font = 'bold 22px "IBM Plex Mono", monospace';
    mg.fillStyle = '#3a3322';
    mg.fillText('CHASCOMÚS', 300, 120);
    mg.font = '16px "IBM Plex Mono", monospace';
    mg.fillText('RUTA 2', 360, 200);
    const mapTex = new THREE.CanvasTexture(mapCanvas);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    this.plane(0.7, 0.52, 1.94, 1.9, 0.35, new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.95 }), 0, -Math.PI / 2);

    // cables under the desk
    const cableMat = new THREE.LineBasicMaterial({ color: 0x111411 });
    for (let i = 0; i < 3; i++) {
      const pts = [];
      for (let j = 0; j < 8; j++) {
        pts.push(new THREE.Vector3(1.2 - j * 0.2, 0.72 - Math.sin(j) * 0.04, -1.3 + Math.sin(j * 1.7 + i) * 0.08));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      scene.add(new THREE.Line(geo, cableMat));
    }

    // floor scuffs
    const scuffMat = new THREE.MeshBasicMaterial({ color: 0x1b1d18, transparent: true, opacity: 0.35 });
    for (let i = 0; i < 6; i++) {
      const mark = new THREE.Mesh(
        new THREE.CircleGeometry(rand(0.05, 0.16), 10),
        scuffMat
      );
      mark.rotation.x = -Math.PI / 2;
      mark.scale.y = 0.4;
      mark.position.set(rand(-1.4, 1.4), 0.001, rand(-0.4, 1.5));
      scene.add(mark);
    }

    this.buildExterior(scene);
    this.buildBeacon(scene);
    this.buildQueue(scene);

    this.rain = new RainField({ count: 700, width: 16, depth: 22, height: 9, x: 0, z: -8, speed: 15, opacity: 0.36 });
    scene.add(this.rain.mesh);

    // Dust caught in the ceiling light: a cheap, very effective mood layer.
    const dustPositions = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      dustPositions[i * 3] = rand(-1.5, 1.5);
      dustPositions[i * 3 + 1] = rand(0.35, 2.25);
      dustPositions[i * 3 + 2] = rand(-2.9, 1.4);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xd8c9a8,
        size: 0.009,
        transparent: true,
        opacity: 0.3,
        depthWrite: false
      })
    );
    scene.add(this.dust);

    this.flash = new THREE.DirectionalLight(0xcfe0ff, 0);
    this.flash.position.set(-8, 18, 6);
    scene.add(this.flash);

    this.mergeReport = mergeStaticMeshes(scene, this);

    return this;
  }

  buildExterior(scene) {
    const mats = this.world.materials;
    const asphalt = mats.asphalt();
    const road = this.plane(14, 42, 0, -0.04, -24, asphalt, -Math.PI / 2);
    road.receiveShadow = true;
    const verge = this.plane(64, 60, 0, -0.08, -22, new THREE.MeshStandardMaterial({ color: 0x14190f, roughness: 1 }), -Math.PI / 2);
    verge.receiveShadow = true;

    // puddles
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x263038, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.8, envMapIntensity: 1.3
    });
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(rand(0.3, 1.4), 20), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(rand(-5, 5), 0.002, rand(-12, -2.6));
      p.scale.y = rand(0.3, 0.9);
      scene.add(p);
    }
    this.ripples = new PuddleRipples({ count: 9, x: 4.6, zMin: -12, zMax: -2.8 });
    scene.add(this.ripples.group);

    // canopy above the window outside
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x343a34, roughness: 0.7, metalness: 0.3 });
    this.box(5.4, 0.12, 2.2, 0, 2.85, -2.45, canopyMat);
    this.box(0.12, 2.9, 0.12, -2.55, 1.45, -3.45, canopyMat);
    this.box(0.12, 2.9, 0.12, 2.55, 1.45, -3.45, canopyMat);

    // floodlight tower
    const metal = mats.metal(true);
    this.box(0.16, 7.4, 0.16, 5.2, 3.7, -7.4, metal);
    this.box(1.1, 0.12, 0.4, 4.9, 7.45, -7.4, metal);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.16, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0xcfe0ff, emissiveIntensity: 5 })
    );
    lamp.position.set(4.9, 7.36, -7.3);
    lamp.rotation.x = 0.32;
    scene.add(lamp);

    const flood = new THREE.SpotLight(0xd7e3ff, 75, 34, 0.72, 0.5, 1.4);
    flood.position.set(4.9, 7.2, -7.2);
    flood.target.position.set(0.4, 0, -2.8);
    flood.castShadow = true;
    flood.shadow.mapSize.set(1024, 1024);
    flood.shadow.camera.near = 1;
    flood.shadow.camera.far = 36;
    flood.shadow.bias = -0.0008;
    scene.add(flood, flood.target);
    this.flood = flood;

    // barrier arm
    this.box(0.2, 1.5, 0.2, 4.2, 0.75, -3.5, metal);
    const arm = this.box(4.4, 0.12, 0.12, 2.1, 1.44, -3.5, new THREE.MeshStandardMaterial({ color: 0xd2ccb6, roughness: 0.5 }));
    arm.rotation.z = -0.04;
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x9a2020, roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      this.box(0.36, 0.13, 0.13, 0.3 + i * 0.7, 1.42 - i * 0.03, -3.5, stripeMat);
    }

    // fence
    for (let z = -3; z > -19; z -= 2.4) {
      for (const x of [-4.6, 4.6]) {
        this.box(0.07, 1.8, 0.07, x, 0.9, z, metal);
        this.box(0.03, 0.03, 2.4, x, 1.55, z - 1.2, metal);
        this.box(0.03, 0.03, 2.4, x, 0.55, z - 1.2, metal);
      }
    }

    // trees, silhouettes
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x171610, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x10180f, roughness: 1 });
    for (let i = 0; i < 16; i++) {
      const x = (i % 2 ? 1 : -1) * rand(7, 18);
      const z = rand(-24, 2);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, rand(2.2, 4.4), 6), trunkMat);
      trunk.position.set(x, 1.6, z);
      scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(rand(1.1, 2.6), 9, 7), leafMat);
      crown.position.set(x, rand(3.4, 5.6), z);
      crown.scale.y = 1.5;
      scene.add(crown);
    }

    // distant lights + moon + stars
    const cityGeo = new THREE.BufferGeometry();
    const city = new Float32Array(160 * 3);
    for (let i = 0; i < 160; i++) {
      city[i * 3] = rand(-80, 80);
      city[i * 3 + 1] = rand(0.4, 7);
      city[i * 3 + 2] = rand(-90, -38);
    }
    cityGeo.setAttribute('position', new THREE.BufferAttribute(city, 3));
    scene.add(new THREE.Points(cityGeo, new THREE.PointsMaterial({ color: 0xffc277, size: 0.22, transparent: true, opacity: 0.65 })));

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.8, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false })
    );
    moon.position.set(-24, 22, -44);
    scene.add(moon);

    const starsGeo = new THREE.BufferGeometry();
    const stars = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.08 + Math.random() * 1.2;
      stars[i * 3] = Math.cos(a) * 70 * Math.cos(e);
      stars[i * 3 + 1] = 60 * Math.sin(e) + 4;
      stars[i * 3 + 2] = Math.sin(a) * 70 * Math.cos(e) - 20;
    }
    starsGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xd6e0ff, size: 0.2, fog: false, transparent: true, opacity: 0.72 })));

    // nearby signs
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.5),
      new THREE.MeshBasicMaterial({
        map: this.world.materials.label('CONTROL SANITARIO', {
          w: 1024, h: 220, bg: '#0b0f09', fg: '#d9bd5d', font: 'bold 68px "Bebas Neue", sans-serif', sub: 'RUTA 2 · KM 112'
        })
      })
    );
    sign.position.set(0.1, 3.6, -3.9);
    scene.add(sign);
  }

  buildBeacon(scene) {
    const red = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3128 })
    );
    red.position.set(0, 2.92, -2.5);
    scene.add(red);
    this.beacon = red;
    this.beaconLight = new THREE.PointLight(0xff2a22, 2.5, 10, 2);
    this.beaconLight.position.set(0, 2.75, -2.35);
    scene.add(this.beaconLight);
  }

  buildQueue(scene) {
    const factory = this.world.characterFactory;
    if (!factory?.gltf) return;
    const baseAppearance = {
      face: '#b57a55',
      hair: '#171412',
      cloth: '#2a302a',
      mask: true,
      glasses: false,
      hat: false,
      hairStyle: 1,
      height: 0.97
    };
    const spots = [
      [-1.3, -4.6, '#3b4a39'],
      [1.15, -5.5, '#3a2e2b'],
      [-0.6, -6.6, '#2e3a44']
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, z, cloth] = spots[i];
      const traveler = {
        appearance: { ...baseAppearance, cloth, face: ['#a86d49', '#c98d63', '#7c4c32'][i] },
        age: 30 + i * 7
      };
      const person = factory.createTraveler(traveler, {
        bag: i === 1,
        umbrella: i !== 1,
        umbrellaColor: ['#232a30', '#2d2a2a', '#1f2a26'][i]
      });
      const rotY = (Math.random() - 0.5) * 0.4;
      person.root.position.set(x, 0, z);
      person.root.rotation.y = rotY;
      person.home = { x, z, rotY };
      person.play('idle', 0);
      scene.add(person.root);
      this.queuePeople.push(person);
    }
  }

  // ── runtime API ──────────────────────────────────────────────────────────

  setDay(day, alertLevel = 2) {
    this.day = day;
    this.alertLevel = alertLevel;
    if (this.beaconLight) {
      const colors = [0x6fbf6a, 0xd9b34a, 0xd07a32, 0xff2a22];
      this.beaconLight.color.setHex(colors[alertLevel - 1]);
      this.beacon?.material.color.setHex(colors[alertLevel - 1]);
    }
    this.updateCalendar();
  }

  updateCalendar() {
    if (!this.calendar) return;
    if (this.calendarTexture) this.calendarTexture.dispose();
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 512;
    const g = canvas.getContext('2d');
    g.fillStyle = '#cfc6a6';
    g.fillRect(0, 0, 384, 512);
    g.fillStyle = '#8a2020';
    g.fillRect(0, 0, 384, 130);
    g.fillStyle = '#f2e9cf';
    g.font = 'bold 96px "Bebas Neue", sans-serif';
    g.textAlign = 'center';
    g.fillText(`${this.day}`, 192, 108);
    g.fillStyle = '#3a3322';
    g.font = 'bold 34px "Bebas Neue", sans-serif';
    g.fillText('MARZO 2031', 192, 180);
    g.font = '24px "IBM Plex Mono", monospace';
    g.fillText('JORNADA DE CONTROL', 192, 225);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        g.fillStyle = row * 7 + col + 8 < this.day + 10 ? '#b7ae8e' : '#c8bf9f';
        g.fillRect(26 + col * 48, 270 + row * 54, 40, 44);
      }
    }
    g.fillStyle = '#8a2020';
    g.fillRect(26 + ((this.day + 2) % 7) * 48, 270 + 54 + 54, 40, 44);
    g.fillStyle = '#3a3322';
    g.font = '18px "IBM Plex Mono", monospace';
    g.textAlign = 'left';
    g.fillText('NO OLVIDAR:', 26, 480);
    g.fillText('REVISAR TEST', 130, 480);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.calendarTexture = texture;
    this.calendar.material.map = texture;
    this.calendar.material.needsUpdate = true;
  }

  setShiftOver(over) {
    this.shiftOver = over;
    if (this.doorLight) {
      this.doorLight.color.setHex(over ? 0x65e88a : 0x65e88a);
      this.doorLight.intensity = over ? 1.4 : 0.35;
    }
    if (this.doorSign) this.doorSign.material.color.setHex(over ? 0xffffff : 0x777777);
  }

  getPlayerSetup() {
    return {
      spawn: new THREE.Vector3(0, 1.62, 1.28),
      yaw: 0,
      pitch: -0.1,
      colliders: this.colliders,
      bounds: this.bounds,
      surface: 'tile',
      interactables: this.getInteractables()
    };
  }

  getInteractables() {
    return this.interactables;
  }

  syncInteractables() {}

  setTraveler(traveler, { walkIn = true } = {}) {
    this.removeTraveler(true);
    const factory = this.world.characterFactory;
    if (!factory?.gltf) return;
    try {
      const person = factory.createTraveler(traveler, { bag: Math.random() < 0.35 });
      person.root.position.set(0.06, 0, walkIn ? -8.8 : this.travelerZ);
      person.root.rotation.y = 0;
      this.threeScene.add(person.root);
      this.traveler = person;
      this.travelerState = walkIn ? 'walking' : 'waiting';
      this.leavingTimer = 0;
      person.play(walkIn ? 'walk' : 'idle', 0);
      this.updateDocumentTexture(traveler);
      // A little rim light so the traveller reads against the rain.
      if (!this.rimLight) {
        this.rimLight = new THREE.SpotLight(0xbfd2ea, 8, 8, 0.65, 0.7, 1.5);
        this.rimLight.position.set(-2.6, 3.1, -2.1);
        this.rimLight.target.position.set(0, 1.2, -2.1);
        this.threeScene.add(this.rimLight, this.rimLight.target);
      }
      this.rimLight.intensity = 8;
    } catch (err) {
      console.error('Could not create traveller', err);
    }
  }

  updateDocumentTexture(traveler) {
    if (!this.docTop) return;
    try {
      const docs = makeDocumentTexture(
        {
          ...this.buildDocProxy(traveler),
          fields: [
            { key: 'name', label: this.locale.t('field.name'), value: traveler.name },
            { key: 'dni', label: this.locale.t('field.dni'), value: traveler.dni },
            { key: 'age', label: this.locale.t('field.age'), value: `${traveler.age}` }
          ],
          titleText: this.locale.t('doc.id.title'),
          subtitleText: this.locale.t('doc.id.subtitle'),
          fileNo: String(traveler.dni).slice(-8),
          footer: 'doc.footer.id',
          color: '#2f4a6b',
          photo: true,
          barcodeSeed: 1
        },
        this.locale,
        512,
        360
      );
      if (this.docTexture) this.docTexture.dispose();
      this.docTexture = docs;
      this.docTop.material.map = docs;
      this.docTop.material.needsUpdate = true;
    } catch (err) {
      console.warn('Document texture failed', err);
    }
  }

  buildDocProxy() {
    return {};
  }

  dismissTraveler(action) {
    if (!this.traveler) return;
    this.travelerState = 'reacting';
    this.leavingTimer = 0;
    const animation = { allow: 'agree', deny: 'headShake', quarantine: 'sad_pose' }[action] || 'idle';
    this.traveler.play(animation, 0.2);
    this.traveler.reaction = animation;
    this.traveler.reactionAt = 0;
  }

  clearTraveler() {
    this.removeTraveler(true);
  }

  removeTraveler(immediate = false) {
    const person = this.traveler;
    if (!person) return;
    this.traveler = null;
    this.travelerState = 'none';
    this.leavingTimer = 0;
    person.root.parent?.remove(person.root);
    person.dispose?.();
  }

  update(dt, t) {
    this.rain?.update(dt);
    this.ripples?.update(dt);
    if (this.glassRain) {
      this.glassRain.map.offset.y = (this.glassRain.map.offset.y + dt * 0.045) % 1;
    }
    if (this.traveler) {
      const person = this.traveler;
      person.update(dt, this.world.camera);
      if (this.travelerState === 'walking') {
        person.root.position.z += 1.35 * dt;
        if (person.root.position.z >= this.travelerZ) {
          person.root.position.z = this.travelerZ;
          this.travelerState = 'waiting';
          person.play('idle', 0.4);
        }
      } else if (this.travelerState === 'waiting') {
        person.root.rotation.y = Math.sin(t * 0.7) * 0.05;
        person.root.position.y = Math.sin(t * 1.4) * 0.006;
      } else if (this.travelerState === 'reacting') {
        this.leavingTimer += dt;
        if (this.leavingTimer > 1.9) {
          this.travelerState = 'leaving';
          this.leavingTimer = 0;
          person.root.rotation.y = Math.PI;
          person.play('walk', 0.4);
        }
      } else if (this.travelerState === 'leaving') {
        this.leavingTimer += dt;
        person.root.position.z -= 1.25 * dt;
        if (this.leavingTimer > 3.2) this.removeTraveler();
      }
    }
    for (const p of this.queuePeople) {
      p.update(dt, this.world.camera);
      if (p.home) {
        // Weight shifts and a slow glance keep the line from looking frozen.
        const phase = p.phase ?? 0;
        p.root.position.y = Math.sin(t * 1.05 + phase) * 0.004;
        p.root.rotation.y = p.home.rotY + Math.sin(t * 0.3 + phase) * 0.045;
        p.root.rotation.z = Math.sin(t * 0.62 + phase) * 0.007;
      }
    }

    if (this.beaconLight) {
      const speed = 2.4 + this.alertLevel * 0.9;
      const pulse = 0.5 + 0.5 * Math.sin(t * speed);
      this.beaconLight.intensity = 1.2 + pulse * (2 + this.alertLevel * 1.2);
      this.beacon.material.color.setScalar ? null : null;
    }
    if (this.monitorGlow) {
      const flicker = Math.random() < 0.01 ? 0.2 : 1;
      this.monitorGlow.intensity = 1.35 * flicker + Math.sin(t * 11) * 0.05;
    }
    if (this.ceilingLight) {
      const flicker = Math.random() < 0.006 ? 0.55 : 1;
      this.ceilingLight.intensity = 9 * flicker;
    }
    if (this.flood) this.flood.intensity = 75 * (0.97 + Math.sin(t * 17) * 0.02);
    if (this.dust) {
      this.dust.rotation.y = Math.sin(t * 0.055) * 0.05;
      this.dust.position.y = Math.sin(t * 0.14) * 0.035;
      this.dust.position.x = Math.sin(t * 0.09) * 0.02;
      this.dust.material.opacity = 0.24 + Math.sin(t * 0.5) * 0.05;
    }
    this.nextLightning -= dt;
    if (this.nextLightning <= 0) {
      this.nextLightning = rand(12, 26);
      this.world.flashLightning?.();
      if (this.flash) {
        this.flash.intensity = 4;
        setTimeout(() => { if (this.flash) this.flash.intensity = 0; }, 90);
        setTimeout(() => { if (this.flash) this.flash.intensity = 2; }, 170);
        setTimeout(() => { if (this.flash) this.flash.intensity = 0; }, 290);
      }
    }
    this.monitorTime += dt;
    if (this.monitorScreen && this.monitorTime > 1.4) {
      this.monitorTime = 0;
      this.monitorScreen.material.emissiveIntensity = 0.7 + Math.random() * 0.28;
    }
  }
}
