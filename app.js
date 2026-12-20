import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Copy for each section (facts from parts.json, written in Korean for the page)
const INFO = {
  crank: { k: '손잡이', t: '크랭크', d: '날 축에 끼우는 손잡이입니다. 팔이 두 번 꺾여 있어 컵을 쥔 손과 부딪히지 않습니다.', b: '긴 팔 덕분에 적은 힘으로 돌아갑니다. 손잡이를 잡고 옆으로 끌면 실제로 돌아갑니다.', m: '헤어라인 스틸 · 오일 마감 호두나무 · 황동' },
  drive: { k: '기어 구동부', t: '보이는 기어', d: '손잡이의 회전을 기어 두 쌍이 날 축까지 전합니다. 옆 다이얼은 손잡이가 돈 각도를 보여 줍니다.', b: '돌리는 동안 기어가 맞물려 도는 모습이 그대로 보입니다. 다이얼 눈금 한 칸은 10분의 1바퀴입니다.', m: '황동 기어(모듈 1mm) · 스틸 축' },
  frame: { k: '프레임', t: '열린 프레임', d: '판 세 장과 기둥 네 개로 된 뼈대입니다. 위아래에서 축을 받칩니다.', b: '축이 흔들리지 않아 갈린 가루 굵기가 고르게 나옵니다. 막힌 곳이 없어 청소가 쉽습니다.', m: '헤어라인 스틸 · 황동 보스' },
  base: { k: '분쇄부', t: '날과 굵기 조절', d: '바깥 날과 원뿔 날 사이에서 원두가 갈립니다. 아래 링을 돌려 굵기를 바꿉니다.', b: '에스프레소용 고운 가루부터 핸드드립용 굵은 가루까지 링 하나로 맞춥니다.', m: '황동 링 · 스틸 하우징 · 다크 스틸 날' },
  cup: { k: '받는 컵', t: '유리 컵', d: '간 커피가 떨어지는 컵입니다. 분쇄부 아래에 돌려 끼웁니다.', b: '유리라 얼마나 갈렸는지 바로 보입니다. 돌려 빼면 그대로 드리퍼에 붓습니다.', m: '스모크 유리 · 황동 띠' },
};

const wrap = document.getElementById('wrap');
const canvas = document.getElementById('c');
const phone = matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 819px)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const manifest = await fetch('model/manifest.json').then((r) => r.json());
const ORDER = manifest.sections_in_order;           // bottom -> top
buildLists();

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  showFallback();
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;

const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(0.4, 0.8, 0.6); scene.add(key);
const rim = new THREE.DirectionalLight(0xbfd4ff, 1.4); rim.position.set(-0.6, 0.5, -0.7); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x9aa4b0, 0x101214, 0.35));

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 0.2; controls.maxDistance = 2.0;
controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.6;
controls.addEventListener('start', () => { controls.autoRotate = false; });
canvas.style.touchAction = 'pan-y';          // on phones a vertical swipe still scrolls the page

const weak = (navigator.hardwareConcurrency || 8) < 8 || (navigator.deviceMemory || 8) < 8;
const fileName = (phone || weak) ? 'light.glb' : 'heavy.glb';   // phones and small GPUs get the 70k-triangle file
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await new Promise((res, rej) => loader.load('model/' + fileName, res,
  (ev) => { if (ev.total) document.getElementById('bar').style.width = (100 * ev.loaded / ev.total) + '%'; }, rej))
  .catch((e) => { showFallback(); throw e; });
document.getElementById('loading').hidden = true;

const model = gltf.scene;
scene.add(model);
const root = model.getObjectByName(manifest.root) || model;
const sections = ORDER.map((n) => root.getObjectByName(n));

// rest pose and stacking offsets (strictly end to end along up, gap 8% of each height)
model.updateMatrixWorld(true);
const rest = sections.map((s) => s.position.clone());
const boxes = sections.map((s) => new THREE.Box3().setFromObject(s));
const whole = new THREE.Box3().setFromObject(root);
const size = whole.getSize(new THREE.Vector3());
const center = whole.getCenter(new THREE.Vector3());
const GAP = 0.014;                 // the same clear gap between every pair of sections
const lift = [];
let top = -Infinity, acc = 0;
boxes.forEach((b, i) => {
  const need = i === 0 ? 0 : Math.max(0, (top + GAP) - (b.min.y + acc));
  acc += need;
  lift.push(acc);
  top = b.max.y + acc;
});
const explodedH = top - whole.min.y;

// the drive train really turns: every part of the model carries its own colour id (_partcolor), so the merged
// meshes can be split here by part and hung on the shaft they belong to.
// Teeth: A 24 -> B 12, C 12 -> D 24, so the countershafts turn at -2x and the burr at 1x the crank. Dial 1:1 (mitre gears).
const UP = new THREE.Vector3(0, 1, 0), DIAL = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
const spinners = [];
function splitBy(sectionName, rule) {
  const sec = sections[ORDER.indexOf(sectionName)];
  const meshes = []; sec.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const mesh of meshes) {
    const geo = mesh.geometry, pos = geo.attributes.position, pc = geo.attributes._partcolor, ix = geo.index;
    if (!pc || !ix) continue;
    const parts = new Map(), p = new THREE.Vector3();
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), id = pc.getX(a).toFixed(2) + pc.getY(a).toFixed(2) + pc.getZ(a).toFixed(2);
      let e = parts.get(id); if (!e) parts.set(id, e = { idx: [], box: new THREE.Box3() });
      for (let k = 0; k < 3; k++) { const j = ix.getX(i + k); e.idx.push(j); e.box.expandByPoint(p.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld)); }
    }
    const groups = new Map();
    for (const e of parts.values()) {
      const r = rule(e.box); const key = r ? r.key : 'still';
      if (!groups.has(key)) groups.set(key, { r, idx: [] });
      const g = groups.get(key); for (const j of e.idx) g.idx.push(j);
    }
    const inv = sec.matrixWorld.clone().invert();
    for (const { r, idx } of groups.values()) {
      if (!r) { mesh.geometry = geo.clone(); mesh.geometry.setIndex(idx); continue; }
      const g2 = new THREE.BufferGeometry(); for (const n in geo.attributes) g2.setAttribute(n, geo.attributes[n]); g2.setIndex(idx);
      const pivot = new THREE.Group(); pivot.position.copy(r.at).applyMatrix4(inv); sec.add(pivot);
      const m = new THREE.Mesh(g2, mesh.material); m.name = mesh.name + '_' + r.key;
      m.matrixAutoUpdate = false;
      m.matrix.copy(new THREE.Matrix4().makeTranslation(-pivot.position.x, -pivot.position.y, -pivot.position.z)).multiply(inv).multiply(mesh.matrixWorld);
      pivot.add(m); spinners.push({ node: pivot, axis: r.axis, ratio: r.ratio });
    }
    if (!groups.has('still')) mesh.visible = false, mesh.removeFromParent();
  }
}
{
  const O = new THREE.Vector3(), c = new THREE.Vector3();
  splitBy('drive', (b) => {
    b.getCenter(c); const r = Math.hypot(c.x, c.z);
    if (r < 0.002) return { key: 'centre', axis: UP, ratio: 1, at: O };
    if (c.x * c.z < 0) return { key: c.x > 0 ? 'counterA' : 'counterB', axis: UP, ratio: -2, at: new THREE.Vector3(Math.sign(c.x) * 0.018 * Math.SQRT1_2, 0, Math.sign(c.z) * 0.018 * Math.SQRT1_2) };
    if (b.max.y > 0.175) return null;                                     // the dial's bracket stays still
    return { key: 'dial', axis: DIAL, ratio: -1, at: new THREE.Vector3(0, 0.1605, 0) };
  });
  splitBy('crank', () => ({ key: 'crank', axis: UP, ratio: 1, at: O }));
  splitBy('base', (b) => (b.min.y > 0.0785 && b.max.y > 0.0955 && b.max.x - b.min.x < 0.025) ? { key: 'burr', axis: UP, ratio: 1, at: O } : null);
}
let turn = 0, turnTo = 0, turning = false, turnHeld = false;

// ground coffee in the cup, so the glass reads as glass (added on the page, not in the model)
{
  const cup = sections[ORDER.indexOf('cup')];
  const cb = boxes[ORDER.indexOf('cup')];
  const grounds = new THREE.MeshStandardMaterial({ color: 0x2b1b12, roughness: 0.97, metalness: 0 });
  const r = 0.0222, y0 = cb.min.y + 0.0105;
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 48), grounds); bed.position.set(0, y0 + 0.006, 0);
  const heap = new THREE.Mesh(new THREE.ConeGeometry(r, 0.011, 48), grounds); heap.position.set(0, y0 + 0.0175, 0);
  for (const m of [bed, heap]) { const wp = m.position.clone(); cup.worldToLocal(wp); m.position.copy(wp); m.name = 'grounds'; m.userData.extra = true; cup.add(m); }
}
// floor: a soft contact shadow and a pool of light under the grinder
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.85)'); grd.addColorStop(0.18, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.5, 'rgba(0,0,0,0.12)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 2.2, size.x * 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, whole.min.y + 0.0005, 0); scene.add(shadow);
  const c2 = document.createElement('canvas'); c2.width = c2.height = 256;
  const g2 = c2.getContext('2d'); const p2 = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
  p2.addColorStop(0, 'rgba(201,162,90,0.16)'); p2.addColorStop(1, 'rgba(201,162,90,0)');
  g2.fillStyle = p2; g2.fillRect(0, 0, 256, 256);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, whole.min.y, 0); scene.add(pool);
}

// view modes
const sectionOf = (o) => { let n = o; while (n && !ORDER.includes(n.name)) n = n.parent; return n?.name; };
const colors = { cup: '#6d8596', base: '#c9a25a', frame: '#b7bdc4', drive: '#c4793d', crank: '#7b5a43' };
const flat = Object.fromEntries(ORDER.map((s) => [s, new THREE.MeshStandardMaterial({ color: colors[s], roughness: 0.55, metalness: 0.1, vertexColors: true })]));
const clay = new THREE.MeshStandardMaterial({ color: 0xc9d4e0, roughness: 0.85, metalness: 0, vertexColors: true });
// glass does not survive the bake (transmission): give it a smoked see-through material here
const glass = new THREE.MeshPhysicalMaterial({ color: 0x6b5644, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.32, envMapIntensity: 1.6, clearcoat: 1, depthWrite: false });
const glassNames = [];
model.traverse((o) => {
  if (!o.isMesh) return;
  const nm = (o.name + ' ' + (o.material?.name || '')).toLowerCase();
  if (nm.includes('glass')) { o.material = glass; o.renderOrder = 2; glassNames.push(o.name); }
  o.userData.realMat = o.material;
});
console.log('[grinder] glass meshes:', glassNames.join(', ') || 'none');
function setView(v) {
  model.traverse((o) => { if (o.isMesh && !o.userData.extra) o.material = v === 'metal' ? o.userData.realMat : v === 'section' ? flat[sectionOf(o)] : clay; });
  wrap.style.background = v === 'blueprint' ? '#0a1424' : '';
  document.getElementById('legend').hidden = v !== 'section';
  applySelection();
}
let selected = null;
function applySelection() {
  model.traverse((o) => {
    if (!o.isMesh) return;
    const base = o.material.userData.isDim ? o.material.userData.src : o.material;
    const dim = selected && sectionOf(o) !== selected;
    if (dim) { if (!base.userData.dim) { const d = base.clone(); d.transparent = true; d.opacity = 0.07; d.depthWrite = false; d.userData = { isDim: true, src: base }; base.userData.dim = d; } o.material = base.userData.dim; }
    else o.material = base;
  });
}
for (const v of ['section', 'blueprint', 'metal']) { setView(v); renderer.compile(scene, camera); }

// labels
const labelBox = document.getElementById('labels');
const labels = ORDER.map((n) => { const el = document.createElement('div'); el.className = 'lbl'; el.textContent = INFO[n].k; labelBox.appendChild(el); return el; });

// explode state
let spread = 0, target = 0;
const btn = document.getElementById('btnExplode');
const slider = document.getElementById('spread');
btn.addEventListener('click', () => { target = target > 0.5 ? 0 : 1; slider.value = target * 100; syncBtn(); });
slider.addEventListener('input', () => { target = slider.value / 100; syncBtn(); });
function syncBtn() { btn.textContent = target > 0.5 ? '조립하기' : '분해하기'; btn.setAttribute('aria-pressed', String(target > 0.5)); }
document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.seg button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  setView(b.dataset.view);
}));

// turning the crank: take hold of it and pull, or press the button
const btnTurn = document.getElementById('btnTurn');
function setTurning(on) { turning = on; btnTurn.textContent = on ? '멈추기' : '손잡이 돌리기'; btnTurn.setAttribute('aria-pressed', String(on)); }
btnTurn.addEventListener('click', () => setTurning(!turning));
document.getElementById('gearGo').addEventListener('click', () => { selected = null; applySelection(); document.getElementById('card').hidden = true; gearView = true; target = 0; slider.value = 0; syncBtn(); setTurning(true); });
const grabRay = new THREE.Raycaster(), grabPt = new THREE.Vector2(), grabPlane = new THREE.Plane(), grabHit = new THREE.Vector3();
let grabAngle = null;
let gearView = false;                         // close-up on the gears, until the visitor does something else
btn.addEventListener('click', () => { gearView = false; }); slider.addEventListener('input', () => { gearView = false; });
btnTurn.addEventListener('click', () => { gearView = false; });
const crankSec = sections[ORDER.indexOf('crank')];
function aim(e) { const r = canvas.getBoundingClientRect(); grabPt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); grabRay.setFromCamera(grabPt, camera); }
function angleAt() { return grabRay.ray.intersectPlane(grabPlane, grabHit) ? Math.atan2(-grabHit.z, grabHit.x) : null; }
canvas.addEventListener('pointerdown', (e) => {
  aim(e); const hit = grabRay.intersectObject(root, true)[0];
  if (!hit || sectionOf(hit.object) !== 'crank') return;
  grabPlane.setFromNormalAndCoplanarPoint(UP, hit.point); grabAngle = angleAt();
  if (grabAngle === null) return;
  turnHeld = true; setTurning(false); controls.enabled = false; controls.autoRotate = false;
  canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing';
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (!turnHeld) { if (e.pointerType === 'mouse' && !e.buttons) { aim(e); const h = grabRay.intersectObject(crankSec, true)[0]; canvas.style.cursor = h ? 'pointer' : ''; } return; }
  aim(e); const a = angleAt(); if (a === null) return;
  let d = a - grabAngle; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  grabAngle = a; turnTo += THREE.MathUtils.clamp(d, -0.5, 0.5);
});
const letGo = () => { if (!turnHeld) return; turnHeld = false; controls.enabled = true; canvas.style.cursor = ''; };
canvas.addEventListener('pointerup', letGo); canvas.addEventListener('pointercancel', letGo);

// click a section (not a drag)
const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObject(root, true)[0];
  if (hit) { showCard(sectionOf(hit.object)); return; }
  if (selected) { selected = null; applySelection(); document.getElementById('card').hidden = true; }
  // thin parts (rods, shafts) are hard to hit: fall back to the section whose screen box holds the pointer
  let best = null, bestArea = Infinity;
  sections.forEach((s) => {
    const b = new THREE.Box3().setFromObject(s); const pts = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z).project(camera));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const area = (x1 - x0) * (y1 - y0);
    if (ptr.x >= x0 && ptr.x <= x1 && ptr.y >= y0 && ptr.y <= y1 && area < bestArea) { best = s.name; bestArea = area; }
  });
  if (best) showCard(best);
});
function showCard(n) {
  if (!n) return;
  const i = INFO[n];
  document.getElementById('cardK').textContent = i.k;
  document.getElementById('cardT').textContent = i.t;
  document.getElementById('cardD').textContent = i.d;
  document.getElementById('cardB').textContent = i.b;
  document.getElementById('cardM').textContent = i.m;
  document.getElementById('card').hidden = false;
  selected = n; gearView = false; applySelection();
}
document.getElementById('cardClose').addEventListener('click', () => { selected = null; applySelection(); document.getElementById('card').hidden = true; });

// camera fit: assembled ~60%, exploded ~85% of the stage height
function fit() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
const fitDist = (hgt) => (hgt / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 0.74;
camera.position.set(center.x + 0.55, center.y + 0.18, center.z + 0.55).normalize().multiplyScalar(fitDist(size.y));
controls.target.copy(center);
fit(); addEventListener('resize', fit);

// render only when visible
let running = false;
const io = new IntersectionObserver(([e]) => { running = e.isIntersecting && !document.hidden; if (running) loop(); }, { threshold: 0 });
io.observe(wrap);
document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) loop(); });

const v = new THREE.Vector3();
const liveBox = (i) => boxes[i].clone().translate(new THREE.Vector3(0, lift[i] * spread, 0));   // rest boxes: turning parts do not shake the labels
let last = performance.now();
function loop() {
  if (!running) return;
  requestAnimationFrame(loop);
  const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  spread += (target - spread) * (reduce ? 1 : 1 - Math.exp(-dt * 5));
  sections.forEach((s, i) => { s.position.copy(rest[i]); s.position.y += lift[i] * spread; });
  if (turning) turnTo += dt * 1.5;
  turn += (turnTo - turn) * (1 - Math.exp(-dt * 14));
  for (const s of spinners) s.node.quaternion.setFromAxisAngle(s.axis, turn * s.ratio);
  // keep the whole stack centred and in frame
  const midY = center.y + (explodedH - size.y) * spread / 2;
  let ty = midY;
  if (selected) { const b = liveBox(ORDER.indexOf(selected)); ty = (b.min.y + b.max.y) / 2; }
  if (gearView) ty = 0.142;
  controls.target.y += (ty - controls.target.y) * 0.08;
  let want = fitDist(size.y + (explodedH - size.y) * spread);
  if (selected) { const b = liveBox(ORDER.indexOf(selected)); want = Math.max(fitDist(Math.max(b.max.y - b.min.y, b.max.x - b.min.x) * 2.3), 0.16); }
  if (gearView) want = fitDist(0.085);
  const d = camera.position.distanceTo(controls.target);
  if (!controls.userBusy) camera.position.sub(controls.target).multiplyScalar(1 + (want / d - 1) * 0.08).add(controls.target);
  controls.update();
  renderer.render(scene, camera);
  // labels at each section's right edge
  const r = canvas.getBoundingClientRect();
  sections.forEach((s, i) => {
    const b = liveBox(i);
    v.set(b.max.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).project(camera);
    if (s === crankSec) {                       // the arm swings: hang the label on whichever end is further right on screen
      const y = (b.min.y + b.max.y) / 2, k = new THREE.Vector3(0.095 * Math.cos(turn), y, -0.095 * Math.sin(turn)).project(camera);
      v.set(0.012, y, 0).project(camera); v.x = Math.max(v.x + 0.02, k.x + 0.02);
    }
    labels[i].style.left = ((v.x + 1) / 2 * r.width) + 'px';
    labels[i].style.top = ((1 - v.y) / 2 * r.height) + 'px';
    const onScreen = v.y > -0.92 && v.y < 0.92 && v.x < 0.85;
    labels[i].classList.toggle('show', spread > 0.6 && onScreen && (!selected || ORDER[i] === selected));
  });
}
controls.addEventListener('start', () => { controls.userBusy = true; });
controls.addEventListener('end', () => { controls.userBusy = false; });
window.__grinder = { setView, setTurning, turnTo: (a) => { turnTo = turn = a; }, spinners, showCard, camera, controls, crankSec, setTarget: (t) => { target = t; }, open: (n) => { target = 1; slider.value = 100; syncBtn(); showCard(n); }, info: () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls }) };

function showFallback() {
  document.getElementById('loading').hidden = true;
  canvas.hidden = true;
  document.getElementById('fallback').hidden = false;
  wrap.style.height = 'auto'; wrap.style.position = 'relative';
  Object.assign(document.getElementById('fallback').style, { position: 'relative', height: 'auto' });
  document.querySelector('.controls').hidden = true;
}

function buildLists() {
  const list = document.getElementById('partList');
  [...ORDER].reverse().forEach((n) => {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button"><b>${INFO[n].k}</b><span>${INFO[n].d}</span><em>3D에서 보기</em></button>`;
    li.firstChild.addEventListener('click', () => { document.getElementById('stage').scrollIntoView(); window.__grinder?.open(n); });
    list.appendChild(li);
  });
  const f = manifest.files['heavy.glb'] || manifest.files['light.glb'];
  const mn = f.bbox_min, mx = f.bbox_max;
  const mm = (a, b) => Math.round((b - a) * 1000);
  const spec = [
    ['높이', mm(mn[1], mx[1]) + ' mm'],
    ['몸통 지름', mm(mn[2], mx[2]) + ' mm'],
    ['손잡이까지 폭', mm(mn[0], mx[0]) + ' mm'],
        ['분해 단위', ORDER.length + '개'],
  ];
  document.getElementById('specList').innerHTML = spec.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('');
}
