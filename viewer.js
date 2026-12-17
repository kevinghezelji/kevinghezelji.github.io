// Lightweight 3D viewer for the portfolio's CAD models.
// Models are packed by pack.py: uint16-quantised positions + uint32 indices, grouped by part and role,
// stored base64-encoded in JSON so any static host can serve them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BLUE = new THREE.Color((getComputedStyle(document.documentElement).getPropertyValue('--acc') || '').trim() || '#ff4b1f');
let manifest;
const cache = new Map();

async function getManifest() {
  if (!manifest) manifest = fetch('models/models.json').then(r => r.json());
  return manifest;
}

// Returns { roleName: BufferGeometry } for a model key, cached.
async function loadModel(key) {
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    const [m, buf] = await Promise.all([getManifest(), fetch('models/' + key + '.json').then(r => r.json()).then(j => { const bin = atob(j.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; })]);
    const hdr = m[key];
    const q = new Uint16Array(buf, 0, hdr.vbytes / 2);
    const idx = new Uint32Array(buf, hdr.vbytes);
    const byRole = {};
    for (const g of hdr.groups) {
      const [vo, vc] = g.v, [io, ic] = g.i;
      const pos = new Float32Array(vc * 3);
      for (let k = 0; k < vc * 3; k++) pos[k] = hdr.min[k % 3] + q[vo * 3 + k] * hdr.scale;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(new THREE.BufferAttribute(idx.slice(io, io + ic), 1));
      (byRole[g.role] ||= []).push(toCreasedNormals(geo, Math.PI / 6));
    }
    const out = {};
    for (const r in byRole) out[r] = byRole[r].length > 1 ? mergeGeometries(byRole[r]) : byRole[r][0];
    return out;
  })();
  cache.set(key, p);
  return p;
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

class Viewer {
  constructor(el) {
    this.el = el;
    this.models = el.dataset.models.split(',');
    this.horizontal = el.dataset.axis === 'long';
    const st = a => el.querySelector(`[data-act=${a}]`)?.getAttribute('aria-pressed') === 'true';
    this.inside = st('inside');
    this.mine = st('mine');
    this.ready = false;
  }
  async init() {
    const el = this.el;
    const canvas = el.querySelector('canvas');
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 4); scene.add(key);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xdedee3, 0.6));
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 20000);
    const controls = this.controls = new OrbitControls(this.camera, canvas);
    controls.enableDamping = !reduce; controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.addEventListener('change', () => this.render());
    // On touch screens the model would trap page scrolling, so it only takes gestures after a tap.
    if (matchMedia('(pointer: coarse)').matches) {
      controls.enabled = false; canvas.style.touchAction = 'pan-y'; el.classList.add('tap');
      canvas.addEventListener('click', () => { controls.enabled = true; canvas.style.touchAction = 'none'; el.classList.remove('tap'); el.classList.add('touched'); }, { once: true });
    }
    this.mat = {
      airframe: new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.55, metalness: 0.15 }),
      tip: new THREE.MeshStandardMaterial({ color: 0xd4d6da, roughness: 0.25, metalness: 0.9 }),
      motor: new THREE.MeshStandardMaterial({ color: 0x8e9197, roughness: 0.35, metalness: 0.8 }),
      internal: new THREE.MeshStandardMaterial({ color: 0xc9cbd1, roughness: 0.6, metalness: 0.2 }),
      mine: new THREE.MeshStandardMaterial({ color: 0xb9bcc3, roughness: 0.35, metalness: 0.75 }),
    };
    this.group = new THREE.Group(); scene.add(this.group);
    new ResizeObserver(() => this.resize()).observe(el);
    await this.show(this.models[0]);
    this.ready = true;
    el.classList.add('live');
    this.loop();
  }
  async show(key) {
    this.current = key;
    this.el.classList.add('loading');
    const geos = await loadModel(key);
    if (this.current !== key) return;
    this.group.clear();
    const root = new THREE.Group();
    for (const role in geos) root.add(new THREE.Mesh(geos[role], this.mat[role] || this.mat.internal));
    // Center, and lay long parts on their side with the nose pointing right.
    const box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.position.sub(c);
    const holder = new THREE.Group(); holder.add(root);
    if (this.horizontal) holder.rotation.z = -Math.PI / 2;
    this.group.add(holder);
    const size = box.getSize(new THREE.Vector3());
    this.radius = size.length() / 2;
    this.len = Math.max(size.x, size.y, size.z);
    this.applyLook();
    if (!this.framed) { this.frame(); this.framed = true; }
    this.el.classList.remove('loading');
    this.render();
  }
  frame() {
    const r = this.radius, cam = this.camera;
    const aspect = this.el.clientWidth / Math.max(1, this.el.clientHeight);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    // Long parts: fit their length to the frame width. Others: fit the bounding sphere in both directions.
    const fit = this.horizontal ? (this.len / 2) / (t * aspect) * 1.12 : r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.min(1, aspect) * 1.05;
    const dir = this.horizontal ? new THREE.Vector3(0.15, 0.35, 1) : new THREE.Vector3(0.9, 0.7, 1.1);
    cam.position.copy(dir.normalize().multiplyScalar(fit));
    cam.near = fit / 100; cam.far = fit * 10; cam.updateProjectionMatrix();
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = fit * 0.25; this.controls.maxDistance = fit * 2.5;
    this.controls.update();
  }
  applyLook() {
    const a = this.mat.airframe;
    a.transparent = this.inside; a.opacity = this.inside ? 0.12 : 1; a.depthWrite = !this.inside; a.needsUpdate = true;
    this.mat.mine.color.set(this.mine ? BLUE : 0xb9bcc3);
    this.mat.mine.metalness = this.mine ? 0.1 : 0.75;
    this.mat.mine.roughness = this.mine ? 0.45 : 0.35;
  }
  setInside(v) { this.inside = v; this.applyLook(); this.render(); }
  setMine(v) { this.mine = v; this.applyLook(); this.render(); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h || !this.renderer) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.radius && !this.userMoved) this.frame();
    this.render();
  }
  // Draw on demand: a frame is only scheduled when something changed or the model is still easing after a drag,
  // and never while the viewer is off screen. An idle viewer costs nothing.
  render() { if (!this.renderer) return; this.needs = true; this.kick(); }
  kick() { if (!this.raf && this.visible !== false) this.raf = requestAnimationFrame(() => this.tick()); }
  tick() {
    this.raf = 0;
    const moving = this.controls.update();
    if (this.needs || moving) { this.renderer.render(this.scene, this.camera); this.needs = false; }
    if (moving || this.dragging) this.kick();
  }
  loop() {
    this.controls.addEventListener('start', () => { this.userMoved = true; this.dragging = true; this.el.classList.add('touched'); this.kick(); });
    this.controls.addEventListener('end', () => { this.dragging = false; this.kick(); });
    new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.kick(); }).observe(this.el);
    this.tick();
  }
}

// Wire up every .v3d on the page; start each one only when it first becomes visible.
const viewers = new WeakMap();
const io = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting || viewers.has(e.target)) continue;
    const v = new Viewer(e.target); viewers.set(e.target, v);
    v.init().catch(err => { console.error(err); e.target.classList.add('failed'); });
  }
}, { rootMargin: '200px' });

function wire(el) {
  io.observe(el);
  el.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', () => {
    const v = viewers.get(el); const act = btn.dataset.act;
    const pressed = btn.getAttribute('aria-pressed') === 'true';
    if (act === 'inside' || act === 'mine') {
      btn.setAttribute('aria-pressed', String(!pressed));
      if (v && v.ready) act === 'inside' ? v.setInside(!pressed) : v.setMine(!pressed);
      else if (v) { v.inside = act === 'inside' ? !pressed : v.inside; v.mine = act === 'mine' ? !pressed : v.mine; }
    }
    if (act === 'model') {
      el.querySelectorAll('[data-act=model]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      const cap = el.parentElement.querySelector(':scope > figcaption[data-cap]');
      if (cap && btn.dataset.cap) cap.textContent = btn.dataset.cap;
      if (v && v.ready) v.show(btn.dataset.model);
      else el.dataset.models = [btn.dataset.model, ...el.dataset.models.split(',').filter(m => m !== btn.dataset.model)].join(',');
    }
    if (act === 'reset' && v && v.ready) { v.userMoved = false; v.frame(); v.render(); }
  }));
}
document.querySelectorAll('.v3d').forEach(wire);
// Pages are swapped by #hash; viewers inside a newly shown page need a resize once laid out.
addEventListener('hashchange', () => setTimeout(() => document.querySelectorAll('.v3d').forEach(el => { const v = viewers.get(el); if (v) v.resize(); }), 60));
