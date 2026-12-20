// Second sample: ODA serum pump bottle, built only from the numbers on media/oda_drawing.svg.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const INFO = {
  cap:    { k: '뚜껑', t: '투명 뚜껑', d: '펌프 머리를 덮는 투명 뚜껑입니다. 칼라에 끼워 닫습니다.', b: '닫은 채로도 펌프가 보여 진열대에서 제품이 깔끔해 보이고, 가방 속에서 눌려 새지 않습니다.' },
  head:   { k: '펌프 머리', t: '누르는 부분', d: '누르면 옆 구멍으로 세럼이 나옵니다.', b: '한 번 누를 때 나오는 양이 일정해 손님이 매번 같은 양을 씁니다.' },
  collar: { k: '칼라 · 펌프', t: '골드 칼라와 펌프', d: '병 목에 돌려 잠그는 칼라와, 그 아래 스프링이 든 펌프 몸통입니다.', b: '스프링이 머리를 다시 올려 주고, 칼라의 세로 줄무늬 덕에 미끄러지지 않고 돌아갑니다.' },
  tube:   { k: '흡입 튜브', t: '빨대', d: '병 바닥 가까이까지 내려가 세럼을 빨아올립니다.', b: '바닥 가까이까지 닿아 남은 양까지 쓸 수 있습니다.' },
  bottle: { k: '병', t: '반투명 유리 병', d: '서리 낀 듯한 유리 병, 몸통 지름 32mm, 30ml.', b: '남은 양이 은은하게 비쳐 보이고, 손에 쥐기 좋은 굵기입니다.' },
};
const ORDER = ['bottle', 'tube', 'collar', 'head', 'cap'];          // bottom -> top
const wrap = document.getElementById('odaWrap');
const canvas = document.getElementById('odaC');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.8;
const key = new THREE.DirectionalLight(0xfff1dc, 2.0); key.position.set(0.4, 0.8, 0.6); scene.add(key);
const rim = new THREE.DirectionalLight(0xbfd4ff, 1.6); rim.position.set(-0.6, 0.4, -0.7); scene.add(rim);
const camera = new THREE.PerspectiveCamera(28, 1, 0.005, 5);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 0.06; controls.maxDistance = 1;
controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.8;
controls.addEventListener('start', () => { controls.autoRotate = false; });
canvas.style.touchAction = 'pan-y';

const gltf = await new GLTFLoader().loadAsync('model/oda.glb');
const root = gltf.scene; scene.add(root);
const sections = ORDER.map((n) => root.getObjectByName(n));
// transmission glass reads as nothing on a dark stage: use plain see-through materials instead
const frosted = new THREE.MeshPhysicalMaterial({ color: 0xeef2f4, roughness: 0.45, transparent: true, opacity: 0.42, clearcoat: 0.6, depthWrite: false });
const clear = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 2, depthWrite: false });
const serum = new THREE.MeshPhysicalMaterial({ color: 0xd08a2c, roughness: 0.15, transparent: true, opacity: 0.82, emissive: 0x3a1e04 });
const milky = new THREE.MeshStandardMaterial({ color: 0xdfe2e5, roughness: 0.35, transparent: true, opacity: 0.75 });
root.traverse((o) => {
  if (!o.isMesh) return;
  const n = o.material.name;
  if (n === 'frosted_glass') { o.material = frosted; o.renderOrder = 3; }
  else if (n === 'clear_pet') { o.material = clear; o.renderOrder = 4; }
  else if (n === 'serum') { o.material = serum; o.renderOrder = 1; }
  else if (n === 'milky_pp') o.material = milky;
});
// floor shadow
{ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.0005; scene.add(m); }

// explode: sections stacked end to end with an equal gap
const rest = sections.map((s) => s.position.clone());
const boxes = sections.map((s) => new THREE.Box3().setFromObject(s));
const GAP = 0.012; const lift = []; let top = boxes[0].max.y;
for (let i = 1; i < sections.length; i++) { lift[i] = top + GAP - boxes[i].min.y; top = boxes[i].max.y + lift[i]; }
lift[0] = 0;
const whole = new THREE.Box3().setFromObject(root); const H0 = whole.max.y; const H1 = top;

const labelBox = document.getElementById('odaLabels');
const labels = ORDER.map((n) => { const el = document.createElement('div'); el.className = 'lbl'; el.textContent = INFO[n].k; labelBox.appendChild(el); return el; });
const btn = document.getElementById('odaBtn');
let spread = 0, target = 0, selected = null;
btn.addEventListener('click', () => { target = target > 0.5 ? 0 : 1; btn.textContent = target ? '조립하기' : '분해하기'; });

const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  let hit = null;
  for (const h of ray.intersectObjects(sections, true)) { let n = h.object; while (n && !ORDER.includes(n.name)) n = n.parent; if (n) { hit = n.name; if (hit !== 'cap' || target > 0.5) break; } }
  if (!hit) { // thin parts: nearest section by screen box
    let best = null, bd = 1e9; const v = new THREE.Vector3();
    sections.forEach((s, i) => { new THREE.Box3().setFromObject(s).getCenter(v).project(camera); const d = Math.hypot(v.x - ptr.x, v.y - ptr.y); if (d < bd) { bd = d; best = ORDER[i]; } });
    if (bd < 0.25) hit = best;
  }
  if (hit) show(hit); else close();
});
function show(n) {
  const i = INFO[n]; selected = n;
  for (const [id, f] of [['odaK', 'k'], ['odaT', 't'], ['odaD', 'd'], ['odaB', 'b']]) document.getElementById(id).textContent = i[f];
  document.getElementById('odaCard').hidden = false; dim();
}
function close() { selected = null; document.getElementById('odaCard').hidden = true; dim(); }
document.getElementById('odaClose').addEventListener('click', close);
function dim() {
  sections.forEach((s, i) => s.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.base ??= o.material;
    if (selected && ORDER[i] !== selected) { o.userData.dim ??= Object.assign(o.userData.base.clone(), { transparent: true, opacity: 0.08, depthWrite: false }); o.material = o.userData.dim; }
    else o.material = o.userData.base;
  }));
}

function fit() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(fit).observe(wrap); fit();
camera.position.set(0.16, 0.12, 0.30);
let running = false;
new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) loop(); }).observe(wrap);
const v = new THREE.Vector3(); const clock = new THREE.Clock();
function loop() {
  if (!running) return; requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  spread += (target - spread) * (reduce ? 1 : 1 - Math.exp(-dt * 5));
  sections.forEach((s, i) => { s.position.copy(rest[i]); s.position.y += lift[i] * spread; });
  const hgt = H0 + (H1 - H0) * spread;
  let ty = hgt / 2, dist = (hgt / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 0.8;
  if (selected) { const b = new THREE.Box3().setFromObject(sections[ORDER.indexOf(selected)]); ty = (b.min.y + b.max.y) / 2; const sz = b.getSize(v); dist = Math.max(sz.x, sz.y, 0.03) * 2.6 / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); }
  controls.target.y += (ty - controls.target.y) * 0.08;
  const off = camera.position.clone().sub(controls.target); off.setLength(off.length() + (dist - off.length()) * 0.08);
  camera.position.copy(controls.target).add(off);
  controls.update(); renderer.render(scene, camera);
  const r = wrap.getBoundingClientRect();
  sections.forEach((s, i) => {
    const bb = new THREE.Box3().setFromObject(s); let mx = -9;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) mx = Math.max(mx, v.set(x, y, z).project(camera).x);
    bb.getCenter(v).project(camera); v.x = mx + 0.02;
    const on = spread > 0.6 && Math.abs(v.y) < 0.92 && v.x < 0.8 && !selected;
    labels[i].classList.toggle('show', on);
    labels[i].style.left = ((v.x + 1) / 2 * r.width) + 'px'; labels[i].style.top = ((1 - v.y) / 2 * r.height) + 'px';
  });
}
window.__oda = { show, close, explode: (t) => { target = t; }, info: () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls }) };
