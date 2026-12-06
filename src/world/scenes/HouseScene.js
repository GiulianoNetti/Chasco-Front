import * as THREE from 'three';
import { RainField } from '../Rain.js';
import { SELLABLE_ITEMS } from '../../data/items.js';
import { mergeStaticMeshes } from '../mergeStatic.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class HouseScene {
  constructor(world, { locale } = {}) {
    this.world = world;
    this.locale = locale;
    this.threeScene = null;
    this.audioScene = 'house';
    this.usesPlayer = true;
    this.colliders = [];
    this.bounds = { x0: -5.05, x1: 5.05, z0: -3.55, z1: 3.62 };
    this.interactables = [];
    this.itemGroups = new Map();
    this.timmy = null;
    this.timmyMood = 1;
    this.rain = null;
    this.timer = 0;
    this.tv = null;
    this.tvLight = null;
    this.clockTexture = null;
    this.night = 1;
    this.sold = [];
    this.flicker = 0;
  }

  box(w, h, d, x, y, z, mat, collide = false, cast = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.threeScene.add(mesh);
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

  plane(w, h, x, y, z, mat, rx = 0, ry = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    mesh.receiveShadow = true;
    this.threeScene.add(mesh);
    return mesh;
  }

  cylinder(rt, rb, h, x, y, z, mat, seg = 16) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.threeScene.add(mesh);
    return mesh;
  }

  register(obj, id, labelKey) {
    obj.userData.interact = { id, labelKey };
    this.interactables.push(obj);
    return obj;
  }

  registerLabel(obj, id, label) {
    obj.userData.interact = { id, label };
    this.interactables.push(obj);
    return obj;
  }

  group(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.threeScene.add(g);
    return g;
  }

  addTo(group, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  labelTexture(text, opts = {}) {
    return this.world.materials.label(text, opts);
  }

  posterTexture(kind) {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 420;
    const g = canvas.getContext('2d');
    g.fillStyle = kind === 'space' ? '#101a2b' : kind === 'robot' ? '#26221a' : '#1a2418';
    g.fillRect(0, 0, 320, 420);
    g.fillStyle = kind === 'space' ? '#e9c95a' : '#d8d2b4';
    g.font = 'bold 34px "Bebas Neue", sans-serif';
    g.textAlign = 'center';
    const title = kind === 'space' ? 'VIAJE A MARTE' : kind === 'robot' ? 'ROBOT REX' : 'LA LAGUNA';
    g.fillText(title, 160, 56);
    if (kind === 'space') {
      for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(255,255,255,${Math.random()})`;
        g.fillRect(Math.random() * 320, Math.random() * 300, 2, 2);
      }
      g.fillStyle = '#b34b2c';
      g.beginPath();
      g.arc(160, 230, 72, 0, 7);
      g.fill();
      g.fillStyle = '#d8d2b4';
      g.beginPath();
      g.arc(245, 250, 12, 0, 7);
      g.fill();
    } else if (kind === 'robot') {
      g.fillStyle = '#9aa39a';
      g.fillRect(110, 150, 100, 110);
      g.fillRect(85, 185, 20, 58);
      g.fillRect(215, 185, 20, 58);
      g.fillStyle = '#d6c060';
      g.fillRect(128, 180, 22, 16);
      g.fillRect(172, 180, 22, 16);
      g.fillStyle = '#3a3f38';
      g.fillRect(135, 228, 50, 10);
    } else {
      g.fillStyle = '#476a75';
      g.fillRect(0, 280, 320, 80);
      g.fillStyle = '#7f8f6c';
      g.fillRect(0, 300, 320, 120);
      g.fillStyle = '#d3b16a';
      g.beginPath();
      g.arc(245, 120, 32, 0, 7);
      g.fill();
      g.fillStyle = '#1c2418';
      g.fillRect(70, 240, 8, 90);
      g.beginPath();
      g.arc(74, 230, 46, 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, 380, 320, 40);
    g.fillStyle = '#e9e2c8';
    g.font = '18px "IBM Plex Mono", monospace';
    g.fillText('TIMMY · 9 AÑOS', 160, 407);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ── build ────────────────────────────────────────────────────────────────

  build() {
    const scene = new THREE.Scene();
    this.threeScene = scene;
    const mats = this.world.materials;
    scene.background = new THREE.Color(0x040608);
    scene.fog = new THREE.FogExp2(0x07090c, 0.022);
    scene.environment = this.world.environment;
    scene.environmentIntensity = 0.16;

    scene.add(new THREE.AmbientLight(0x3a3f46, 0.28));
    scene.add(new THREE.HemisphereLight(0x7c8ba3, 0x1c1712, 0.24));

    const wall = mats.wallpaper();
    const plaster = mats.plaster('#7a7060');
    const woodFloor = mats.wood(true);
    const lino = mats.lino();
    const carpet = mats.carpet();
    const wood = mats.wood();
    const darkWood = mats.wood(true);
    const metal = mats.metal();
    const darkMetal = mats.metal(true);
    const fabric = (color) => mats.fabric(color);

    // Floors: wood living, linoleum kitchen, carpet Timmy's room.
    const floorLiving = this.plane(11.2, 9.0, 0, 0, 0, woodFloor, -Math.PI / 2);
    floorLiving.receiveShadow = true;
    const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.4), lino);
    kitchenFloor.rotation.x = -Math.PI / 2;
    kitchenFloor.position.set(-3.85, 0.003, 1.7);
    kitchenFloor.receiveShadow = true;
    scene.add(kitchenFloor);
    const timmyFloor = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.4), carpet);
    timmyFloor.rotation.x = -Math.PI / 2;
    timmyFloor.position.set(2.8, 0.003, -2.2);
    timmyFloor.receiveShadow = true;
    scene.add(timmyFloor);
    const corridorRug = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), carpet);
    corridorRug.rotation.x = -Math.PI / 2;
    corridorRug.position.set(0, 0.004, 0.4);
    corridorRug.receiveShadow = true;
    scene.add(corridorRug);

    const ceiling = this.plane(11.2, 9.0, 0, 2.55, 0, new THREE.MeshStandardMaterial({ color: 0x56564c, roughness: 1 }), Math.PI / 2);
    ceiling.receiveShadow = true;

    // outer walls
    this.box(11.2, 2.55, 0.2, 0, 1.275, -4.0, plaster, true);
    this.box(11.2, 2.55, 0.2, 0, 1.275, 4.0, wall, true);
    this.box(0.2, 2.55, 8.0, -5.5, 1.275, 0, wall, true);
    this.box(0.2, 2.55, 8.0, 5.5, 1.275, 0, wall, true);

    // Front wall with door opening (door itself covers the gap)
    // It is already a solid wall visually; the door sits on its inner face.
    const frontDoor = this.box(1.12, 2.13, 0.1, 0, 1.065, 3.92, new THREE.MeshStandardMaterial({ color: 0x4e3721, roughness: 0.78 }), false);
    this.register(frontDoor, 'homeDoor', 'interact.door');
    this.box(0.04, 0.04, 0.08, 0.43, 1.02, 3.86, metal);
    this.box(0.07, 0.35, 0.07, 0.34, 2.34, 3.9, metal);
    // chain and deadbolt
    this.box(0.16, 0.03, 0.02, 0.22, 1.55, 3.85, metal);
    this.box(0.24, 0.04, 0.03, 0.28, 1.7, 3.85, darkMetal);

    // dividing wall at z = -0.5 with two doorways
    this.box(1.6, 2.55, 0.16, -4.7, 1.275, -0.5, plaster, true);
    this.box(4.7, 2.55, 0.16, -0.35, 1.275, -0.5, plaster, true);
    this.box(2.3, 2.55, 0.16, 4.35, 1.275, -0.5, plaster, true);
    // wall between the two back rooms
    this.box(0.16, 2.55, 3.5, 0.2, 1.275, -2.25, plaster, true);

    // doorway frames
    const frameMat = darkWood;
    this.box(0.08, 2.2, 0.22, -3.9, 1.1, -0.5, frameMat);
    this.box(0.08, 2.2, 0.22, -2.7, 1.1, -0.5, frameMat);
    this.box(1.28, 0.08, 0.22, -3.3, 2.16, -0.5, frameMat);
    this.box(0.08, 2.2, 0.22, 2.0, 1.1, -0.5, frameMat);
    this.box(0.08, 2.2, 0.22, 3.2, 1.1, -0.5, frameMat);
    this.box(1.28, 0.08, 0.22, 2.6, 2.16, -0.5, frameMat);

    // window on the front wall (left of door) + night outside
    this.box(1.6, 1.3, 0.08, -2.65, 1.7, 3.94, new THREE.MeshStandardMaterial({
      color: 0x1a2733, emissive: 0x243448, emissiveIntensity: 0.5, roughness: 0.3
    }), false);
    this.box(1.72, 0.08, 0.12, -2.65, 2.39, 3.91, frameMat);
    this.box(1.72, 0.08, 0.12, -2.65, 1.01, 3.91, frameMat);
    this.box(0.08, 1.42, 0.12, -3.53, 1.7, 3.91, frameMat);
    this.box(0.08, 1.42, 0.12, -1.77, 1.7, 3.91, frameMat);
    this.box(0.06, 1.38, 0.1, -2.65, 1.7, 3.91, frameMat);
    this.box(1.58, 0.06, 0.1, -2.65, 1.7, 3.91, frameMat);
    const windowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 1.26),
      new THREE.MeshBasicMaterial({
        color: 0x8fa8c0,
        transparent: true,
        opacity: 0.55,
        map: (() => {
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 256;
          const g = c.getContext('2d');
          const grad = g.createLinearGradient(0, 0, 0, 256);
          grad.addColorStop(0, '#0b1522');
          grad.addColorStop(1, '#1b2a33');
          g.fillStyle = grad;
          g.fillRect(0, 0, 256, 256);
          for (let i = 0; i < 24; i++) {
            g.fillStyle = `rgba(180,205,225,${0.04 + Math.random() * 0.08})`;
            g.fillRect(Math.random() * 256, 0, 1, 256);
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })()
      })
    );
    windowPlane.position.set(-2.65, 1.7, 3.97);
    windowPlane.rotation.y = Math.PI;
    scene.add(windowPlane);

    // Rain running down the inside of the window, matching the booth glass.
    const rainGlass = this.world.materials.rainGlass(0.4);
    const windowRain = this.plane(1.46, 1.2, -2.65, 1.7, 3.965, rainGlass.material, 0, Math.PI);
    windowRain.renderOrder = 2;
    this.windowRain = rainGlass;

    // baseboards
    for (const [x, z, w, ry] of [
      [0, -3.87, 11, 0],
      [0, 3.87, 11, 0],
      [-5.37, 0, 7.7, Math.PI / 2],
      [5.37, 0, 7.7, Math.PI / 2]
    ]) {
      const b = this.box(w, 0.12, 0.04, x, 0.06, z, darkWood, false, false);
      b.rotation.y = ry;
    }

    // ── kitchen ──
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x6f6a58, roughness: 0.8 });
    const cabinetMat = mats.wood();
    this.box(0.62, 0.9, 3.9, -5.05, 0.45, 1.6, counterMat, true);
    this.box(0.66, 0.06, 3.94, -5.05, 0.92, 1.6, new THREE.MeshStandardMaterial({ color: 0x42463d, roughness: 0.5 }));
    this.box(0.6, 0.7, 3.86, -5.09, 0.38, 1.6, cabinetMat, false);
    for (let i = 0; i < 6; i++) {
      this.box(0.02, 0.14, 0.24, -4.7, 0.42, 0.1 + i * 0.62, darkMetal, false, false);
    }
    // sink
    this.box(0.4, 0.05, 0.5, -5.03, 0.94, 0.7, new THREE.MeshStandardMaterial({ color: 0xa2a79c, roughness: 0.3, metalness: 0.6 }));
    this.cylinder(0.015, 0.015, 0.28, -5.18, 1.06, 0.7, metal, 8);
    this.cylinder(0.015, 0.015, 0.2, -5.12, 1.18, 0.7, metal, 8).rotation.z = Math.PI / 2;
    // stove
    this.box(0.6, 0.06, 0.62, -5.04, 0.95, 2.1, darkMetal);
    for (let i = 0; i < 4; i++) {
      this.cylinder(0.075, 0.075, 0.012, -5.07 + (i % 2) * 0.15, 0.985, 1.92 + Math.floor(i / 2) * 0.24, new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.6 }), 14);
    }
    // kettle
    this.cylinder(0.1, 0.12, 0.18, -5.0, 1.03, 2.45, new THREE.MeshStandardMaterial({ color: 0x8d2c25, roughness: 0.5, metalness: 0.25 }), 14);
    // upper cabinets
    this.box(0.42, 0.72, 2.8, -5.2, 1.75, 1.5, cabinetMat, false);
    for (let i = 0; i < 4; i++) {
      this.box(0.02, 0.5, 0.62, -4.98, 1.75, 0.35 + i * 0.7, darkWood, false, false);
    }
    // fridge
    const fridge = this.group(-4.95, 0, 3.45);
    this.addTo(fridge, new THREE.BoxGeometry(0.78, 1.85, 0.72), new THREE.MeshStandardMaterial({ color: 0xb9b7a8, roughness: 0.5, metalness: 0.25 }), 0, 0.93, 0);
    this.addTo(fridge, new THREE.BoxGeometry(0.74, 0.02, 0.68), darkMetal, 0, 1.22, 0.01);
    this.addTo(fridge, new THREE.BoxGeometry(0.035, 0.4, 0.035), metal, 0.31, 1.05, 0.38);
    this.addTo(fridge, new THREE.BoxGeometry(0.035, 0.35, 0.035), metal, 0.31, 1.5, 0.38);
    this.colliders.push({ x0: -5.36, x1: -4.54, z0: 3.05, z1: 3.85 });
    this.register(fridge, 'fridge', 'interact.fridge');

    // medicine cabinet on the kitchen wall
    const med = this.group(-5.24, 0, 2.85);
    this.addTo(med, new THREE.BoxGeometry(0.28, 0.52, 0.42), new THREE.MeshStandardMaterial({ color: 0xd6d0bb, roughness: 0.6 }), 0, 1.55, 0);
    this.addTo(med, new THREE.BoxGeometry(0.02, 0.4, 0.32), new THREE.MeshStandardMaterial({ color: 0x8fa4a8, roughness: 0.2, metalness: 0.15 }), 0.15, 1.55, 0);
    this.addTo(med, new THREE.BoxGeometry(0.03, 0.06, 0.02), metal, 0.17, 1.55, 0.1);
    this.register(med, 'medicine', 'interact.medicine');

    // dining table and chairs
    this.box(1.7, 0.07, 1.05, -2.2, 0.73, 1.0, wood, true);
    for (const [x, z] of [[-2.85, 0.6], [-1.55, 0.6], [-2.85, 1.4], [-1.55, 1.4]]) {
      this.box(0.07, 0.72, 0.07, x, 0.36, z, darkWood);
    }
    for (const [x, z, ry] of [[-2.2, 0.35, 0], [-2.2, 1.65, Math.PI], [-3.2, 1.0, Math.PI / 2], [-1.2, 1.0, -Math.PI / 2]]) {
      const chair = this.group(x, 0, z);
      this.addTo(chair, new THREE.BoxGeometry(0.4, 0.05, 0.4), wood, 0, 0.45, 0);
      this.addTo(chair, new THREE.BoxGeometry(0.38, 0.45, 0.05), wood, 0, 0.69, 0.19);
      for (const [dx, dz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
        this.addTo(chair, new THREE.BoxGeometry(0.04, 0.45, 0.04), darkWood, dx, 0.225, dz);
      }
      chair.rotation.y = ry;
    }
    // table props
    this.cylinder(0.035, 0.045, 0.16, -2.65, 0.84, 0.85, new THREE.MeshStandardMaterial({ color: 0x4b3520, roughness: 0.85 }), 12);
    this.cylinder(0.008, 0.008, 0.2, -2.62, 0.98, 0.83, metal, 6);
    this.box(0.3, 0.02, 0.22, -1.8, 0.775, 1.15, new THREE.MeshStandardMaterial({ color: 0x222a2e, roughness: 0.4 }), false);
    // tablet (sellable)
    const tablet = this.group(-1.8, 0.79, 1.15);
    this.addTo(tablet, new THREE.BoxGeometry(0.28, 0.016, 0.19), new THREE.MeshStandardMaterial({ color: 0x151a1e, roughness: 0.35, metalness: 0.2 }), 0, 0, 0);
    const tabletScreen = this.addTo(tablet, new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshStandardMaterial({ color: 0x2c4a5a, emissive: 0x3d6f82, emissiveIntensity: 0.7 }), 0, 0.011, 0, -Math.PI / 2, 0);
    this.registerLabel(tablet, 'sell:tablet', this.locale.t('prompt.sell', { item: this.locale.t('item.tablet') }));
    this.itemGroups.set('tablet', tablet);
    // plates and cups
    this.cylinder(0.09, 0.07, 0.015, -2.35, 0.775, 1.15, new THREE.MeshStandardMaterial({ color: 0xd7d0bb, roughness: 0.7 }), 14);
    this.cylinder(0.045, 0.04, 0.09, -2.62, 0.81, 1.2, new THREE.MeshStandardMaterial({ color: 0xd7d0bb, roughness: 0.7 }), 12);

    // ── living room ──
    // sofa
    const sofa = this.group(3.7, 0, 1.9);
    this.addTo(sofa, new THREE.BoxGeometry(2.3, 0.42, 0.9), fabric('#4b3b32'), 0, 0.25, 0);
    this.addTo(sofa, new THREE.BoxGeometry(2.3, 0.65, 0.24), fabric('#46372f'), 0, 0.72, 0.37);
    this.addTo(sofa, new THREE.BoxGeometry(0.24, 0.6, 0.9), fabric('#46372f'), -1.16, 0.55, 0);
    this.addTo(sofa, new THREE.BoxGeometry(0.24, 0.6, 0.9), fabric('#46372f'), 1.16, 0.55, 0);
    for (let i = 0; i < 3; i++) {
      this.addTo(sofa, new THREE.BoxGeometry(0.68, 0.16, 0.76), fabric(i === 1 ? '#5a4a3c' : '#534236'), -0.74 + i * 0.74, 0.48, 0);
    }
    this.addTo(sofa, new THREE.BoxGeometry(0.3, 0.44, 0.3), fabric('#3f5f6e'), 0.85, 0.62, 0.25).rotation.z = 0.2;
    this.colliders.push({ x0: 2.5, x1: 4.9, z0: 1.4, z1: 2.4 });

    // coffee table
    this.box(1.2, 0.06, 0.6, 3.7, 0.44, 0.6, darkWood);
    this.box(0.08, 0.4, 0.08, 3.2, 0.2, 0.4, darkWood);
    this.box(0.08, 0.4, 0.08, 4.2, 0.2, 0.4, darkWood);
    this.box(0.08, 0.4, 0.08, 3.2, 0.2, 0.8, darkWood);
    this.box(0.08, 0.4, 0.08, 4.2, 0.2, 0.8, darkWood);
    this.cylinder(0.04, 0.045, 0.09, 3.5, 0.51, 0.58, new THREE.MeshStandardMaterial({ color: 0xd1cbb8, roughness: 0.7 }), 12);
    // toy on coffee table
    this.box(0.1, 0.1, 0.1, 3.9, 0.51, 0.55, new THREE.MeshStandardMaterial({ color: 0xb84a3a, roughness: 0.7 }));

    // TV on the front wall side
    this.box(1.5, 0.5, 0.5, 3.7, 0.25, 3.6, darkWood);
    const tvGroup = this.group(3.7, 0.5, 3.55);
    this.addTo(tvGroup, new THREE.BoxGeometry(1.12, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x1b1d1c, roughness: 0.5 }), 0, 0.55, 0);
    const tvScreen = this.addTo(tvGroup, new THREE.PlaneGeometry(0.92, 0.52), new THREE.MeshStandardMaterial({
      color: 0x0d1b20, emissive: 0x2b5b68, emissiveIntensity: 0.45, roughness: 0.25
    }), 0, 0.55, -0.101, 0, Math.PI);
    this.tv = tvScreen;
    this.tvLight = new THREE.PointLight(0x5ca4b8, 0.8, 3.4, 2);
    this.tvLight.position.set(3.7, 1.1, 3.1);
    scene.add(this.tvLight);
    this.register(tvGroup, 'tv', 'interact.tv');
    // console under TV (sellable)
    const consoleGroup = this.group(3.4, 0.5, 3.55);
    this.addTo(consoleGroup, new THREE.BoxGeometry(0.42, 0.09, 0.3), new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.45 }), 0, 0.05, 0);
    this.addTo(consoleGroup, new THREE.BoxGeometry(0.34, 0.02, 0.22), new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.4 }), 0, 0.105, 0);
    this.addTo(consoleGroup, new THREE.BoxGeometry(0.18, 0.03, 0.08), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.4 }), 0.38, 0.04, 0.22);
    this.registerLabel(consoleGroup, 'sell:console', this.locale.t('prompt.sell', { item: this.locale.t('item.console') }));
    this.itemGroups.set('console', consoleGroup);

    // photo on the wall
    const photoTex = this.world.materials.photo();
    const photo = this.plane(0.5, 0.66, 3.7, 1.75, 3.94, new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.9 }), 0, Math.PI);
    this.box(0.58, 0.04, 0.05, 3.7, 2.11, 3.91, darkWood, false, false);
    this.box(0.58, 0.04, 0.05, 3.7, 1.39, 3.91, darkWood, false, false);
    this.register(photo, 'photo', 'interact.photo');

    // coat rack + coat (sellable)
    this.cylinder(0.03, 0.035, 1.9, 1.65, 0.95, 3.55, darkMetal, 8);
    this.box(0.5, 0.04, 0.04, 1.65, 1.82, 3.55, darkMetal);
    const coat = this.group(1.65, 1.35, 3.49);
    this.addTo(coat, new THREE.BoxGeometry(0.46, 0.78, 0.18), fabric('#4c4032'), 0, 0, 0);
    this.addTo(coat, new THREE.BoxGeometry(0.16, 0.4, 0.16), fabric('#4c4032'), -0.2, -0.1, 0.02);
    this.registerLabel(coat, 'sell:coat', this.locale.t('prompt.sell', { item: this.locale.t('item.coat') }));
    this.itemGroups.set('coat', coat);

    // bicycle (sellable)
    const bike = this.group(-1.4, 0, 3.15);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.8 });
    for (const dz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 22), wheelMat);
      wheel.position.set(0, 0.33, dz);
      wheel.rotation.y = Math.PI / 2;
      wheel.castShadow = true;
      bike.add(wheel);
      const spokes = new THREE.Mesh(new THREE.CircleGeometry(0.29, 16), new THREE.MeshStandardMaterial({ color: 0x2a2d2d, roughness: 0.7, transparent: true, opacity: 0.35 }));
      spokes.position.set(0, 0.33, dz);
      spokes.rotation.y = Math.PI / 2;
      bike.add(spokes);
    }
    this.addTo(bike, new THREE.BoxGeometry(0.05, 0.5, 0.72), new THREE.MeshStandardMaterial({ color: 0x5b3d24, roughness: 0.6 }), 0, 0.55, 0, 0.3);
    this.addTo(bike, new THREE.BoxGeometry(0.05, 0.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x5b3d24, roughness: 0.6 }), 0, 0.62, 0, 0.4);
    this.addTo(bike, new THREE.BoxGeometry(0.32, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.7 }), 0, 0.82, 0.35);
    this.addTo(bike, new THREE.BoxGeometry(0.08, 0.06, 0.04), darkMetal, 0, 0.9, -0.38);
    bike.rotation.y = 0.35;
    this.registerLabel(bike, 'sell:bicycle', this.locale.t('prompt.sell', { item: this.locale.t('item.bicycle') }));
    this.itemGroups.set('bicycle', bike);
    this.colliders.push({ x0: -1.8, x1: -1.0, z0: 2.7, z1: 3.6 });

    // guitar (sellable) leaning in the corner
    const guitar = this.group(4.65, 0, 3.15);
    this.addTo(guitar, new THREE.BoxGeometry(0.36, 0.52, 0.12), new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.5 }), 0, 0.62, 0);
    this.addTo(guitar, new THREE.BoxGeometry(0.1, 0.55, 0.08), new THREE.MeshStandardMaterial({ color: 0x5f3a1b, roughness: 0.5 }), 0, 1.12, 0);
    this.cylinder(0.09, 0.09, 0.02, 0, 0.62, 0.07, darkMetal, 16).rotation.x = Math.PI / 2;
    guitar.rotation.z = -0.15;
    this.registerLabel(guitar, 'sell:guitar', this.locale.t('prompt.sell', { item: this.locale.t('item.guitar') }));
    this.itemGroups.set('guitar', guitar);

    // phone on the wall near the door
    const phoneGroup = this.group(-1.55, 0, 3.9);
    this.addTo(phoneGroup, new THREE.BoxGeometry(0.22, 0.34, 0.12), new THREE.MeshStandardMaterial({ color: 0x2a2a26, roughness: 0.6 }), 0, 1.3, 0);
    this.addTo(phoneGroup, new THREE.BoxGeometry(0.06, 0.24, 0.05), new THREE.MeshStandardMaterial({ color: 0x1b1b18, roughness: 0.5 }), 0, 1.3, -0.08);
    this.addTo(phoneGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.6, 6), darkMetal, 0.05, 0.95, -0.05);
    this.register(phoneGroup, 'phone', 'interact.phone');

    // shelf with bills
    const shelf = this.group(-3.6, 0, 3.9);
    this.addTo(shelf, new THREE.BoxGeometry(0.8, 0.05, 0.24), darkWood, 0, 1.5, 0);
    for (let i = 0; i < 5; i++) {
      this.addTo(shelf, new THREE.BoxGeometry(0.22, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: 0xd8d0b2, roughness: 0.9 }), -0.3 + i * 0.15, 1.52, 0.02, 0, 0, (Math.random() - 0.5) * 0.2);
    }
    this.register(shelf, 'shelf', 'interact.shelf');

    // clock above the door
    const clockTex = this.world.materials.clockTexture(1, 12, 512);
    const clock = this.plane(0.3, 0.3, 0, 2.2, 3.94, new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.7 }), 0, Math.PI);
    this.register(clock, 'clock', 'interact.clock');

    // window interactable
    this.register(windowPlane, 'window', 'interact.window');

    // small lamp in living room
    this.cylinder(0.14, 0.18, 0.04, 0.1, 0.02, 3.55, darkMetal, 16);
    this.cylinder(0.02, 0.02, 1.15, 0.1, 0.58, 3.55, darkMetal, 8);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.3, 0.28, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xd9c9a2, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x8a6a32, emissiveIntensity: 0.35 })
    );
    shade.position.set(0.1, 1.2, 3.55);
    scene.add(shade);
    const lampLight = new THREE.PointLight(0xffc98d, 2.2, 4.2, 2);
    lampLight.position.set(0.1, 1.16, 3.4);
    scene.add(lampLight);

    // living ceiling light
    this.cylinder(0.24, 0.28, 0.08, 0.8, 2.48, 1.4, new THREE.MeshStandardMaterial({ color: 0xd6c7a4, emissive: 0xffd59a, emissiveIntensity: 1.4 }), 18);
    const livingLight = new THREE.PointLight(0xffc78a, 5.2, 8.5, 1.8);
    livingLight.position.set(0.8, 2.3, 1.4);
    livingLight.castShadow = true;
    livingLight.shadow.mapSize.set(512, 512);
    livingLight.shadow.bias = -0.002;
    scene.add(livingLight);
    this.livingLight = livingLight;

    // kitchen ceiling
    this.cylinder(0.16, 0.2, 0.06, -3.8, 2.48, 1.7, new THREE.MeshStandardMaterial({ color: 0xd6c7a4, emissive: 0xffca8a, emissiveIntensity: 1.1 }), 16);
    const kitchenLight = new THREE.PointLight(0xffbf7f, 3.4, 6, 1.9);
    kitchenLight.position.set(-3.8, 2.3, 1.7);
    scene.add(kitchenLight);
    this.kitchenLight = kitchenLight;

    // ── Timmy's room ──
    // bed
    const bed = this.group(3.6, 0, -3.0);
    this.addTo(bed, new THREE.BoxGeometry(1.1, 1.0, 1.9), darkWood, 0, 0.5, 0);
    this.addTo(bed, new THREE.BoxGeometry(1.04, 0.22, 1.8), new THREE.MeshStandardMaterial({ color: 0xc9c2ae, roughness: 0.95 }), 0, 0.96, 0);
    this.addTo(bed, new THREE.BoxGeometry(1.04, 0.08, 1.7), fabric('#4f6d8a'), 0, 1.09, 0);
    this.addTo(bed, new THREE.BoxGeometry(0.66, 0.12, 0.34), new THREE.MeshStandardMaterial({ color: 0xe0dac7, roughness: 1 }), 0, 1.18, -0.62);
    this.colliders.push({ x0: 3.0, x1: 4.2, z0: -3.95, z1: -2.05 });
    // headboard
    this.box(1.14, 0.8, 0.08, 3.6, 1.0, -3.9, darkWood);

    // Timmy desk, console and homework
    this.box(1.0, 0.06, 0.5, 2.3, 0.72, -2.7, wood, true);
    this.box(0.06, 0.7, 0.06, 1.85, 0.36, -2.9, darkWood);
    this.box(0.06, 0.7, 0.06, 2.75, 0.36, -2.9, darkWood);
    this.box(0.06, 0.7, 0.06, 1.85, 0.36, -2.5, darkWood);
    this.box(0.06, 0.7, 0.06, 2.75, 0.36, -2.5, darkWood);
    const timmyConsole = this.group(2.45, 0.78, -2.72);
    this.addTo(timmyConsole, new THREE.BoxGeometry(0.34, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: 0x34383a, roughness: 0.4 }), 0, 0, 0);
    this.addTo(timmyConsole, new THREE.BoxGeometry(0.28, 0.01, 0.18), new THREE.MeshStandardMaterial({ color: 0x1c2022, roughness: 0.3 }), 0, 0.036, 0);
    this.addTo(timmyConsole, new THREE.BoxGeometry(0.12, 0.02, 0.06), new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.4 }), 0.25, 0, 0.2);
    this.register(timmyConsole, 'console', 'interact.console');
    // homework
    this.box(0.3, 0.01, 0.22, 1.95, 0.76, -2.6, new THREE.MeshStandardMaterial({ color: 0xd9d1b6, roughness: 0.9 }), false, false);
    this.cylinder(0.006, 0.006, 0.16, 2.08, 0.77, -2.55, new THREE.MeshStandardMaterial({ color: 0x2a4a70, roughness: 0.6 }), 6);

    // toy box (sellable)
    const toyBox = this.group(5.0, 0, -2.3);
    this.addTo(toyBox, new THREE.BoxGeometry(0.68, 0.5, 0.48), new THREE.MeshStandardMaterial({ color: 0x3d5c7a, roughness: 0.8 }), 0, 0.25, 0);
    this.addTo(toyBox, new THREE.BoxGeometry(0.7, 0.06, 0.5), new THREE.MeshStandardMaterial({ color: 0x54789a, roughness: 0.8 }), 0, 0.52, 0);
    this.addTo(toyBox, new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.9 }), -0.12, 0.66, 0.05);
    this.addTo(toyBox, new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshStandardMaterial({ color: 0xb34a3a, roughness: 0.8 }), 0.16, 0.62, -0.05);
    this.addTo(toyBox, new THREE.ConeGeometry(0.1, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x4f8a5a, roughness: 0.9 }), 0.02, 0.65, 0.12);
    this.registerLabel(toyBox, 'sell:toys', this.locale.t('prompt.sell', { item: this.locale.t('item.toys') }));
    this.itemGroups.set('toys', toyBox);

    // shelves with toys and books
    this.box(1.9, 0.06, 0.28, 4.4, 1.55, -3.82, darkWood);
    this.box(1.9, 0.06, 0.28, 4.4, 1.12, -3.82, darkWood);
    for (let i = 0; i < 9; i++) {
      this.box(0.06, 0.24, 0.18, 3.6 + i * 0.19, 1.28, -3.8, new THREE.MeshStandardMaterial({ color: [0x8a3a3a, 0x3a5a7a, 0x4a6a3a, 0x8a7a3a][i % 4], roughness: 0.8 }), false, false);
    }
    this.addTo(this.group(4.9, 1.58, -3.8), new THREE.SphereGeometry(0.11, 12, 9), new THREE.MeshStandardMaterial({ color: 0xc9a15a, roughness: 0.9 }), 0, 0.11, 0);
    this.addTo(this.group(4.45, 1.58, -3.8), new THREE.BoxGeometry(0.2, 0.18, 0.16), new THREE.MeshStandardMaterial({ color: 0x5a7a9a, roughness: 0.8 }), 0, 0.09, 0);

    // wardrobe + clothes
    this.box(1.0, 1.95, 0.55, 0.7, 0.975, -3.6, cabinetMat, true);
    this.box(0.02, 1.8, 0.5, 0.7, 0.98, -3.31, darkWood, false, false);
    this.cylinder(0.015, 0.015, 0.16, 0.68, 1.0, -3.28, metal, 6);
    // clothes on the floor
    for (let i = 0; i < 4; i++) {
      this.box(rand(0.24, 0.44), 0.05, rand(0.2, 0.34), 1.1 + rand(0, 0.9), 0.03 + i * 0.012, -1.1 - rand(0, 1.6), new THREE.MeshStandardMaterial({ color: ['#3a4a5a', '#6a3a3a', '#4a5a3a', '#5a4a3a'][i], roughness: 0.95 }), false, false).rotation.y = Math.random() * 3;
    }
    // toy blocks on the floor
    for (let i = 0; i < 7; i++) {
      this.box(0.09, 0.09, 0.09, 1.3 + rand(0, 1.6), 0.045, -1.5 - rand(0, 1.2), new THREE.MeshStandardMaterial({ color: ['#a44a3a', '#3a5a8a', '#b39a4a', '#4a7a4a'][i % 4], roughness: 0.8 }), false, false).rotation.y = Math.random() * 3;
    }

    // posters
    for (const [x, z, ry, kind] of [[2.7, -3.94, 0, 'space'], [1.3, -3.94, 0, 'robot']]) {
      this.plane(0.6, 0.8, x, 1.7, z, new THREE.MeshStandardMaterial({ map: this.posterTexture(kind), roughness: 0.9 }), 0, ry);
    }
    this.plane(0.6, 0.8, 5.44, 1.7, -1.5, new THREE.MeshStandardMaterial({ map: this.posterTexture('lagoon'), roughness: 0.9 }), 0, -Math.PI / 2);

    // Drawings taped to the wall and the fridge: the small evidence that a
    // child lives here, not just a prop set.
    const drawing = this.world.materials.childDrawing();
    const drawingMat = new THREE.MeshStandardMaterial({ map: drawing, roughness: 0.95 });
    for (const [x, y, z, ry, w, h, rz] of [
      [4.55, 1.32, -3.93, 0, 0.4, 0.31, -0.04],
      [4.15, 1.1, -3.93, 0, 0.32, 0.25, 0.05],
      [-4.52, 1.32, 3.45, Math.PI / 2, 0.3, 0.24, 0.03]
    ]) {
      const sheet = this.plane(w, h, x, y, z, drawingMat, 0, ry);
      sheet.rotation.z = rz;
      sheet.castShadow = false;
      sheet.receiveShadow = false;
    }

    // Timmy's ceiling lamp
    this.cylinder(0.16, 0.2, 0.06, 2.9, 2.48, -2.2, new THREE.MeshStandardMaterial({ color: 0x8fa4c4, emissive: 0xb8cdf0, emissiveIntensity: 1.2 }), 16);
    const timmyLight = new THREE.PointLight(0xa8c0e0, 2.6, 5, 2);
    timmyLight.position.set(2.9, 2.3, -2.2);
    timmyLight.castShadow = true;
    timmyLight.shadow.mapSize.set(512, 512);
    scene.add(timmyLight);
    this.timmyLight = timmyLight;

    // night light near the bed
    this.cylinder(0.07, 0.09, 0.04, 4.5, 0.72, -2.0, darkMetal, 12);
    const nightBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd2a0, emissive: 0xffa860, emissiveIntensity: 1.8 })
    );
    nightBulb.position.set(4.5, 0.86, -2.0);
    scene.add(nightBulb);
    const nightLight = new THREE.PointLight(0xffa860, 1.4, 2.8, 2);
    nightLight.position.set(4.5, 0.9, -2.0);
    scene.add(nightLight);

    // ── bedroom ──
    const bedMain = this.group(-4.3, 0, -2.4);
    this.addTo(bedMain, new THREE.BoxGeometry(1.45, 0.38, 2.0), darkWood, 0, 0.32, 0);
    this.addTo(bedMain, new THREE.BoxGeometry(1.38, 0.24, 1.94), new THREE.MeshStandardMaterial({ color: 0xcfc7b2, roughness: 0.95 }), 0, 0.6, 0);
    this.addTo(bedMain, new THREE.BoxGeometry(1.38, 0.1, 1.7), fabric('#4a4a42'), 0, 0.73, 0.08);
    this.addTo(bedMain, new THREE.BoxGeometry(0.7, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0xe3ddc9, roughness: 1 }), 0, 0.82, -0.72);
    this.register(bedMain, 'bed', 'interact.bed');
    this.colliders.push({ x0: -5.05, x1: -3.55, z0: -3.45, z1: -1.35 });
    this.box(1.48, 0.85, 0.08, -4.3, 0.5, -3.44, darkWood);
    // nightstand
    this.box(0.45, 0.55, 0.42, -3.35, 0.275, -3.6, darkWood, true);
    this.cylinder(0.07, 0.1, 0.16, -3.35, 0.62, -3.65, new THREE.MeshStandardMaterial({ color: 0x4c5a4a, roughness: 0.6 }), 12);
    const bedBulb = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.16, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xd9c9a2, emissive: 0xffb870, emissiveIntensity: 0.8, side: THREE.DoubleSide })
    );
    bedBulb.position.set(-3.35, 0.77, -3.65);
    scene.add(bedBulb);
    const bedLight = new THREE.PointLight(0xffb870, 1.5, 3.4, 2);
    bedLight.position.set(-3.35, 0.8, -3.5);
    scene.add(bedLight);
    // wardrobe
    this.box(1.1, 2.0, 0.6, -5.05, 1.0, -0.9, cabinetMat, true);
    this.box(0.02, 1.9, 0.55, -4.74, 1.0, -0.9, darkWood, false, false);
    // boxes, personal items
    this.box(0.5, 0.35, 0.4, -1.0, 0.175, -3.4, new THREE.MeshStandardMaterial({ color: 0x6b5a3f, roughness: 0.95 }), false);
    this.box(0.36, 0.22, 0.3, -0.6, 0.11, -3.3, new THREE.MeshStandardMaterial({ color: 0x746044, roughness: 0.95 }), false);
    this.plane(0.55, 0.4, -0.6, 1.4, -0.42, new THREE.MeshStandardMaterial({ map: this.posterTexture('lagoon'), roughness: 0.9 }), 0, Math.PI);

    // pictures and dishes details in living room
    this.box(0.9, 0.05, 0.3, -2.6, 1.9, 3.9, darkWood, false, false);
    this.plane(0.24, 0.3, -2.85, 2.12, 3.9, new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.9 }), 0, Math.PI);
    this.plane(0.22, 0.28, -2.45, 2.1, 3.9, new THREE.MeshStandardMaterial({ map: this.posterTexture('space'), roughness: 0.9 }), 0, Math.PI);

    // scattered everyday clutter
    for (let i = 0; i < 5; i++) {
      this.cylinder(0.035, 0.04, 0.1, -2.7 + rand(0, 0.5), 0.79, 1.3 + rand(0, 0.2), new THREE.MeshStandardMaterial({ color: 0xcac2ac, roughness: 0.8 }), 10);
      this.box(0.09, 0.09, 0.09, 2.6 + rand(0, 0.8), 0.045, 0.4 + rand(0, 1.2), new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 }), false, false).rotation.y = Math.random() * 3;
    }

    // ── characters ──
    this.spawnTimmy();

    // rain visible through the front window
    this.rain = new RainField({ count: 260, width: 7, depth: 3.6, height: 4.4, x: -2.65, z: 4.7, speed: 10, opacity: 0.28 });
    scene.add(this.rain.mesh);

    // a hint of the street lamp outside
    const streetLight = new THREE.PointLight(0x9fb4d0, 2.2, 8, 2);
    streetLight.position.set(-2.65, 3.2, 5.0);
    scene.add(streetLight);

    // dust motes in the lamplight
    const dustGeo = new THREE.BufferGeometry();
    const dust = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      dust[i * 3] = rand(-4.5, 4.5);
      dust[i * 3 + 1] = rand(0.4, 2.3);
      dust[i * 3 + 2] = rand(-3, 3.5);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
    scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xd8c9a8, size: 0.012, transparent: true, opacity: 0.35, depthWrite: false })));

    this.mergeReport = mergeStaticMeshes(scene, this);

    return this;
  }

  spawnTimmy() {
    const factory = this.world.characterFactory;
    if (!factory?.gltf) return;
    try {
      const timmy = factory.createTimmy({
        face: '#d8a67c',
        hair: '#4a2e18',
        cloth: '#3f6791'
      });
      timmy.root.position.set(0.9, 0, 0.1);
      timmy.root.rotation.y = 0.1;
      this.threeScene.add(timmy.root);
      this.timmy = timmy;
      timmy.play('idle', 0);
      this.colliders.push({ x0: 0.6, x1: 1.2, z0: -0.2, z1: 0.4 });
      this.register(timmy.root, 'timmy', 'interact.timmy');
    } catch (err) {
      console.warn('Timmy could not be created', err);
    }
  }

  setNight(night) {
    this.night = night;
  }

  setTimmyState(state) {
    if (!this.timmy) return;
    const sick = state.timmyHealth < 45 || state.timmyOrganSold;
    const sad = state.timmyMood < 35 || state.relation < 30;
    const action = sick || sad ? 'sad_pose' : 'idle';
    if (this.timmy.current !== this.timmy.actions[action]) {
      this.timmy.play(action, 0.5);
    }
    if (state.timmyOrganSold) this.timmy.play('sad_pose', 0.5);
    this.timmy.root.position.y = state.timmyHealth < 30 ? 0 : 0;
  }

  refreshSold(sold = []) {
    this.sold = sold;
    for (const [id, group] of this.itemGroups) {
      group.visible = !sold.includes(id);
    }
  }

  removeItem(id) {
    const group = this.itemGroups.get(id);
    if (group) group.visible = false;
  }

  getInteractables() {
    return this.interactables.filter((obj) => {
      if (!obj.visible) return false;
      const item = obj.userData.interact;
      if (item?.id?.startsWith('sell:')) {
        const itemId = item.id.slice(5);
        if (this.sold.includes(itemId)) return false;
        const group = this.itemGroups.get(itemId);
        if (group && !group.visible) return false;
      }
      return true;
    });
  }

  getPlayerSetup() {
    return {
      spawn: new THREE.Vector3(0, 1.62, 3.05),
      yaw: 0,
      pitch: -0.06,
      colliders: this.colliders,
      bounds: this.bounds,
      surface: 'wood',
      interactables: this.getInteractables()
    };
  }

  syncInteractables() {}

  update(dt, t) {
    this.rain?.update(dt);
    if (this.windowRain) {
      this.windowRain.map.offset.y = (this.windowRain.map.offset.y + dt * 0.04) % 1;
    }
    if (this.timmy) {
      this.timmy.update(dt, this.world.camera);
      const base = this.timmy.root.position;
      if (this.timmy.current === this.timmy.actions.idle) {
        this.timmy.root.position.y = Math.sin(t * 1.1) * 0.004;
        this.timmy.root.rotation.y = 0.1 + Math.sin(t * 0.25) * 0.04;
      }
      base.y = Math.max(base.y, 0);
    }
    if (this.tv && this.tvLight) {
      this.timer += dt;
      if (this.timer > 2.2) {
        this.timer = 0;
        this.flicker = Math.random() * 0.4;
      }
      this.tvLight.intensity = 0.65 + this.flicker + Math.sin(t * 13) * 0.05;
      this.tv.material.emissiveIntensity = 0.4 + this.flicker * 0.5;
    }
    if (this.livingLight) {
      this.livingLight.intensity = 5.2 * (Math.random() < 0.004 ? 0.6 : 1);
    }
    if (this.timmyLight) {
      this.timmyLight.intensity = 2.6 * (0.97 + Math.sin(t * 9) * 0.02);
    }
  }
}
