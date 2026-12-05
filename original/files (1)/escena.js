import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* ===== Garita 3D de CHASCOMÚS FRONTERA (Three.js) ===== */
const rnd = n => Math.floor(Math.random() * n), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = .28, FRENTE = 0; // FRENTE: giro para que el modelo mire hacia +z (hacia la garita)
let renderer, scene, cam, api, canvas, gltf = null, locked = false, yaw = 0, pitch = 0, teclas = {}, cols = [], inter = [], pers = null, queue = [], papeles = [], docsPend = null, viajPend = null;
let monTex, monCtx, lampRoja, lampTecho, cartelSalida, objetivo = '', ultimoAviso = null, caminado = 0, alertaN = 1, puertaOn = false;
let composer, gradeP, lluvia, ac, master, marcas = [], saliendo = [], lastPaso = 0;
const reloj = new THREE.Clock(), pos = new THREE.Vector3(0, 1.65, 1.0), ray = new THREE.Raycaster();

/* ---------- texturas procedurales ---------- */
function tex(w, h, f, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
function grano(g, w, h, base, n, a) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = rnd(2) ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; g.fillRect(rnd(w), rnd(h), 1 + rnd(3), 1 + rnd(3)); }
}
const mat = (map, rough = .9, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0, ...extra });
const lisa = (color, rough = .7, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const letrero = (txt, w, h, fondo, color, px) => tex(w, h, (g, W, H) => { g.fillStyle = fondo; g.fillRect(0, 0, W, H); g.fillStyle = color; g.font = `bold ${px}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2); g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(4, 4, W - 8, H - 8); });

function caja(w, h, d, x, y, z, m, col = false, add = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
  if (add) scene.add(o); if (col) cols.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); return o;
}
function plano(w, h, x, y, z, m, ry = 0, rx = 0) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.receiveShadow = true; scene.add(o); return o; }

/* ---------- construcción del mundo ---------- */
function construir() {
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0d12); scene.fog = new THREE.FogExp2(0x0a0d12, .04);
  scene.add(new THREE.HemisphereLight(0xc4cfe0, 0x4a4234, 1.5)); scene.add(new THREE.AmbientLight(0x55606c, 1.1));
  const pared = mat(tex(512, 512, (g, w, h) => { grano(g, w, h, '#8a9180', 9000, .3); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(40,32,20,.07)'; g.beginPath(); g.arc(rnd(w), rnd(h), 20 + rnd(70), 0, 7); g.fill(); } g.fillStyle = 'rgba(30,40,30,.35)'; g.fillRect(0, h * .72, w, h * .28); }, [2, 1]), .95);
  const suelo = mat(tex(512, 512, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#5a5f52' : '#474c40'; g.fillRect(x * 128, y * 128, 128, 128); } grano(g, w, h, 'rgba(0,0,0,0)', 5000, .25); g.strokeStyle = '#1c1f18'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.strokeRect(0, i * 128, w, 1); g.strokeRect(i * 128, 0, 1, h); } }, [3, 2.5]), .8);
  const madera = mat(tex(512, 256, (g, w, h) => { grano(g, w, h, '#74512e', 2500, .15); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(30,15,5,${Math.random() * .3})`; g.lineWidth = 1 + rnd(2); g.beginPath(); g.moveTo(0, rnd(h)); g.lineTo(w, rnd(h)); g.stroke(); } }), .7);
  const oscuro = lisa(0x15171a, .5, .4), metal = lisa(0x59615c, .5, .55);
  // cuarto
  plano(4, 3, 0, 0, .3, suelo, 0, -Math.PI / 2); plano(4, 3, 0, 2.6, .3, lisa(0x3b3f38, 1), 0, Math.PI / 2);
  plano(4, 2.6, 0, 1.3, 1.8, pared, Math.PI); plano(3, 2.6, -2, 1.3, .3, pared, Math.PI / 2); plano(3, 2.6, 2, 1.3, .3, pared, -Math.PI / 2);
  caja(.9, 2.6, .2, -1.55, 1.3, -1.3, pared); caja(.9, 2.6, .2, 1.55, 1.3, -1.3, pared); caja(2.2, 1, .2, 0, .5, -1.3, pared); caja(2.2, .6, .2, 0, 2.3, -1.3, pared);
  caja(2.3, .05, .24, 0, 2.0, -1.3, oscuro); caja(2.3, .05, .24, 0, 1.0, -1.3, oscuro);
  const vidrio = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1), new THREE.MeshPhysicalMaterial({ color: 0x9fc0d0, transparent: true, opacity: .08, roughness: .05 })); vidrio.position.set(0, 1.5, -1.3); scene.add(vidrio);
  // escritorio
  caja(2.2, .06, .7, 0, .78, -.85, madera, true).userData.n = 'docs';
  caja(.05, .75, .65, -1.07, .375, -.85, madera); caja(.05, .75, .65, 1.07, .375, -.85, madera); caja(2.1, .5, .04, 0, .45, -1.15, oscuro); caja(.55, .55, .55, .78, .38, -.85, lisa(0x3a2a18, .8));
  // monitor con indicadores
  monCtx = document.createElement('canvas'); monCtx.width = 512; monCtx.height = 320; monTex = new THREE.CanvasTexture(monCtx); monTex.colorSpace = THREE.SRGBColorSpace; monCtx = monCtx.getContext('2d');
  caja(.2, .03, .15, -.7, .825, -.95, oscuro); caja(.04, .12, .04, -.7, .89, -.95, oscuro); caja(.54, .36, .05, -.7, 1.12, -.95, oscuro);
  plano(.48, .3, -.7, 1.12, -.923, new THREE.MeshBasicMaterial({ map: monTex })); caja(.34, .016, .11, -.7, .818, -.66, oscuro);
  const luzMon = new THREE.PointLight(0x55ff99, 1.2, 2.5, 2); luzMon.position.set(-.7, 1.1, -.6); scene.add(luzMon);
  // radio / teléfono y lámpara
  caja(.16, .1, .22, .92, .86, -.78, oscuro); const ant = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .35), metal); ant.position.set(.98, 1.1, -.85); scene.add(ant);
  caja(.12, .02, .12, .6, .82, -1.0, oscuro); caja(.02, .3, .02, .6, .97, -1.0, metal);
  const foco = new THREE.SpotLight(0xffe0a8, 11, 5, .75, .5, 1.6); foco.position.set(.6, 1.14, -.98); foco.target.position.set(.2, .8, -.65); foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); scene.add(foco, foco.target);
  // silla
  caja(.46, .06, .46, 0, .5, .05, oscuro, true); caja(.46, .5, .05, 0, .8, .27, oscuro); const pie = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .5), metal); pie.position.set(0, .25, .05); scene.add(pie);
  // archivero y estante con el reglamento
  caja(.5, 1.3, .6, 1.7, .65, .3, metal, true); for (let i = 0; i < 3; i++) caja(.46, .02, .02, 1.45, .35 + i * .4, .3, oscuro);
  caja(.3, .04, 1.2, -1.85, 1.4, -.2, madera); caja(.3, 1.4, .04, -1.85, .7, .4, madera, true);
  ['#3a5f7a', '#7a5f3a', '#4a6b3a', '#6b3a5f', '#8a7a3a'].forEach((c, i) => caja(.05, .2 + (i % 2) * .04, .16, -1.85, 1.52, -.7 + i * .09, lisa(c, .8)));
  const libro = caja(.07, .26, .2, -1.85, 1.55, -.25, lisa(0xb02020, .6, 0, { emissive: 0x660808 })); libro.userData.n = 'libro'; inter.push(libro);
  caja(.3, 1.4, .04, -1.85, .7, -.8, madera, true);
  const tablon = plano(1.1, .75, 1.99, 1.5, -.5, mat(tex(512, 340, (g, w, h) => { grano(g, w, h, '#6b5030', 3000, .2); for (let i = 0; i < 9; i++) { g.save(); g.translate(40 + (i % 4) * 120, 40 + Math.floor(i / 4) * 130); g.rotate((Math.random() - .5) * .2); g.fillStyle = '#ddd8bc'; g.fillRect(0, 0, 100, 110); g.fillStyle = '#8a2020'; g.beginPath(); g.arc(50, 8, 6, 0, 7); g.fill(); g.fillStyle = '#444'; for (let k = 0; k < 6; k++) g.fillRect(10, 28 + k * 13, 40 + rnd(40), 3); g.restore(); } })), -Math.PI / 2);
  // puerta de salida
  const puerta = caja(1, 2.1, .08, -1.1, 1.05, 1.74, lisa(0x4a331c, .8)); puerta.userData.n = 'puerta'; inter.push(puerta); caja(1.12, .06, .1, -1.1, 2.13, 1.76, oscuro); caja(.06, .06, .08, -.7, 1.0, 1.68, lisa(0xb8a050, .3, .8));
  cartelSalida = plano(.5, .16, -1.1, 2.3, 1.78, new THREE.MeshBasicMaterial({ map: letrero('SALIDA · EXIT', 256, 80, '#06210f', '#4dff8a', 34) }), Math.PI);
  // luces
  lampTecho = new THREE.PointLight(0xffdca0, 16, 10, 1.8); lampTecho.position.set(0, 2.4, .25); lampTecho.castShadow = true; lampTecho.shadow.mapSize.set(1024, 1024); scene.add(lampTecho);
  caja(.8, .05, .22, 0, 2.57, .25, new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
  lampRoja = new THREE.PointLight(0xff2020, 0, 7, 2); lampRoja.position.set(1.5, 2.4, 1.2); scene.add(lampRoja);
  // exterior: ruta, vallado, barrera, cartel, cielo
  const asf = mat(tex(512, 512, (g, w, h) => { grano(g, w, h, '#2b2b2e', 12000, .3); g.fillStyle = '#d8c25a'; for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 6, y, 12, 64); }), .95);
  plano(7, 44, 0, 0, -23.3, Object.assign(asf, {}), 0, -Math.PI / 2); asf.map.repeat.set(1, 9);
  plano(40, 44, 0, -.02, -23.3, lisa(0x16200f, 1), 0, -Math.PI / 2);
  for (let z = -2.5; z > -22; z -= 2.2) for (const x of [-3.2, 3.2]) { caja(.08, 1.6, .08, x, .8, z, metal); caja(.03, .03, 2.2, x, 1.3, z - 1.1, metal); caja(.03, .03, 2.2, x, .7, z - 1.1, metal); }
  caja(.12, 1.4, .12, -3.2, .7, -9, metal); caja(4.2, .1, .1, -1.1, 1.3, -9, lisa(0xc02020, .6)); plano(5, 1.25, 0, 3.8, -11, new THREE.MeshBasicMaterial({ map: letrero('CHASCOMÚS · FRONTERA CERRADA', 800, 200, '#14160f', '#e6b94a', 54) }));
  const flood = new THREE.SpotLight(0xcfe0ff, 140, 30, .95, .6, 1.6); flood.position.set(2.8, 5, -6); flood.target.position.set(0, 0, -3); scene.add(flood, flood.target);
  const farol = new THREE.PointLight(0xffa860, 24, 14, 1.8); farol.position.set(-2.6, 3.2, -4); scene.add(farol);
  const est = new Float32Array(1500); for (let i = 0; i < 500; i++) { const a = Math.random() * 6.28, e = .15 + Math.random() * 1.2; est.set([Math.cos(a) * 60 * Math.cos(e), 60 * Math.sin(e) + 5, Math.sin(a) * 60 * Math.cos(e) - 20], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(est, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: .25, fog: false })));
  const luna = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false })); luna.position.set(-22, 26, -50); scene.add(luna);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
  const N = 800, lp = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - .5) * 14, y = Math.random() * 9, z = -1.5 - Math.random() * 26; lp.set([x, y, z, x, y + .35, z], i * 6); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lluvia = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xa8bcd8, transparent: true, opacity: .4 })); lluvia.frustumCulled = false; scene.add(lluvia);
  const dir = new THREE.Vector3(2.8, 5, -6).sub(new THREE.Vector3(0, 0, -3)), cono = new THREE.Mesh(new THREE.ConeGeometry(2.3, dir.length(), 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  cono.position.set(1.4, 2.5, -4.5); cono.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); scene.add(cono);
  const taza = new THREE.Mesh(new THREE.CylinderGeometry(.04, .035, .09, 20), lisa(0xe8e4d8, .4)); taza.position.set(.35, .865, -.62); taza.castShadow = true; scene.add(taza);
  caja(.11, .02, .08, .62, .82, -.56, lisa(0x7a1515, .9)); [[0x1f9d4a, .75], [0xc99a1f, .83], [0xc0262b, .91]].forEach(([c, x]) => { caja(.05, .03, .05, x, .835, -.56, lisa(c, .6)); const mg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .06), oscuro); mg.position.set(x, .88, -.56); mg.castShadow = true; scene.add(mg); });
  caja(.22, .05, .16, -.15, .835, -.98, lisa(0xd8d2b4, .9)); caja(.2, .004, .14, -.15, .862, -.98, lisa(0xece6c8, .9));
  plano(.34, .34, 1.0, 2.0, -1.19, new THREE.MeshBasicMaterial({ transparent: true, map: tex(256, 256, (g, w, h) => { g.fillStyle = '#d8d4c0'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 8; g.stroke(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112); g.stroke(); } g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 60); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(175, 150); g.stroke(); }) }));
}

/* ---------- personajes GLB ---------- */
function persona(p, escala) {
  const o = clone(gltf.scene), piel = ['#d8a77a', '#b98159', '#f0c8a0', '#8d5a3b'][p.tono || 0], ropa = ['#3d5a3a', '#7a3a3a', '#3a5078', '#7a6a3a', '#5a3a78'][p.ropa || 0], pelo = ['#141414', '#3b2614', '#9c7e38', '#8a8a8a', '#5a1c10'][p.pelo || 0];
  o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material = m.material.clone(); m.material.color.set(/Joints/i.test(m.material.name) ? '#26262c' : p.sintomas ? '#8fae80' : ropa); m.material.roughness = .8; m.frustumCulled = false; } });
  const cab0 = o.getObjectByName('mixamorigHead'), cab = new THREE.Group(); if (cab0) cab0.add(cab);
  if (cab0) {
    const add = (g, c, x, y, z, ro = .7) => { const m = new THREE.Mesh(g, lisa(c, ro)); m.position.set(x, y, z); m.castShadow = true; cab.add(m); return m; };
    const cara = add(new THREE.SphereGeometry(.105, 24, 18), p.sintomas ? '#b5806a' : piel, 0, .1, .012, .6); cara.scale.set(.92, 1.08, 1);
    const cabello = add(new THREE.SphereGeometry(.112, 24, 14, 0, 6.3, 0, 1.45), pelo, 0, .115, -.008, .9); cabello.scale.set(.95, 1, 1.02);
    add(new THREE.SphereGeometry(.011, 8, 8), '#111', -.036, .115, .095); add(new THREE.SphereGeometry(.011, 8, 8), '#111', .036, .115, .095);
    add(new THREE.SphereGeometry(.014, 8, 8), piel, 0, .09, .108);
    if (p.barbijo) add(new THREE.BoxGeometry(.13, .07, .035), '#d6e4e8', 0, .062, .092, .9);
    if (p.lentes) { const a = add(new THREE.TorusGeometry(.027, .004, 6, 16), '#111', -.036, .115, .104), b = add(new THREE.TorusGeometry(.027, .004, 6, 16), '#111', .036, .115, .104); }
    if (p.gorra) { add(new THREE.CylinderGeometry(.108, .112, .05, 20), '#1a1a1e', 0, .185, 0); add(new THREE.BoxGeometry(.12, .008, .09), '#1a1a1e', 0, .168, .1); }
  }
  o.scale.setScalar(escala); scene.add(o); o.updateMatrixWorld(true);
  if (cab0) { const ws = new THREE.Vector3(); cab0.getWorldScale(ws); cab.scale.setScalar(escala / ws.x); }
  const mix = new THREE.AnimationMixer(o), acc = {}; ['walk', 'idle', 'agree', 'headShake', 'sad_pose'].forEach(n => { const c = gltf.animations.find(a => a.name === n); if (c) acc[n] = mix.clipAction(c); });
  acc.agree.setLoop(THREE.LoopOnce); acc.headShake.setLoop(THREE.LoopOnce); acc.sad_pose.setLoop(THREE.LoopOnce); [acc.agree, acc.headShake, acc.sad_pose].forEach(a => { a.clampWhenFinished = true; });
  return { o, mix, acc, actual: null };
}
function anim(x, n, d = .3) { const nu = x.acc[n]; if (!nu || x.actual === nu) return; if (x.actual) x.actual.fadeOut(d); nu.reset().fadeIn(d).play(); x.actual = nu; }
const azar = () => ({ tono: rnd(4), ropa: rnd(5), pelo: rnd(5), barbijo: rnd(2), lentes: rnd(4) === 0, gorra: rnd(5) === 0, edad: 20 + rnd(50) });
function llenarCola() {
  [[-.5, -3.4], [.5, -4.7], [-.3, -6.1]].forEach(([x, z]) => { const q = persona(azar(), .95 + Math.random() * .08); q.o.position.set(x, 0, z); q.o.rotation.y = FRENTE + (Math.random() - .5) * .6; anim(q, 'idle', 0); q.acc.idle.time = Math.random() * 3; queue.push(q); });
}
function viajero(p) {
  if (!gltf) { viajPend = p; return; }
  if (pers) { if (pers.estado === 'reacciona' || pers.estado === 'sale') { empezarSalida(pers); saliendo.push(pers); } else scene.remove(pers.o); pers = null; }
  limpiarPapeles(); const x = persona(p, .93 + (p.edad % 9) * .012); x.o.position.set(.3 + (Math.random() - .5) * .2, 0, -12); x.base = FRENTE; x.o.rotation.y = FRENTE; x.estado = 'llega'; anim(x, 'walk', 0); pers = x;
}
function empezarSalida(x) { x.estado = 'sale'; anim(x, 'walk', .4); x.o.rotation.y = x.base + Math.PI; }
function despedir(accion) { if (!pers || pers.estado === 'sale' || pers.estado === 'reacciona') return; pers.estado = 'reacciona'; pers.tr = reloj.elapsedTime; anim(pers, { permitir: 'agree', rechazar: 'headShake', cuarentena: 'sad_pose' }[accion] || 'idle', .25); }
function quitar() { if (pers) { scene.remove(pers.o); pers = null; } saliendo.forEach(x => scene.remove(x.o)); saliendo = []; limpiarPapeles(); docsPend = null; }
function limpiarPapeles() { papeles.forEach(p => scene.remove(p.m)); papeles = []; marcas.forEach(m => scene.remove(m.m)); marcas = []; }
function sello(accion, txt) {
  if (!papeles.length) return; const col = { permitir: '#25b855', rechazar: '#d62c32', cuarentena: '#d8a820' }[accion] || '#d62c32';
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.2, .075), new THREE.MeshBasicMaterial({ map: tex(256, 96, (g, w, h) => { g.strokeStyle = col; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = col; g.font = 'bold 38px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 2); }), transparent: true, opacity: .92, depthWrite: false }));
  const b = papeles[0].m; m.rotation.set(-Math.PI / 2, 0, -.25 - Math.random() * .15); m.position.set(b.position.x + .02, .8165, b.position.z + .03); scene.add(m); marcas.push({ m, t0: reloj.elapsedTime }); golpe();
}
function papel(titulo, texto, i) {
  const col = ['#2f4a6b', '#2f6b45', '#6b4a2f', '#6b2f4a'][i];
  return tex(512, 360, (g, w, h) => { grano(g, w, h, '#ddd7b8', 2500, .12); g.fillStyle = col; g.fillRect(0, 0, w, 52); g.fillStyle = '#fff'; g.font = 'bold 25px monospace'; g.fillText(titulo, 14, 35); g.fillStyle = '#1b1b14'; g.font = '25px monospace'; texto.split('\n').forEach((l, k) => g.fillText(l, 16, 92 + k * 38)); g.strokeStyle = '#6b6648'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); });
}
function crearDocs(arr, t) {
  limpiarPapeles();
  arr.forEach(([titulo, texto], i) => {
    const mp = papel(titulo, texto, i), m = new THREE.Mesh(new THREE.PlaneGeometry(.27, .19), new THREE.MeshStandardMaterial({ map: mp, emissiveMap: mp, emissive: 0xffffff, emissiveIntensity: .1, roughness: .9 }));
    m.rotation.set(-Math.PI / 2, 0, (Math.random() - .5) * .12); m.position.set(-.35 + i * .32, .812, -1.4); m.receiveShadow = true; m.userData.n = 'docs'; scene.add(m);
    papeles.push({ m, t0: t + .15 * i, zf: -.68 - Math.random() * .03 });
  });
}
function documentos(arr) { if (pers && pers.estado === 'espera') crearDocs(arr, reloj.elapsedTime); else docsPend = arr; }

/* ---------- monitor ---------- */
function monitor(d) {
  if (!monCtx) return; const g = monCtx, w = 512;
  g.fillStyle = '#031208'; g.fillRect(0, 0, w, 320); g.fillStyle = '#7dffa8'; g.font = 'bold 22px monospace'; g.fillText(d.titulo, 16, 30);
  d.filas.forEach(([n, v, inv], i) => { const y = 66 + i * 34, b = inv ? 100 - v : v; g.fillStyle = '#7dffa8'; g.font = '16px monospace'; g.fillText(n, 16, y); g.fillText(String(Math.round(v)), w - 52, y);
    g.strokeStyle = '#2c6'; g.lineWidth = 1; g.strokeRect(16, y + 6, w - 90, 10); g.fillStyle = b < 30 ? '#ff4040' : b < 55 ? '#ffd23f' : '#5dff93'; g.fillRect(17, y + 7, (w - 92) * v / 100, 8); });
  g.fillStyle = '#7dffa8'; g.font = '15px monospace'; d.extra.forEach((s, i) => g.fillText(s, 16, 256 + i * 19));
  g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < 320; y += 3) g.fillRect(0, y, w, 1); monTex.needsUpdate = true;
}

/* ---------- jugador: movimiento, colisiones y mirada ---------- */
const bloqueado = () => api.bloqueado();
function audio() {
  if (ac) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.connect(ac.destination);
    const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = n; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .35; const g = ac.createGain(); g.gain.value = .06; s.connect(f).connect(g).connect(master); s.start();
    [50, 75.3].forEach(fr => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; const og = ac.createGain(); og.gain.value = .008; const lp = ac.createBiquadFilter(); lp.frequency.value = 220; o.connect(lp).connect(og).connect(master); o.start(); }); } catch (e) { ac = null; }
}
function ruido(dur, vol, grave) { if (!ac) return; const n = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const s = ac.createBufferSource(); s.buffer = n; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = grave; const g = ac.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(master); s.start(); }
const paso = () => ruido(.12, .5, 700), golpe = () => ruido(.25, 1.2, 220);
function mover(dt) {
  if (bloqueado()) return;
  const k = c => teclas[c] ? 1 : 0, f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), s = k('KeyD') - k('KeyA');
  yaw += (k('ArrowLeft') - k('ArrowRight')) * 1.8 * dt;
  const l = Math.hypot(f, s) || 1, v = 2.2 * dt / l, ox = pos.x, oz = pos.z;
  pos.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s) * v; pos.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s) * v;
  for (const c of cols) if (pos.x > c.x0 - R && pos.x < c.x1 + R && pos.z > c.z0 - R && pos.z < c.z1 + R) {
    const dx = Math.min(pos.x - (c.x0 - R), c.x1 + R - pos.x), dz = Math.min(pos.z - (c.z0 - R), c.z1 + R - pos.z);
    if (dx < dz) pos.x += pos.x < (c.x0 + c.x1) / 2 ? -dx : dx; else pos.z += pos.z < (c.z0 + c.z1) / 2 ? -dz : dz;
  }
  pos.x = clamp(pos.x, -1.7, 1.7); pos.z = clamp(pos.z, -1.0, 1.5);
  caminado += Math.hypot(pos.x - ox, pos.z - oz);
  if (Math.floor(caminado / .62) !== lastPaso) { lastPaso = Math.floor(caminado / .62); paso(); }
}
function mirar() {
  ray.setFromCamera({ x: 0, y: 0 }, cam); const hit = ray.intersectObjects([...inter, ...papeles.map(p => p.m), scene.children.find(o => o.userData.n === 'docs')], false)[0];
  objetivo = hit && hit.distance < 2.4 ? hit.object.userData.n : '';
  const a = objetivo || (!locked && !bloqueado() && !matchMedia('(pointer:coarse)').matches ? 'click' : '');
  if (a !== ultimoAviso) { ultimoAviso = a; api.aviso(a); }
}
function animar(dt, t) {
  queue.forEach((q, i) => { q.mix.update(dt); q.o.position.y = 0; });
  papeles.forEach(p => { const k = clamp((t - p.t0) / .5, 0, 1); p.m.position.z = -1.4 + (p.zf + 1.4) * (1 - Math.pow(1 - k, 3)); p.m.visible = k > 0; });
  marcas.forEach(x => { const k = clamp((t - x.t0) / .16, 0, 1); x.m.scale.setScalar(2.4 - 1.4 * k); x.m.material.opacity = .92 * k; });
  saliendo = saliendo.filter(x => { x.mix.update(dt); x.o.position.z -= 1.2 * dt; x.o.position.x += (.9 - x.o.position.x) * Math.min(1, dt * 1.2); if (x.o.position.z < -14) { scene.remove(x.o); return false; } return true; });
  const a = lluvia.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) { let y = a.getY(i) - 14 * dt; if (y < 0) y = 9; a.setY(i, y); a.setY(i + 1, y + .35); } a.needsUpdate = true;
  if (!pers) return;
  pers.mix.update(dt);
  if (pers.estado === 'llega') { pers.o.position.z += 1.15 * dt; if (pers.o.position.z >= -1.95) { pers.o.position.z = -1.95; pers.estado = 'espera'; anim(pers, 'idle', .5); if (docsPend) { crearDocs(docsPend, t); docsPend = null; } } }
  else if (pers.estado === 'espera') pers.o.rotation.y = pers.base + Math.sin(t * .7) * .06;
  else if (pers.estado === 'reacciona') { if (t - pers.tr > 1.8) { empezarSalida(pers); saliendo.push(pers); pers = null; limpiarPapeles(); } }
}
function luces(t) {
  lampTecho.intensity = 16 * (Math.random() < .015 ? .55 : 1);
  lampRoja.intensity = alertaN >= 3 ? (3 + 3 * Math.sin(t * 3)) : 0;
  cartelSalida.material.color.setScalar(puertaOn ? .6 + .4 * Math.sin(t * 5) : .35);
}
function cuadro() {
  requestAnimationFrame(cuadro);
  if (!document.getElementById('juego').classList.contains('activa') || !cam) return;
  const dt = Math.min(reloj.getDelta(), .05), t = reloj.elapsedTime;
  mover(dt); animar(dt, t); luces(t); mirar();
  cam.position.set(pos.x, pos.y + Math.sin(caminado * 6) * .012, pos.z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); gradeP.uniforms.t.value = t % 10; if (master) master.gain.value = api.sonido() ? 1 : 0;
  composer.render();
}

/* ---------- API pública ---------- */
function iniciar(c, a) {
  if (renderer) return; api = a; canvas = c;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  cam = new THREE.PerspectiveCamera(72, 1, .05, 90); const ajustar = () => { renderer.setSize(innerWidth, innerHeight, false); if (composer) composer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
  construir(); composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, cam)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .38, .6, .86));
  gradeP = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;uniform float t;varying vec2 v;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}void main(){vec2 c=v-.5;float d=dot(c,c);vec2 o=c*d*.014;vec3 col=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b);col*=1.-d*1.25;col+=(h(v*900.)-.5)*.05;gl_FragColor=vec4(col,1.);}' });
  composer.addPass(gradeP); composer.addPass(new OutputPass()); ajustar(); addEventListener('resize', ajustar);
  const b64 = atob(window.MODELO_VIAJERO), buf = Uint8Array.from(b64, ch => ch.charCodeAt(0)).buffer;
  new GLTFLoader().parse(buf, '', g => { gltf = g; llenarCola(); if (viajPend) { viajero(viajPend); viajPend = null; } }, e => console.error('GLB', e));
  addEventListener('keydown', e => { audio(); teclas[e.code] = true; if (e.code === 'KeyE' && !bloqueado() && objetivo && objetivo !== 'click') api.interactuar(objetivo); });
  addEventListener('keyup', e => { teclas[e.code] = false; });
  canvas.addEventListener('click', () => { audio(); if (!bloqueado() && !locked) canvas.requestPointerLock && canvas.requestPointerLock(); });
  document.addEventListener('pointerlockchange', () => { const antes = locked; locked = document.pointerLockElement === canvas; if (antes && !locked && !bloqueado()) api.pausa(); });
  document.addEventListener('mousemove', e => { if (!locked) return; yaw -= e.movementX * .0022; pitch = clamp(pitch - e.movementY * .0022, -1.35, 1.35); });
  cuadro();
}
window.Escena3D = { iniciar, viajero, despedir, sello, quitar, documentos, monitor, alerta: n => { alertaN = n; }, puerta: b => { puertaOn = b; },
  capturar: () => canvas && canvas.requestPointerLock && canvas.requestPointerLock(), liberar: () => document.exitPointerLock && document.exitPointerLock(),
  prueba: (z, y, p) => { if (pers && z !== null) pers.o.position.z = z; yaw = y; pitch = p; },
  estado: () => ({ x: pos.x, z: pos.z, yaw, pers: pers && pers.estado, pz: pers && pers.o.position.z, papeles: papeles.length, gltf: !!gltf }) };
