// 微缩传奇 SCALE LEGENDS —— 基础可玩版主逻辑
import * as THREE from './three.module.js';
import { CATALOG, MAKERS, getCatalogItem } from './catalog.js';
import { DIALOGUE, getNode } from './dialogue.js';

const SAVE_KEY = 'scale_legends_save_v2';
const GALLERY = 14, HALL_H = 3.2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => '¥' + Math.round(n).toLocaleString('zh-CN');
const SEED0 = 20261219;
let seed = SEED0;
const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const nowDay = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/* ============ 系统：品相 / 行情 / 声望 ============ */
const GRADE_MULT = { 10: 1.55, 9.5: 1.35, 9: 1.18, 8.5: 1.05, 8: 0.95, 7.5: 0.85, 7: 0.75, 6: 0.6 };
const gradeOf = s => (s >= 97 ? 10 : s >= 93 ? 9.5 : s >= 88 ? 9 : s >= 83 ? 8.5 : s >= 77 ? 8 : s >= 70 ? 7.5 : s >= 62 ? 7 : 6);
const gradeStr = s => 'C' + gradeOf(s).toString();

function rollCondition() { // 五维 0-100，综合加权
  const r = () => clamp(78 + rng() * 22 - (rng() < 0.12 ? 15 + rng() * 25 : 0), 20, 100);
  const paint = r(), rubber = r(), box = r(), cert = clamp(r() + 5, 0, 100), base = r();
  const score = paint * .35 + rubber * .2 + box * .2 + cert * .1 + base * .15;
  return { paint, rubber, box, cert, base, score };
}
const RARITY = ed => !ed ? .18 : ed <= 1 ? 1 : ed <= 10 ? .92 : ed <= 50 ? .8 : ed <= 200 ? .66 : ed <= 500 ? .52 : ed <= 1500 ? .38 : .25;

function marketPrice(id, st) {
  const c = getCatalogItem(id); if (!c) return 0;
  const mkv = st.market[id] || (st.market[id] = { trend: 1 + (rng() - .5) * .06, heat: c.hype / 100 });
  const rarity = RARITY(c.edition), supply = c.edition ? clamp(1 - c.edition / 3000, 0, 1) : .3;
  const decay = clamp((2026 - c.year) / 12, 0, 1);
  const agePremium = c.year <= 2005 ? 1.45 : c.year <= 2015 ? 1.2 : c.year <= 2020 ? 1.08 : 1;
  const raw = c.basePrice * Math.exp(.9 * rarity + .5 * mkv.heat + .35 * (.5) - .3 * supply - .2 * decay) * agePremium;
  return raw * mkv.trend;
}
function advanceDay(st) {
  st.day++; seed = (seed ^ (st.day * 2654435761)) >>> 0;
  for (const id in st.market) {
    const m = st.market[id], c = getCatalogItem(id); if (!c) continue;
    const vol = c.edition && c.edition <= 50 ? .012 : .006;        // 稀缺款波动更大
    m.trend = clamp(m.trend * (1 + (rng() - .5) * vol * 2), .55, 3.2);
    m.heat = clamp(m.heat + (rng() - .48) * .015, .1, 1);
  }
  // 随机事件
  if (rng() < .22) {
    const pool = CATALOG.filter(c => !st.owned.some(o => o.id === c.id));
    const c = pool[Math.floor(rng() * pool.length)];
    const kind = rng() < .45 ? 'hot' : 'drop';
    if (c) { st.market[c.id] = st.market[c.id] || { trend: 1, heat: c.hype / 100 };
      if (kind === 'hot') { st.market[c.id].trend *= 1.06; st.market[c.id].heat = clamp(st.market[c.id].heat + .08, 0, 1); }
      else st.market[c.id].trend *= .94;
      st.log.unshift({ d: st.day, t: `${MAKERS[c.maker].name} ${c.name} 二级市场${kind === 'hot' ? '走热，报价上扬' : '回调，出现捡漏窗口'}` }); }
  }
  // 藏品自然老化（有保养知识则减缓）
  const slow = st.flags.includes('care_tip') ? .4 : 1;
  for (const o of st.owned) { o.cond.paint = clamp(o.cond.paint - rng() * .15 * slow, 0, 100); o.cond.rubber = clamp(o.cond.rubber - rng() * .18 * slow, 0, 100); }
  // 展会：每 12 天一次
  st.showDays = st.showDays || []; const nd = Math.ceil(st.day / 12) * 12;
  if (!st.showDays.includes(nd) && st.day % 12 === 0) { st.showDays.push(nd); st.log.unshift({ d: st.day, t: '城市收藏展开展（按 N 后打开菜单查看「展会」）' }); }
  st.log = st.log.slice(0, 40);
}
const RANKS = [
  { n: '收藏新手', r: 0 }, { n: '进阶藏家', r: 300 }, { n: '圈内熟脸', r: 900 },
  { n: '资深藏家', r: 2000 }, { n: '名家', r: 4000 }, { n: '传奇收藏家', r: 8000 },
];
const rankOf = rep => { let r = RANKS[0]; for (const x of RANKS) if (rep >= x.r) r = x; return r; };

/* ============ NPC ============ */
const NPCS = [
  { id: 'laohe', name: '何伯', role: '资深老牌藏家', color: 0x8a6a4a, pos: [-4.2, -3.6], rep: 0 },
  { id: 'xiaoqi', name: '小七', role: '冷门藏品卖家', color: 0x3f7d58, pos: [4.4, -3.8], rep: 0 },
  { id: 'elenaz', name: 'Elena Z.', role: '厂商专员', color: 0xb08d3f, pos: [-2.2, -5.0], rep: 900 },
  { id: 'quinn', name: 'Quinn', role: '展会策展人', color: 0x9a4a6a, pos: [2.2, -5.0], rep: 300 },
  { id: 'drsong', name: '宋医生', role: '同好藏家', color: 0x4a7d8a, pos: [-4.6, 3.8], rep: 300 },
  { id: 'bosszhou', name: '周总', role: '二手经销商', color: 0x4a4f8a, pos: [4.0, 4.2], rep: 900 },
];
const npcById = id => NPCS.find(n => n.id === id);

/* ============ 初始存档 ============ */
function newWorld() {
  seed = SEED0;
  const st = { v: 2, day: nowDay(), cash: 20000, rep: 0, owned: [], market: {}, flags: [], log: [], rapport: {}, deal: {} };
  const g = getCatalogItem('mgt-gtr');
  st.owned.push({ uid: 'u1', id: g.id, cond: { paint: 88, rubber: 84, box: 82, cert: 90, base: 86, score: 86 }, buy: g.basePrice, slot: 0 });
  st.log.unshift({ d: st.day, t: '入圈第一天：你从二手平台收了一台 Mini GT R35，品相 C8.5。' });
  return st;
}
let state = load();
function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 2 && s.owned) return s; } } catch (e) {}
  return newWorld();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }
setInterval(save, 10000); window.addEventListener('beforeunload', save);

/* ============ 渲染器 ============ */
class Renderer {
  constructor(canvas) {
    this.ren = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.ren.setPixelRatio(Math.min(devicePixelRatio, 2)); this.ren.toneMapping = THREE.ACESFilmicToneMapping;
    this.ren.shadowMap.enabled = true; this.ren.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x0d0e10);
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 120);
    this.amb = new THREE.AmbientLight(0xffffff, .35); this.scene.add(this.amb);
    const env = this._env(); this.scene.environment = env;
    this.spot = new THREE.SpotLight(0xfff2e0, 60, 18, Math.PI * .25, .45, 1.6);
    this.spot.position.set(0, 3.05, 0); this.spot.target.position.set(0, 0, 0);
    this.spot.castShadow = true; this.spot.shadow.mapSize.set(1024, 1024); this.spot.shadow.bias = -0.0006;
    this.scene.add(this.spot, this.spot.target);
    this.fill = new THREE.PointLight(0xe6f0ff, 8, 14, 2); this.fill.position.set(-3, 1.8, 3); this.scene.add(this.fill);
    this.rim = new THREE.SpotLight(0xffffff, 12, 18, Math.PI * .3, .6, 1.5); this.rim.position.set(0, 2.2, -5.5); this.rim.target.position.set(0, .6, -6.6); this.scene.add(this.rim, this.rim.target);
    this.lightCfg = { ambient: .35, spot: 60, fill: 8, rim: 12, spotTemp: 4000, fillTemp: 6500, spotAngle: 36, exposure: 1.05 };
    this.build(); this.setLighting(this.lightCfg);
    addEventListener('resize', () => this.resize()); this.resize();
  }
  _env() {
    const cvs = document.createElement('canvas'); cvs.width = 512; cvs.height = 256; const g = cvs.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#20242b'); grd.addColorStop(.5, '#0f1114'); grd.addColorStop(1, '#050506');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 26; i++) { const x = Math.random() * 512, y = Math.random() * 90; g.fillStyle = 'rgba(255,240,210,.9)'; g.beginPath(); g.arc(x, y, Math.random() * 2.2 + .6, 0, 6.3); g.fill(); }
    const t = new THREE.CanvasTexture(cvs); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  kelvin(k) { const t = k / 100, c = [1, 1, 1]; if (t <= 66) c[0] = 1; else c[0] = 1.292936186 * Math.pow(t - 60, -.13320486);
    if (t <= 66) c[1] = Math.max(0, .390081577 * Math.log(t) - .631841444); else c[1] = 1.129890861 * Math.pow(t - 60, -.07551409);
    if (t >= 66) c[2] = 1; else c[2] = t <= 19 ? 0 : .543206789 * Math.log(t - 10) - 1.19625409;
    return new THREE.Color(c[0], c[1], c[2]); }
  setLighting(cfg) {
    this.lightCfg = cfg; this.ren.toneMappingExposure = cfg.exposure; this.amb.intensity = cfg.ambient;
    this.spot.intensity = cfg.spot; this.fill.intensity = cfg.fill; this.rim.intensity = cfg.rim;
    this.spot.color.copy(this.kelvin(cfg.spotTemp)); this.fill.color.copy(this.kelvin(cfg.fillTemp));
    this.spot.angle = cfg.spotAngle * Math.PI / 180;
  }
  build() {
    const S = this.scene;
    // 地面 / 墙 / 天花
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: .35, metalness: .08 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; S.add(fl);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x191b1e, roughness: .85 });
    const mk = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); m.position.set(x, y, z); m.receiveShadow = true; S.add(m); };
    mk(GALLERY, HALL_H, .3, 0, HALL_H / 2, -GALLERY / 2); mk(GALLERY, HALL_H, .3, 0, HALL_H / 2, GALLERY / 2);
    mk(.3, HALL_H, GALLERY, -GALLERY / 2, HALL_H / 2, 0); mk(.3, HALL_H, GALLERY, GALLERY / 2, HALL_H / 2, 0);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(GALLERY, GALLERY), new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = HALL_H; S.add(ceil);
    // 踢脚灯带
    for (const [x, z] of [[-GALLERY / 2 + .2, 0], [GALLERY / 2 - .2, 0], [0, -GALLERY / 2 + .2], [0, GALLERY / 2 - .2]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(.06, .05, GALLERY - 1), new THREE.MeshBasicMaterial({ color: 0xbfe0ff })); s.position.set(x, .05, z); S.add(s);
    }
    // 展柜（两排）+ 玻璃 + 木盒
    this.slots = [];
    const cab = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .5, metalness: .3 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: .92, opacity: 1, transparent: true, roughness: .05, metalness: 0, ior: 1.45, thickness: .01 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xd83b2f, roughness: .55 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: .3, metalness: .8 });
    for (const sx of [-4.6, 4.6]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, .75, 12), cab); base.position.set(sx, .375, 0); base.castShadow = base.receiveShadow = true; S.add(base);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, .06, 12), new THREE.MeshStandardMaterial({ color: 0x202225, roughness: .4 })); top.position.set(sx, .78, 0); S.add(top);
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(1.46, .5, 12), glass); g1.position.set(sx, 1.06, 0); S.add(g1);
      const g2 = new THREE.Mesh(new THREE.BoxGeometry(1.46, .28, 12), glass); g2.position.set(sx, 1.42, 0); S.add(g2);
      for (let i = 0; i < 6; i++) {
        const z = -5 + i * 2;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.4, .02, 1.9), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: .6 })); slab.position.set(sx, .81, z); slab.receiveShadow = true; S.add(slab);
        // 展示盒
        const bx = new THREE.Mesh(new THREE.BoxGeometry(.5, .14, .7), boxMat); bx.position.set(sx + .38, .89, z); bx.castShadow = true; S.add(bx);
        const lh = new THREE.Mesh(new THREE.BoxGeometry(.52, .02, .72), gold); lh.position.set(sx + .38, .965, z); S.add(lh);
        this.slots.push({ pos: new THREE.Vector3(sx, .82, z), Look: null });
        this.slots.push({ pos: new THREE.Vector3(sx - .38, .82, z), Look: null, boxOnly: true });
      }
    }
    // 中央岛台（把玩台）
    const island = new THREE.Mesh(new THREE.BoxGeometry(2, .9, 2), new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: .45 }));
    island.position.set(0, .45, 0); island.castShadow = island.receiveShadow = true; S.add(island);
    const iso = new THREE.Mesh(new THREE.BoxGeometry(2.04, .04, 2.04), gold); iso.position.set(0, .92, 0); S.add(iso);
  }
  resize() { const w = innerWidth, h = innerHeight; this.ren.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  render() { this.ren.render(this.scene, this.camera); }
}

/* ============ 车模建模（按车身型别程序化，尺寸按真实长宽比 × 比例） ============ */
const BODY_DIM = { // [长(m) 实车, 宽, 高]
  supercar: [4.55, 2.02, 1.18], sport: [4.42, 1.8, 1.28], gt: [4.6, 1.95, 1.3], race: [4.6, 2.0, 1.1],
  sedan: [5.0, 1.9, 1.48], suv: [4.95, 1.99, 1.66], classics: [4.2, 1.65, 1.35],
};
function roundedProfile(shape, w, r) { return new THREE.ExtrudeGeometry(shape, { depth: w - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 4, steps: 1, curveSegments: 8 }); }
function bodyGeom(body) {
  const [L, W, H] = BODY_DIM[body] || BODY_DIM.sport;
  const s = new THREE.Shape(); const hl = L / 2, hh = H / 2;
  s.moveTo(-hl + .05, .18); s.lineTo(-hl + .12, .3);
  if (body === 'supercar') { s.lineTo(-hl + .8, .34); s.quadraticCurveTo(-.6, .72, -.3, .74); s.lineTo(.5, .72); s.quadraticCurveTo(hl - .5, .62, hl - .2, .42); }
  else if (body === 'classics') { s.lineTo(-hl + .5, .42); s.lineTo(-.4, .78); s.lineTo(.5, .78); s.lineTo(hl - .3, .5); }
  else if (body === 'suv') { s.lineTo(-hl + .5, .36); s.lineTo(-.7, .95); s.lineTo(.7, .95); s.lineTo(hl - .4, .55); }
  else if (body === 'race') { s.lineTo(-hl + .7, .36); s.lineTo(-.5, .74); s.lineTo(.7, .72); s.lineTo(hl - .3, .44); }
  else { s.lineTo(-hl + .5, .34); s.lineTo(-.5, .74); s.lineTo(.6, .74); s.lineTo(hl - .4, .46); }
  s.lineTo(hl - .05, .34); s.lineTo(hl - .02, .2); s.lineTo(hl - .05, .05); s.lineTo(-hl + .05, .05); s.closePath();
  const g = roundedProfile(s, W, .07); g.translate(0, 0, -W / 2); g.rotateY(Math.PI / 2); g.translate(0, -.05, 0); return g;
}
function makeModel(item) {
  const grp = new THREE.Group(); const L = (BODY_DIM[item.body] || BODY_DIM.sport)[0] * item.ratio;
  const paint = new THREE.MeshPhysicalMaterial({ color: item.color, metalness: item.material === '树脂' ? .25 : .75, roughness: item.material === '树脂' ? .3 : .18, clearcoat: 1, clearcoatRoughness: .06 });
  const body = new THREE.Mesh(bodyGeom(item.body), paint); body.castShadow = true; grp.add(body);
  const dark = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: .5, metalness: .4 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x101820, transmission: .55, roughness: .08, metalness: .2, transparent: true });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(L * .46, L * .16, L * .21), glassM); cabin.position.set(item.body === 'suv' ? -L * .02 : L * .05, L * .19, 0); grp.add(cabin);
  // 轮毂
  const rim = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: .25, metalness: .85 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .85 });
  const r = L * .075;
  for (const [x, z] of [[L * .3, L * .21], [-L * .3, L * .21], [L * .3, -L * .21], [-L * .3, -L * .21]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L * .04, 16), tire); t.rotation.x = Math.PI / 2; t.position.set(x, r, z); t.castShadow = true; grp.add(t);
    const d = new THREE.Mesh(new THREE.CylinderGeometry(r * .58, r * .58, L * .042, 5), rim); d.rotation.x = Math.PI / 2; d.position.set(x, r, z); grp.add(d);
  }
  // 灯
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x556677, emissiveIntensity: .25, roughness: .2 });
  for (const sgn of [1, -1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(L * .04, L * .025, L * .06), lamp); h.position.set(L * .48, L * .1, sgn * L * .15); grp.add(h);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(L * .02, L * .02, L * .05), new THREE.MeshStandardMaterial({ color: 0x880000, emissive: 0x330000 })); tl.position.set(-L * .49, L * .1, sgn * L * .16); grp.add(tl);
  }
  // 底座 + 铭牌
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(L * 1.15, L * .03, L * .5), new THREE.MeshStandardMaterial({ color: 0x141518, roughness: .35, metalness: .2 }));
  plinth.position.y = L * .015 - .005; plinth.receiveShadow = true; grp.add(plinth);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(L * .2, L * .005, L * .04), new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: .7, roughness: .35 }));
  plate.position.set(0, L * .032, L * .22); grp.add(plate);
  grp.userData = { paint, item }; return grp;
}

/* ============ 输入 / 第一人称 ============ */
class Input {
  constructor() {
    this.keys = {}; this.dx = 0; this.dy = 0; this.zoom = 0; this.pitch = 0; this.yaw = 0; this.lookActive = false; this._pd = 0;
    addEventListener('keydown', e => { this.keys[e.code] = true; }); addEventListener('keyup', e => { this.keys[e.code] = false; });
    const c = $('view');
    c.addEventListener('pointerdown', e => { this._pd = 1; this.lx = e.clientX; this.ly = e.clientY; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!this._pd) return; this.dx += e.clientX - this.lx; this.dy += e.clientY - this.ly; this.lx = e.clientX; this.ly = e.clientY; });
    addEventListener('pointerup', () => this._pd = 0);
    c.addEventListener('wheel', e => this.zoom += e.deltaY, { passive: true });
    let lx = 0, ly = 0, pinch = 0;
    c.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); lx = e.touches[0].clientX; ly = e.touches[0].clientY; }, { passive: true });
    c.addEventListener('touchmove', e => {
      if (e.touches.length === 2) { const p = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); this.zoom += (pinch - p) * 1.5; pinch = p; return; }
      const t = e.touches[0]; this.dx += t.clientX - lx; this.dy += t.clientY - ly; lx = t.clientX; ly = t.clientY;
    }, { passive: true });
    // 触屏虚拟摇杆
    const jz = $('joyZone'), kn = $('joyKnob'); let jid = null, jx = 0, jy = 0;
    const R = 45;
    jz.addEventListener('pointerdown', e => { jid = e.pointerId; jx = e.clientX; jy = e.clientY; jz.setPointerCapture(e.pointerId); kn.style.opacity = .8; });
    jz.addEventListener('pointermove', e => {
      if (jid !== e.pointerId) return; let dx = e.clientX - jx, dy = e.clientY - jy; const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      kn.style.transform = `translate(${dx}px,${dy}px)`; this.moveX = dx / R; this.moveY = dy / R;
    });
    const jend = e => { if (jid === e.pointerId) { jid = null; this.moveX = this.moveY = 0; kn.style.transform = ''; kn.style.opacity = .35; } };
    jz.addEventListener('pointerup', jend); jz.addEventListener('pointercancel', jend);
  }
  consume() { const d = { dx: this.dx, dy: this.dy, zoom: this.zoom }; this.dx = this.dy = this.zoom = 0; return d; }
}
class Rig {
  constructor(input) { this.input = input; this.pos = new THREE.Vector3(0, 1.62, 5.2); this.yaw = Math.PI; this.pitch = 0; this.speed = 2.4; this.bob = 0; }
  update(dt, cam) {
    const inp = this.input;
    if (inp.lookActive) { this.yaw -= inp.dx * .0032; this.pitch = clamp(this.pitch - inp.dy * .0032, -1.3, 1.3); }
    inp.dx = 0; inp.dy = 0; inp.zoom = 0;
    const k = inp.keys, mv = new THREE.Vector3();
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    if (k['KeyW'] || k['ArrowUp']) mv.add(new THREE.Vector3(fx, 0, fz));
    if (k['KeyS'] || k['ArrowDown']) mv.sub(new THREE.Vector3(fx, 0, fz));
    if (k['KeyA']) mv.add(new THREE.Vector3(-fz, 0, fx)); if (k['KeyD']) mv.add(new THREE.Vector3(fz, 0, -fx));
    if (inp.moveX || inp.moveY) { mv.add(new THREE.Vector3(fx, 0, fz).multiplyScalar(-inp.moveY)); mv.add(new THREE.Vector3(fz, 0, -fx).multiplyScalar(inp.moveX)); }
    if (mv.lengthSq() > 0) mv.normalize().multiplyScalar(this.speed * (k['ShiftLeft'] ? 1.8 : 1) * dt);
    const np = this.pos.clone().add(mv); const lim = GALLERY / 2 - .5;
    np.x = clamp(np.x, -lim, lim); np.z = clamp(np.z, -lim, lim); np.y = 1.62 + Math.sin(this.bob += mv.length() * 7) * .018 * Math.min(1, mv.length() * 10);
    this.pos.copy(np);
    cam.position.copy(this.pos); cam.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }
}

/* ============ 游戏 ============ */
const Game = {
  init() {
    this.ren = new Renderer($('view')); this.input = new Input(); this.rig = new Rig(this.input);
    this.models = []; this.npcObjs = []; this.mode = 'walk'; this.sel = null; this.hover = null;
    this.rebuild(); this.bindUI(); this.refreshHUD(); this.updateGallery();
    // 起始引导
    if (!state.flags.includes('hello')) { state.flags.push('hello'); setTimeout(() => toast('欢迎入圈！按 WASD/摇杆走动，拖动屏幕转视角，走到展柜前按 E 查看藏品，N 推进一天，Tab 打开市场。'), 800); }
    this.last = performance.now(); requestAnimationFrame(t => this.loop(t));
  },
  rebuild() {
    const S = this.ren.scene;
    for (const m of this.models) S.remove(m); this.models.length = 0;
    for (const s of this.ren.slots) { if (s.Look) S.remove(s.Look); s.Look = null; s.occ = null; }
    state.owned.forEach((o, i) => { const s = this.ren.slots[i]; if (!s) return; const it = getCatalogItem(o.id); if (!it) return;
      const g = makeModel(it); g.position.copy(s.pos); g.scale.setScalar(1); if (s.boxOnly) g.visible = false; S.add(g); this.models.push(g); s.occ = o; s.item = it;
      const look = new THREE.Group(); look.position.copy(s.pos); look.visible = false; S.add(look); s.Look = look; this.models.push(look);
    });
    // NPC
    for (const n of this.npcObjs) S.remove(n); this.npcObjs.length = 0;
    for (const n of NPCS) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, 1.25, 12), new THREE.MeshStandardMaterial({ color: n.color, roughness: .8 }));
      body.position.y = .62; body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.17, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd8b49a, roughness: .7 })); head.position.y = 1.42; head.castShadow = true; g.add(head);
      const tag = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x66ccff })); tag.position.y = 1.75; g.add(tag);
      g.position.set(n.pos[0], 0, n.pos[1]); g.userData = { npc: n }; S.add(g); this.npcObjs.push(g);
      n.pos[0] = clamp(n.pos[0], -6.2, 6.2); n.pos[1] = clamp(n.pos[1], -6.2, 6.2);
    }
    // 岛台上的把玩模型
    this.hold = new THREE.Group(); this.hold.position.set(0, 1.1, 0); this.hold.visible = false; S.add(this.hold);
  },
  /* ---- UI ---- */
  bindUI() {
    $('btnMenu').onclick = () => { $('menu').classList.toggle('hide'); this.renderMenu(); };
    $('btnShop').onclick = () => openShop();
    $('btnInspect').onclick = () => this.exitInspect();
    $('btnLight').onclick = () => $('light').classList.toggle('hide');
    $('btnResetSave').onclick = () => { if (confirm('确定清空存档、从零开始？')) { localStorage.removeItem(SAVE_KEY); location.reload(); } };
    $('mClose').onclick = () => $('menu').classList.add('hide');
    $('sClose').onclick = () => { $('shop').classList.add('hide'); this.hold.visible = false; this.shopItem = null; };
    $('dClose').onclick = () => closeDialogue();
    $('hgClose').onclick = () => $('haggle').classList.add('hide');
    $('iClose').onclick = () => this.exitInspect();
    $('lClose').onclick = () => $('light').classList.add('hide');
    $('btnAdv').onclick = () => { advanceDay(state); this.afterDay(); };
    const L = this.ren.lightCfg;
    for (const [id, key, f] of [['liAmb', 'ambient', v => v], ['liSpot', 'spot', v => v], ['liFill', 'fill', v => v], ['liRim', 'rim', v => v],
      ['liTemp', 'spotTemp', v => v], ['liFillTemp', 'fillTemp', v => v], ['liAngle', 'spotAngle', v => v], ['liExp', 'exposure', v => v]]) {
      const el = $(id); el.value = L[key]; el.oninput = () => { L[key] = parseFloat(el.value); this.ren.setLighting(L); this.persistLight(); };
    }
    const ls = localStorage.getItem('scale_legends_light'); if (ls) try { Object.assign(L, JSON.parse(ls)); this.ren.setLighting(L); } catch (e) {}
    for (const id of ['liAmb', 'liSpot', 'liFill', 'liRim', 'liTemp', 'liFillTemp', 'liAngle', 'liExp']) $(id).dispatchEvent(new Event('input'));
  },
  persistLight() { try { localStorage.setItem('scale_legends_light', JSON.stringify(this.ren.lightCfg)); } catch (e) {} },
  refreshHUD() {
    $('cash').textContent = fmt(state.cash); $('rep').textContent = state.rep; $('rankName').textContent = rankOf(state.rep).n;
    const top = [...CATALOG].map(c => ({ c, p: marketPrice(c.id, state) / c.basePrice })).sort((a, b) => b.p - a.p).slice(0, 5);
    $('ticker').innerHTML = top.map(x => `<span class="tk">${MAKERS[x.c.maker].name} ${x.c.name} <b style="color:${x.p >= 1 ? '#7fd88a' : '#e08a7f'}">${x.p >= 1 ? '▲' : '▼'}${Math.abs((x.p - 1) * 100).toFixed(1)}%</b></span>`).onclick ? top.map(x => `<span class="tk">${MAKERS[x.c.maker].name} ${x.c.name} <b style="color:${x.p >= 1 ? '#7fd88a' : '#e08a7f'}">${x.p >= 1 ? '▲' : '▼'}${Math.abs((x.p - 1) * 100).toFixed(1)}%</b></span>`).join('') : '';
  },
  updateGallery() {
    // 展馆墙面信息 + 收藏统计
    $('statCol').innerHTML = `藏品 <b>${state.owned.length}</b> / 图鉴 ${CATALOG.length}　价值 <b>${fmt(state.owned.reduce((s, o) => s + marketPrice(o.id, state) * GRADE_MULT[gradeOf(o.cond.score)], 0))}</b>`;
  },
  afterDay() { save(); this.refreshHUD(); this.updateGallery(); this.renderMenu(); if (this.shopItem) openShop(this.shopItem.id); toast('已进入 ' + new Date(state.day % 10000 === 0 ? state.day : state.day).toLocaleDateString() + '（行情/老化已更新）'); },
  /* ---- 菜单 ---- */
  renderMenu() {
    const rank = rankOf(state.rep), nx = RANKS.find(r => r.r > state.rep);
    const val = state.owned.reduce((s, o) => s + marketPrice(o.id, state) * GRADE_MULT[gradeOf(o.cond.score)], 0);
    const nextShow = Math.ceil(state.day / 12) * 12;
    $('menuBody').innerHTML = `
      <div class="mstat"><div>资金 <b>${fmt(state.cash)}</b></div><div>声望 <b>${state.rep}</b>（${rank.n}）</div>
        <div>藏品市值 <b>${fmt(val)}</b></div><div>下一展会 <b>${nextShow}</b>（推进天数到达即开启）</div></div>
      <div class="tabs"><button class="on" data-t="col">我的藏品</button><button data-t="log">圈内动态</button><button data-t="show">展会</button></div>
      <div id="tabBody"></div>`;
    const tab = t => { $('menuBody').querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); this['tab_' + t](); };
    $('menuBody').querySelectorAll('.tabs button').forEach(b => b.onclick = () => tab(b.dataset.t)); tab('col');
  },
  tab_col() {
    const rows = state.owned.map(o => { const it = getCatalogItem(o.id), p = marketPrice(o.id, state) * GRADE_MULT[gradeOf(o.cond.score)];
      return `<div class="row"><div class="r1"><b>${it.name}</b> <span class="tag">${it.scale}</span> <span class="tag">${MAKERS[it.maker].name}</span></div>
        <div class="r2">品相 <b>${gradeStr(o.cond.score)}</b> · 现价 ${fmt(p)} · 成本 ${fmt(o.buy)} · <span style="color:${p >= o.buy ? '#7fd88a' : '#e08a7f'}">${p >= o.buy ? '+' : ''}${fmt(p - o.buy)}</span></div>
        <div class="bar"><i style="width:${o.cond.score}%"></i></div>
        <div class="r2"><button data-act="care" data-u="${o.uid}">保养(¥200)</button><button data-act="view" data-u="${o.uid}">查看3D</button><button data-act="sell" data-u="${o.uid}">卖出</button></div></div>`; }).join('') || '<p class="dim">还没有藏品，去市场淘第一台吧。</p>';
    $('tabBody').innerHTML = rows;
    $('tabBody').querySelectorAll('button').forEach(b => b.onclick = () => {
      const o = state.owned.find(x => x.uid === b.dataset.u); const it = getCatalogItem(o.id);
      if (b.dataset.act === 'care') { if (state.cash < 200) return toast('资金不足'); state.cash -= 200; o.cond.paint = clamp(o.cond.paint + 6, 0, 100); o.cond.rubber = clamp(o.cond.rubber + 4, 0, 100); state.rep += 2; toast('已完成保养，漆面/胶件状态回升'); }
      if (b.dataset.act === 'view') { this.startInspect(it, o); $('menu').classList.add('hide'); }
      if (b.dataset.act === 'sell') {
        const price = marketPrice(o.id, state) * GRADE_MULT[gradeOf(o.cond.score)];
        const ok = hagglePanel('卖出议价', price, '藏家', accept => {
          if (!accept) return; state.cash += price; state.owned = state.owned.filter(x => x.uid !== o.uid); state.rep += Math.round(price / 500);
          save(); this.rebuild(); this.refreshHUD(); this.updateGallery(); this.renderMenu(); toast('已卖出 ' + it.name + ' ' + fmt(price));
        }); if (!ok) toast('买家暂时不接受这个价，再等等行情。');
      }
    });
  },
  tab_log() { $('tabBody').innerHTML = (state.log.length ? state.log : [{ d: state.day, t: '暂无动态' }]).map(l => `<div class="row"><div class="r2">Day ${l.d} · ${l.t}</div></div>`).join(''); },
  tab_show() {
    const shows = state.showDays && state.showDays.length ? state.showDays : [Math.ceil(state.day / 12) * 12];
    $('tabBody').innerHTML = shows.slice(-6).reverse().map(d => {
      const ok = (state.showDays || []).includes(d);
      return `<div class="row"><div class="r1"><b>城市收藏展 · 第 ${d} 天</b> <span class="tag">${ok ? '已开展' : '待开启'}</span></div>
        <div class="r2">声望 +${Math.min(200, 50 + state.owned.length * 6)}　条件：声望≥300，至少 1 件藏品</div>
        <div class="r2"><button data-d="${d}" ${ok && state.rep >= 300 && state.owned.length ? '' : 'disabled'}>参展（消耗 ¥500 展位费）</button></div></div>`; }).join('');
    $('tabBody').querySelectorAll('button').forEach(b => b.onclick = () => {
      if (state.cash < 500) return toast('资金不足'); state.cash -= 500; state.rep += Math.min(200, 50 + state.owned.length * 6);
      state.log.unshift({ d: state.day, t: '参展：你的陈列获得圈内好评，声望提升。' }); save(); this.refreshHUD(); this.renderMenu(); toast('参展成功，声望提升！');
    });
  },
  /* ---- 把玩 ---- */
  startInspect(it, o) {
    this.mode = 'inspect'; this.sel = { it, o }; this.input.lookActive = true; this.hold.visible = true;
    this.hold.children.length = 0; const m = makeModel(it); this.hold.add(m);
    this.rot = { x: -.35, y: .6 }; this.dist = Math.max(.35, (BODY_DIM[it.body] || BODY_DIM.sport)[0] * it.ratio * 2.4);
    const cond = o ? o.cond : null;
    $('iTitle').textContent = it.name;
    $('iMeta').innerHTML = `<span class="tag">${it.scale}</span> <span class="tag">${MAKERS[it.maker].name}</span> <span class="tag">${it.material}</span> ${it.colorway}<br>
      官方价 ${fmt(it.basePrice)} · 现价 ${fmt(marketPrice(it.id, state))} ${o ? '· 品相 <b>' + gradeStr(cond.score) + '</b>' : ''}<br><span class="dim">${it.desc}</span>
      ${o ? `<div class="bars"><div>漆面 ${cond.paint.toFixed(0)}<div class="bar"><i style="width:${cond.paint}%"></i></div></div><div>胶件 ${cond.rubber.toFixed(0)}<div class="bar"><i style="width:${cond.rubber}%"></i></div></div><div>包装 ${cond.box.toFixed(0)}<div class="bar"><i style="width:${cond.box}%"></i></div></div></div>` : ''}`;
    $('inspect').classList.remove('hide'); $('btnInspect').classList.remove('hide');
  },
  exitInspect() { this.mode = 'walk'; this.sel = null; this.input.lookActive = false; this.hold.visible = false; $('inspect').classList.add('hide'); $('btnInspect').classList.add('hide'); if (this.shopItem) { $('shop').classList.remove('hide'); } },
  updateInspect(c) {
    const d = this.input.consume(); this.rot.y -= d.dx * .006; this.rot.x = clamp(this.rot.x - d.dy * .006, -1.4, 1.4);
    this.dist = clamp(this.dist + d.zoom * .002, .12, 2);
    const it = this.sel.it, L = (BODY_DIM[it.body] || BODY_DIM.sport)[0] * it.ratio;
    const g = this.hold.children[0]; g.rotation.set(this.rot.x, this.rot.y, 0); g.position.y = -Math.sin(this.rot.x) * this.dist * .2;
    this.ren.camera.position.set(Math.sin(this.rot.y) * Math.cos(this.rot.x) * this.dist, this.dist * Math.sin(-this.rot.x) + .1, Math.cos(this.rot.y) * Math.cos(this.rot.x) * this.dist);
    this.ren.camera.lookAt(0, 0, 0); this.ren.camera.fov = clamp(60 - this.dist * 25, 12, 60); this.ren.camera.updateProjectionMatrix();
    this.ren.render();
  },
  /* ---- 交互 ---- */
  interact() {
    if (this.mode === 'dialogue') return;
    if (this.mode === 'inspect') return this.exitInspect();
    if (this.nearNpc) return startDialogue(this.nearNpc);
    if (this.nearSlot && this.nearSlot.occ) { this.startInspect(getCatalogItem(this.nearSlot.occ.id), this.nearSlot.occ); $('inspect').classList.remove('hide'); }
  },
  loop(t) {
    requestAnimationFrame(x => this.loop(x)); const dt = Math.min(.05, (t - this.last) / 1000); this.last = t;
    if (this.mode === 'inspect' && this.sel) return this.updateInspect();
    if (this.mode !== 'dialogue') this.rig.update(dt, this.ren.camera); else this.ren.camera.position.lerp(this.rig.pos, .2);
    // 高亮 / 近距离提示
    const cam = this.ren.camera; let best = null, bestD = 3.2, bn = null, bnd = 4.5;
    for (const s of this.ren.slots) { if (!s.occ) continue; const d = s.pos.distanceTo(cam.position); if (d < bestD) { bestD = d; best = s; } }
    for (const g of this.npcObjs) { const d = g.position.distanceTo(cam.position); if (d < bnd) { bnd = d; bn = g.userData.npc; } }
    this.nearSlot = best; this.nearNpc = bn;
    for (const s of this.ren.slots) if (s.Look) s.Look.visible = (s === best);
    const hint = bn ? `E 与 ${bn.name} 交谈（${bn.role}）` : best ? `E 查看 ${getCatalogItem(best.occ.id).name}` : '';
    const he = $('hint'); he.textContent = hint; he.style.opacity = hint ? 1 : 0;
    // 灯光位置跟随天花板中央
    this.ren.spot.position.set(this.rig.pos.x, 3.05, this.rig.pos.z); this.ren.spot.target.position.set(this.rig.pos.x, 0, this.rig.pos.z); this.ren.spot.target.updateMatrixWorld();
    this.ren.render();
  },
};

/* ============ 市场 / 议价 / 对话 ============ */
function openShop(item) {
  $('shop').classList.remove('hide'); Game.shopItem = null; Game.hold.visible = false;
  const q = ($('shopQ').value || '').trim();
  const list = CATALOG.filter(c => !q || (c.name + MAKERS[c.maker].name + c.scale + c.colorway).toLowerCase().includes(q));
  const sorted = [...list].sort((a, b) => (marketPrice(b.id, state) / b.basePrice) - (marketPrice(a.id, state) / a.basePrice));
  $('shopList').innerHTML = sorted.map(c => {
    const p = marketPrice(c.id, state), owned = state.owned.filter(o => o.id === c.id).length;
    const rise = p / c.basePrice;
    return `<div class="row${Game.selShop === c.id ? ' on' : ''}" data-id="${c.id}"><div class="r1"><b>${c.name}</b> <span class="tag">${c.scale}</span>${owned ? ` <span class="tag">已藏×${owned}</span>` : ''}</div>
      <div class="r2">${MAKERS[c.maker].name} · ${c.year} · ${c.edition ? '限量 ' + c.edition + ' 台' : '常规款'} · 二级 <b style="color:${rise >= 1 ? '#e08a7f' : '#7fd88a'}">${fmt(p)}</b>（${rise >= 1 ? '+' : ''}${((rise - 1) * 100).toFixed(0)}%）</div></div>`; }).join('');
  $('shopList').querySelectorAll('.row').forEach(r => r.onclick = () => {
    const c = getCatalogItem(r.dataset.id); Game.shopItem = c;
    const p = marketPrice(c.id, state);
    $('shopInfo').innerHTML = `<div class="r1"><b>${c.name}</b></div><div class="r2">${MAKERS[c.maker].name}（${MAKERS[c.maker].country}·${MAKERS[c.maker].tier}）· ${c.colorway}</div>
      <div class="r2">${c.desc}</div><div class="r2">挂牌价 <b id="sp">${fmt(p)}</b></div>
      <div class="r2"><button id="btnTry">查看3D / 议价买入</button></div>`;
    $('btnTry').onclick = () => {
      const price = marketPrice(c.id, state);
      Game.startInspect(c, null); $('shop').classList.add('hide');
      const ok = hagglePanel('买入议价', price, '卖家', accept => {
        if (!accept) return;
        if (state.cash < accept) return toast('资金不足');
        state.cash -= accept; const cond = rollCondition();
        state.owned.push({ uid: 'u' + Date.now(), id: c.id, cond, buy: accept, slot: state.owned.length });
        state.rep += Math.round(accept / 800); state.log.unshift({ d: state.day, t: `以 ${fmt(accept)} 购入 ${MAKERS[c.maker].name} ${c.name}（品相 ${gradeStr(cond.score)}）` });
        Game.exitInspect(); Game.rebuild(); Game.refreshHUD(); Game.updateGallery(); save(); toast('购入成功，已放入展柜');
      });
      if (!ok) toast('卖家不松口，换个时机或加点价。');
    };
  });
}
function hagglePanel(title, price, who, cb) {
  // 返回 true 表示打开面板；用户确认后调用 cb(接受价) 或 cb(null)
  const ov = $('haggle'); ov.classList.remove('hide'); $('hgTitle').textContent = title;
  $('hgInfo').textContent = `${who}报价 ${fmt(price)}，出个价试试（可砍到 ${(price * .6).toFixed(0)} 以下对方会翻脸）`;
  $('hgPrice').value = Math.round(price * .9);
  const close = r => { ov.classList.add('hide'); $('hgOk').onclick = null; $('hgNo').onclick = null; cb(r); };
  $('hgOk').onclick = () => { const v = parseFloat($('hgPrice').value) || 0; if (v <= price * .6) return toast('报价过低，对方脸色变了'); const acc = haggle(v, price); if (!acc) return toast('对方犹豫了一下，没接受。'); close(v); };
  $('hgNo').onclick = () => close(null); return true;
}
function haggle(offer, ask) { const ratio = offer / ask; const p = clamp((ratio - .6) / .4, 0, 1); return Math.random() < Math.pow(p, 1.6) ? offer : null; }

let dctx = null;
function startDialogue(npc) {
  Game.mode = 'dialogue'; Game.input.lookActive = false;
  state.rapport[npc.id] = state.rapport[npc.id] || 0;
  const s = { rep: state.rep, cash: state.cash, day: state.day, rapport: state.rapport, flags: { add: f => { if (!state.flags.includes(f)) state.flags.push(f); } }, inv: state.owned.map(o => o.id) };
  Object.setPrototypeOf(s.flags, Set.prototype);
  s.flags.hasAny = (...f) => f.some(x => s.flags.has(x)); s.flags.count = (...f) => f.filter(x => s.flags.has(x)).length;
  dctx = { npc, node: 'start', s };
  $('dlgName').textContent = npc.name + ' · ' + npc.role;
  $('dlg').classList.remove('hide'); renderDialogue();
}
function renderDialogue() {
  const { npc, node, s } = dctx;
  const N = getNode(npc.id, node, s) || { text: '（他点点头，没有再说什么。）', opts: [{ t: '（离开）', to: null }] };
  const pool = Array.isArray(N) ? N : [N]; const nd = pool[Math.floor(Math.random() * pool.length)] || pool[0];
  const rap = state.rapport[npc.id] || 0;
  $('dlgBody').innerHTML = `<p class="dt">${nd.text}</p><div class="rap">好感 <b>${rap}</b></div>`;
  const vis = nd.opts.filter(o => !o.cond || o.cond(s));
  vis.forEach(o => { const b = document.createElement('button'); b.textContent = o.t + (o.rap ? `（好感+${o.rap}）` : ''); b.onclick = () => {
      const had = { vip: s.flags.has('vip_order'), num: s.flags.has('number_07'), dmh: s.flags.has('got_dmh_p4') };
      if (o.effect) o.effect(s);
      // 对话奖励的藏品自动入柜
      if ((s.flags.has('got_dmh_p4') && !had.dmh) || (s.flags.has('vip_order') && !had.vip) || (s.flags.has('number_07') && !had.num)) {
        const gift = s.flags.has('number_07') ? 'mr-pista' : s.flags.has('vip_order') ? 'bbr-roma' : 'dmh-lancia';
        if (getCatalogItem(gift) && !state.owned.some(x => x.id === gift)) {
          state.owned.push({ uid: 'u' + Date.now(), id: gift, cond: rollCondition(), buy: 0, slot: state.owned.length });
          toast('获得藏品，已放入展柜：' + getCatalogItem(gift).name);
        }
      }
      state.rapport[npc.id] = (state.rapport[npc.id] || 0) + (o.rap || 0); state.rep = s.rep; state.cash = s.cash;
      if (o.to) { dctx.node = o.to; renderDialogue(); } else closeDialogue();
    }; $('dlgBody').appendChild(b); });
  if (!vis.length) { const b = document.createElement('button'); b.textContent = '（离开）'; b.onclick = closeDialogue; $('dlgBody').appendChild(b); }
}
function closeDialogue() { if (dctx) { save(); Game.refreshHUD(); } Game.mode = 'walk'; Game.input.lookActive = true; dctx = null; $('dlg').classList.add('hide'); }

/* ============ 提示 ============ */
let tt = null;
function toast(msg) { const e = $('toast'); e.textContent = msg; e.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => e.style.opacity = 0, 3200); }
addEventListener('keydown', e => {
  if (e.code === 'KeyE') Game.interact();
  if (e.code === 'Escape') { Game.exitInspect(); closeDialogue(); $('shop').classList.add('hide'); $('menu').classList.add('hide'); }
  if (e.code === 'Tab') { e.preventDefault(); $('menu').classList.toggle('hide'); Game.renderMenu(); }
  if (e.code === 'KeyN' && Game.mode === 'walk') { advanceDay(state); Game.afterDay(); }
  if (e.code === 'KeyF' && Game.mode === 'walk') $('light').classList.toggle('hide');
});
$('view').addEventListener('click', () => { if (Game.input && !Game.input.lookActive) Game.input.lookActive = true; });
Game.init();
