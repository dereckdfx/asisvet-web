import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const { Vector3, Group, Mesh, Color } = THREE;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (dt, k) => 1 - Math.pow(k, dt);

/* ---------------- background aurora (half-res) ---------------- */
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const auroraFrag = (oct) => `
  uniform float uTime, uScroll, uIntro, uLinear, uWarm; uniform vec2 uRes, uMouse; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<${oct};i++){ v += a*n(p); p = p*2.03 + 7.1; a *= .5; } return v; }
  void main(){
    vec2 uv = vUv; vec2 p = uv - .5; p.x *= uRes.x / uRes.y;
    float ang = -.42 + uScroll * 1.1 + uMouse.x * .05;
    p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
    float t = uTime * .045;
    vec3 col = vec3(.012, .058, .047);
    for(int i=0;i<3;i++){
      float fi = float(i);
      float y = .23 * sin(p.x * 1.6 + t * 3. + fi * 1.9 + uScroll * 4.) + .3 * (fbm(vec2(p.x * 1.2 + t + fi * 3.1, t * .6 + fi)) - .5) + (fi - 1.) * .07 + uMouse.y * .03;
      float d = abs(p.y - y);
      float band = exp(-d * 5.5) * .3;
      float core = exp(-d * 70.) * .8;
      float fil = pow(.5 + .5 * sin((p.y - y) * 160. + fbm(p * 2.5 + t * 2.) * 9.), 10.) * exp(-d * 9.) * .45;
      vec3 c = mix(vec3(.3, .92, .72), vec3(.8, 1., .42), fi / 2.);
      c = mix(c, vec3(1., .45, .42), uWarm * (1. - fi * .3));
      float flick = .65 + .35 * sin(p.x * 2.3 + t * 6. + fi * 2.);
      col += c * (band + core + fil) * flick * .5;
    }
    float v = smoothstep(1.25, .15, length((uv - vec2(.62, .52)) * vec2(1., 1.2)));
    col *= mix(.35, 1., v) * uIntro;
    if (uLinear > .5) col = pow(col, vec3(2.2));
    gl_FragColor = vec4(col, 1.);
  }`;

/* ---------------- shapes ---------------- */
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-0.15, -0.75, -1.0, -0.25, -1.0, 0.25);
  s.bezierCurveTo(-1.0, 0.75, -0.45, 0.95, 0, 0.5);
  s.bezierCurveTo(0.45, 0.95, 1.0, 0.75, 1.0, 0.25);
  s.bezierCurveTo(1.0, -0.25, 0.15, -0.75, 0, -0.9);
  return s;
}
function starShape(r1 = 1, r2 = 0.45) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? r2 : r1; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return s;
}
function roundRect(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function crossShape() {
  const s = new THREE.Shape(); const a = 0.32, b = 0.95;
  s.moveTo(-a, b); s.lineTo(a, b); s.lineTo(a, a); s.lineTo(b, a); s.lineTo(b, -a); s.lineTo(a, -a); s.lineTo(a, -b); s.lineTo(-a, -b); s.lineTo(-a, -a); s.lineTo(-b, -a); s.lineTo(-b, a); s.lineTo(-a, a); s.lineTo(-a, b);
  return s;
}
function pawShapes() {
  const e = (x, y, rx, ry) => { const s = new THREE.Shape(); s.absellipse(x, y, rx, ry, 0, Math.PI * 2, false, 0); return s; };
  return [e(0, -0.32, 0.5, 0.42), e(-0.58, 0.18, 0.2, 0.26), e(-0.22, 0.52, 0.2, 0.27), e(0.22, 0.52, 0.2, 0.27), e(0.58, 0.18, 0.2, 0.26)];
}
function bubbleShape() {
  const s = roundRect(2.2, 1.4, 0.55);
  const t = new THREE.Shape(); t.moveTo(-0.7, -0.6); t.lineTo(-1.05, -1.1); t.lineTo(-0.25, -0.62); t.lineTo(-0.7, -0.6);
  return [s, t];
}
const ext = (shapes, depth, bevel, seg = 4, curve = 24) => {
  const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: curve });
  g.center(); g.computeVertexNormals(); return g;
};

export function createScene(canvas, opts = {}) {
  const tier = opts.tier || 'mid';
  const low = tier === 'low';
  const mobile = () => innerWidth < 820;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier !== 'high', alpha: false, powerPreference: 'high-performance' });
  let dpr = Math.min(devicePixelRatio || 1, tier === 'high' ? 1.5 : low ? 1 : 1.35);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.autoClear = false;

  const seg = low ? 18 : 32;
  const SPH = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));

  /* bg */
  const bgRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  const bgScene = new THREE.Scene(); const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const bgMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: auroraFrag(low ? 3 : 5), depthTest: false, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uScroll: { value: 0 }, uIntro: { value: 0 }, uLinear: { value: 0 }, uWarm: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() } } });
  const bgMesh = new Mesh(tri, bgMat); bgMesh.frustumCulled = false; bgScene.add(bgMesh);
  const copyScene = new THREE.Scene();
  const copyMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: 'uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tMap, vUv); }', depthTest: false, depthWrite: false, uniforms: { tMap: { value: bgRT.texture } } });
  const copyMesh = new Mesh(tri, copyMat); copyMesh.frustumCulled = false; copyScene.add(copyMesh);

  /* main scene */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x04110e, 11, 26);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xbfffe6, 0x06231c, 0.9));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.8); key.position.set(4, 6, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(0xd4ff7a, 2.4); rim.position.set(-5, 3, -6); scene.add(rim);
  const fillL = new THREE.PointLight(0x5ef2c2, 6, 14, 1.6); scene.add(fillL);

  /* materials */
  const M = {
    fur: new THREE.MeshPhysicalMaterial({ color: 0xd99a5b, roughness: 0.78, sheen: 1, sheenRoughness: 0.45, sheenColor: new Color(0xe8c49a) }),
    furDark: new THREE.MeshPhysicalMaterial({ color: 0x7a4a2c, roughness: 0.8, sheen: 1, sheenRoughness: 0.5, sheenColor: new Color(0xc98a5a) }),
    cream: new THREE.MeshPhysicalMaterial({ color: 0xe6d6bb, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new Color(0xd8cbb4) }),
    cat: new THREE.MeshPhysicalMaterial({ color: 0x9aa6b8, roughness: 0.78, sheen: 1, sheenRoughness: 0.45, sheenColor: new Color(0xc3cde0) }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xdfe5ea, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new Color(0xcfd8e0) }),
    pink: new THREE.MeshPhysicalMaterial({ color: 0xff9aa8, roughness: 0.5, clearcoat: 0.6 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    catEye: new THREE.MeshPhysicalMaterial({ color: 0xb9f06a, emissive: 0x4f7a12, emissiveIntensity: 0.6, roughness: 0.1, clearcoat: 1 }),
    lime: new THREE.MeshPhysicalMaterial({ color: 0xd4ff7a, emissive: 0x9ccf3a, emissiveIntensity: 0.25, roughness: 0.25, clearcoat: 1 }),
    gold: new THREE.MeshPhysicalMaterial({ color: 0xffd76a, metalness: 0.6, roughness: 0.22, clearcoat: 1, emissive: 0x6b4a00, emissiveIntensity: 0.25 }),
    metal: new THREE.MeshPhysicalMaterial({ color: 0xcfd8dc, metalness: 1, roughness: 0.22 }),
    irid: new THREE.MeshPhysicalMaterial({ color: 0xbff7e6, metalness: 0.15, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 820, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.92 }),
    iridLime: new THREE.MeshPhysicalMaterial({ color: 0xd4ff7a, metalness: 0.2, roughness: 0.14, iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 900, clearcoat: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xc9fff0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, iridescence: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    coral: new THREE.MeshPhysicalMaterial({ color: 0xff5f63, emissive: 0xb0141c, emissiveIntensity: 0.35, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.4, sheenColor: new Color(0xffb0b0) }),
    ecg: new THREE.MeshBasicMaterial({ color: new Color(0xd4ff7a).multiplyScalar(2.2), toneMapped: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b2620, roughness: 0.9 }),
    block: new THREE.MeshStandardMaterial({ color: 0x123a31, roughness: 0.55, metalness: 0.1 }),
  };
  const mesh = (geo, mat, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) => { const m = new Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); return m; };
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const contact = (w, d) => { const m = new Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; };
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

  /* ---------- characters ---------- */
  function makeEye(mat, pupil) {
    const g = new Group();
    g.add(mesh(SPH, mat, [0, 0, 0], pupil ? [0.085, 0.1, 0.05] : [0.075, 0.088, 0.05]));
    if (pupil) g.add(mesh(SPH, M.black, [0, 0, 0.032], [0.026, 0.075, 0.025]));
    g.add(mesh(SPH, M.shine, [0.025, 0.035, 0.045], [0.022, 0.022, 0.012]));
    return g;
  }
  function makeDog() {
    const d = new Group(); const body = new Group(); d.add(body);
    body.add(mesh(SPH, M.fur, [0, 0.85, 0], [0.72, 0.85, 0.66]));
    body.add(mesh(SPH, M.cream, [0, 0.95, 0.36], [0.42, 0.56, 0.34]));
    for (const sx of [-1, 1]) {
      body.add(mesh(SPH, M.fur, [sx * 0.48, 0.42, -0.05], [0.34, 0.36, 0.46]));
      body.add(mesh(SPH, M.cream, [sx * 0.52, 0.08, 0.26], [0.2, 0.1, 0.28]));
      body.add(mesh(new THREE.CapsuleGeometry(0.13, 0.5, 6, 16), M.fur, [sx * 0.24, 0.42, 0.42]));
      body.add(mesh(SPH, M.cream, [sx * 0.24, 0.08, 0.52], [0.17, 0.1, 0.22]));
    }
    const tail = new Group(); tail.position.set(0, 0.42, -0.58); tail.add(mesh(new THREE.CapsuleGeometry(0.085, 0.5, 6, 12), M.fur, [0, 0.3, -0.1], [1, 1, 1], [-0.5, 0, 0])); body.add(tail);
    body.add(mesh(new THREE.TorusGeometry(0.33, 0.05, 12, 40), M.lime, [0, 1.42, 0.08], [1, 1, 1], [1.35, 0, 0]));
    body.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 24), M.gold, [0, 1.25, 0.4], [1, 1, 1], [1.4, 0, 0]));
    const head = new Group(); head.position.set(0, 1.8, 0.12); d.add(head);
    head.add(mesh(SPH, M.fur, [0, 0, 0], [0.52, 0.48, 0.5]));
    head.add(mesh(SPH, M.fur, [0, 0.12, -0.05], [0.44, 0.4, 0.42]));
    head.add(mesh(SPH, M.cream, [0, -0.13, 0.36], [0.29, 0.21, 0.27]));
    head.add(mesh(SPH, M.black, [0, -0.05, 0.62], [0.09, 0.065, 0.06]));
    const tongue = mesh(SPH, M.pink, [0, -0.3, 0.5], [0.08, 0.05, 0.07]); head.add(tongue);
    const eyes = [];
    for (const sx of [-1, 1]) {
      const e = makeEye(M.black, false); e.position.set(sx * 0.2, 0.08, 0.41); head.add(e); eyes.push(e);
      const ear = new Group(); ear.position.set(sx * 0.42, 0.22, -0.02); ear.rotation.z = sx * 0.28;
      ear.add(mesh(SPH, M.furDark, [0, -0.3, 0], [0.14, 0.36, 0.24])); head.add(ear); ear.userData.sx = sx; eyes.push(ear);
    }
    d.add(contact(2.2, 1.8));
    return { root: d, body, head, tail, eyes: eyes.filter((x, i) => i % 2 === 0), ears: eyes.filter((x, i) => i % 2 === 1), tongue };
  }
  function makeCat() {
    const c = new Group(); const body = new Group(); c.add(body);
    body.add(mesh(SPH, M.cat, [0, 0.72, 0], [0.55, 0.74, 0.5]));
    body.add(mesh(SPH, M.white, [0, 0.78, 0.3], [0.32, 0.46, 0.24]));
    for (const sx of [-1, 1]) {
      body.add(mesh(SPH, M.cat, [sx * 0.37, 0.34, -0.05], [0.28, 0.3, 0.38]));
      body.add(mesh(new THREE.CapsuleGeometry(0.1, 0.42, 6, 14), M.cat, [sx * 0.18, 0.33, 0.3]));
      body.add(mesh(SPH, M.white, [sx * 0.18, 0.06, 0.36], [0.13, 0.08, 0.16]));
    }
    const tail = new Group(); tail.position.set(0, 0.15, -0.42);
    const curve = new THREE.CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0.35, 0.02, -0.05), new Vector3(0.62, 0.35, 0), new Vector3(0.6, 0.85, 0.05), new Vector3(0.45, 1.05, 0.1)]);
    tail.add(new Mesh(new THREE.TubeGeometry(curve, 40, 0.07, 10, false), M.cat));
    tail.add(mesh(SPH, M.cat, [0.45, 1.05, 0.1], [0.07, 0.07, 0.07])); body.add(tail);
    const head = new Group(); head.position.set(0, 1.5, 0.08); c.add(head);
    head.add(mesh(SPH, M.cat, [0, 0, 0], [0.47, 0.4, 0.42]));
    head.add(mesh(SPH, M.white, [0, -0.13, 0.3], [0.21, 0.13, 0.15]));
    head.add(mesh(SPH, M.pink, [0, -0.05, 0.43], [0.05, 0.035, 0.03]));
    const eyes = [], ears = [];
    const cone = new THREE.ConeGeometry(0.16, 0.32, 24);
    for (const sx of [-1, 1]) {
      const e = makeEye(M.catEye, true); e.position.set(sx * 0.17, 0.05, 0.35); head.add(e); eyes.push(e);
      const ear = new Group(); ear.position.set(sx * 0.26, 0.32, 0); ear.rotation.z = -sx * 0.32;
      ear.add(mesh(cone, M.cat)); ear.add(mesh(cone, M.pink, [0, -0.02, 0.05], [0.6, 0.7, 0.4])); head.add(ear); ears.push(ear);
    }
    const wp = [];
    for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) { wp.push(sx * 0.16, -0.1, 0.4, sx * 0.62, -0.1 + k * 0.07, 0.36 + k * 0.02); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    head.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })));
    c.add(contact(1.8, 1.5));
    return { root: c, body, head, tail, eyes, ears };
  }

  /* ---------- icons ---------- */
  function makeIcon(type) {
    const g = new Group();
    if (type === 'bone') {
      g.add(mesh(new THREE.CapsuleGeometry(0.12, 0.8, 6, 16), M.irid, [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]));
      for (const x of [-0.5, 0.5]) for (const y of [-0.12, 0.12]) g.add(mesh(SPH, M.irid, [x, y, 0], [0.17, 0.17, 0.17]));
    } else if (type === 'pill') {
      const half = new THREE.CylinderGeometry(0.2, 0.2, 0.32, 28, 1, true);
      const cap = new THREE.SphereGeometry(0.2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      const a = new Group(); a.add(mesh(half, M.iridLime, [0, 0.16, 0])); a.add(mesh(cap, M.iridLime, [0, 0.32, 0]));
      const b = new Group(); b.add(mesh(half, M.white, [0, -0.16, 0])); b.add(mesh(cap, M.white, [0, -0.32, 0], [1, -1, 1]));
      g.add(a, b); g.rotation.z = 0.8;
    } else if (type === 'heart') {
      g.add(mesh(ext(heartShape(), 0.3, 0.1), M.coral, [0, 0, 0], [0.42, 0.42, 0.42]));
    } else if (type === 'syringe') {
      g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 28, 1, true), M.glass));
      g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 20), M.ecg, [0, -0.15, 0]));
      g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 12), M.metal, [0, 0.6, 0]));
      g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24), M.metal, [0, 0.9, 0]));
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.14), M.metal, [0, 0.46, 0]));
      g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 8), M.metal, [0, -0.67, 0]));
      g.rotation.z = -0.9;
    } else if (type === 'steth') {
      const curve = new THREE.CatmullRomCurve3([new Vector3(-0.35, 0.6, 0), new Vector3(-0.4, 0.1, 0), new Vector3(0, -0.25, 0), new Vector3(0.4, 0.1, 0), new Vector3(0.35, 0.6, 0)]);
      g.add(new Mesh(new THREE.TubeGeometry(curve, 48, 0.035, 10), M.iridLime));
      const c2 = new THREE.CatmullRomCurve3([new Vector3(0, -0.25, 0), new Vector3(0.1, -0.55, 0.05), new Vector3(0.35, -0.7, 0.1)]);
      g.add(new Mesh(new THREE.TubeGeometry(c2, 24, 0.035, 10), M.iridLime));
      g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 32), M.metal, [0.38, -0.74, 0.1], [1, 1, 1], [Math.PI / 2, 0, 0]));
      for (const x of [-0.35, 0.35]) g.add(mesh(SPH, M.black, [x, 0.62, 0], [0.05, 0.05, 0.05]));
    } else if (type === 'paw') {
      g.add(mesh(ext(pawShapes(), 0.16, 0.06), M.iridLime, [0, 0, 0], [0.55, 0.55, 0.55]));
    } else if (type === 'cross') {
      g.add(mesh(ext(crossShape(), 0.28, 0.08, 3, 4), M.irid, [0, 0, 0], [0.45, 0.45, 0.45]));
    } else if (type === 'star') {
      g.add(mesh(ext(starShape(), 0.22, 0.07, 3, 4), M.gold, [0, 0, 0], [0.4, 0.4, 0.4]));
    }
    return g;
  }

  /* ---------- stations ---------- */
  const STATIONS = 8;
  const stations = [];
  const stationPos = (i) => new Vector3(i * 8, -i * 2.4, (i % 2 ? -2.5 : 0));
  for (let i = 0; i < STATIONS; i++) { const g = new Group(); g.position.copy(stationPos(i)); g.rotation.y = (i % 2 ? 0.25 : -0.25); scene.add(g); stations.push({ g, update: () => {}, view: { dist: 7.2, up: 0.45, look: new Vector3() } }); }

  // 0 hero: dog + cat
  const dog = makeDog(); const cat = makeCat();
  dog.root.position.set(-0.75, -1.3, 0); dog.root.rotation.y = 0.28;
  cat.root.position.set(0.95, -1.3, 0.25); cat.root.rotation.y = -0.35; cat.root.scale.setScalar(0.95);
  stations[0].g.add(dog.root, cat.root);
  const heroIcons = ['bone', 'heart', 'pill', 'paw'].map((t, k) => { const ic = makeIcon(t); ic.scale.setScalar(0.55); stations[0].g.add(ic); return { ic, k }; });
  const blink = { dog: 2 + Math.random() * 3, cat: 3 + Math.random() * 3 };
  let wagBoost = 0;
  stations[0].update = (t, dt, st) => {
    const br = 1 + Math.sin(t * 1.5) * 0.018;
    dog.body.scale.set(1 + (br - 1) * 0.5, br, 1 + (br - 1) * 0.5);
    cat.body.scale.set(1 + (Math.sin(t * 1.3 + 1) * 0.016) * 0.5, 1 + Math.sin(t * 1.3 + 1) * 0.016, 1);
    const ty = st.mx * 0.55, tx = -st.my * 0.3;
    dog.head.rotation.y = lerp(dog.head.rotation.y, ty - 0.18, damp(dt, 0.08));
    dog.head.rotation.x = lerp(dog.head.rotation.x, tx + Math.sin(t * 0.7) * 0.04, damp(dt, 0.08));
    dog.head.rotation.z = Math.sin(t * 0.5) * 0.08;
    cat.head.rotation.y = lerp(cat.head.rotation.y, ty + 0.2, damp(dt, 0.12));
    cat.head.rotation.x = lerp(cat.head.rotation.x, tx, damp(dt, 0.12));
    cat.head.rotation.z = Math.sin(t * 0.4 + 2) * 0.1;
    dog.head.position.y = 1.8 + Math.sin(t * 1.5) * 0.015;
    wagBoost = Math.max(0, wagBoost - dt * 0.4);
    dog.tail.rotation.z = Math.sin(t * (3 + wagBoost * 5)) * (0.35 + wagBoost * 0.3);
    cat.tail.rotation.y = Math.sin(t * 0.8) * 0.35; cat.tail.rotation.z = Math.sin(t * 0.6) * 0.12;
    dog.tongue.scale.y = 0.05 + Math.max(0, Math.sin(t * 3)) * 0.015;
    for (const [who, obj] of [['dog', dog], ['cat', cat]]) {
      blink[who] -= dt;
      let s = 1; if (blink[who] < 0) { s = Math.abs(Math.cos(Math.min(1, -blink[who] / 0.18) * Math.PI)); if (blink[who] < -0.18) blink[who] = 2.5 + Math.random() * 4; }
      obj.eyes.forEach((e) => (e.scale.y = Math.max(0.08, s)));
    }
    dog.ears.forEach((e) => (e.rotation.z = e.userData.sx * (0.28 + Math.sin(t * 0.9 + e.userData.sx) * 0.05)));
    cat.ears.forEach((e, k) => (e.rotation.x = Math.max(0, Math.sin(t * 0.37 + k * 3) - 0.92) * 3));
    heroIcons.forEach(({ ic, k }) => {
      const a = t * 0.18 + k * (Math.PI / 2);
      ic.position.set(Math.cos(a) * 2.5, 1.1 + Math.sin(t * 0.6 + k) * 0.3 + (k % 2) * 0.5, Math.sin(a) * 0.9 - 1.6);
      ic.rotation.set(t * 0.3 + k, t * 0.4 + k, 0);
    });
  };

  // 1 services carousel
  const carousel = new Group(); carousel.rotation.x = 0.1; stations[1].g.add(carousel);
  const cards = [];
  const cardBox = new THREE.BoxGeometry(1.3, 1.7, 0.05);
  const cardPlane = new THREE.PlaneGeometry(1.3, 1.7);
  const N_CARDS = 8, RAD = 2.35;
  for (let k = 0; k < N_CARDS; k++) {
    const holder = new Group(); const a = (k / N_CARDS) * Math.PI * 2;
    holder.position.set(Math.sin(a) * RAD, 0, Math.cos(a) * RAD); holder.rotation.y = a;
    holder.add(new Mesh(cardBox, M.glass));
    const face = new Mesh(cardPlane, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, toneMapped: false }));
    face.position.z = 0.03; holder.add(face); carousel.add(holder); cards.push({ holder, face });
  }
  let svcTarget = null, carRot = 0;
  function drawCards(services) {
    services.forEach((s, k) => {
      const c = document.createElement('canvas'); c.width = 390; c.height = 510; const g = c.getContext('2d');
      const r = 34; g.beginPath(); g.roundRect(6, 6, 378, 498, r); g.fillStyle = 'rgba(8,30,24,0.88)'; g.fill();
      g.lineWidth = 2; g.strokeStyle = 'rgba(212,255,122,0.45)'; g.stroke();
      const gr = g.createRadialGradient(300, 60, 10, 300, 60, 260); gr.addColorStop(0, 'rgba(212,255,122,.18)'); gr.addColorStop(1, 'rgba(212,255,122,0)'); g.fillStyle = gr; g.fill();
      g.fillStyle = 'rgba(234,246,240,.45)'; g.font = '500 22px "JetBrains Mono", monospace'; g.fillText('0' + (k + 1), 36, 58);
      g.fillStyle = 'rgba(212,255,122,.12)'; g.beginPath(); g.roundRect(36, 160, 96, 96, 24); g.fill();
      g.fillStyle = '#eaf6f0'; g.font = '500 40px "Inter Tight", system-ui, sans-serif';
      const words = s.title.split(' '); let line = '', y = 330; const lines = [];
      for (const w of words) { if (g.measureText(line + w).width > 310) { lines.push(line.trim()); line = ''; } line += w + ' '; } lines.push(line.trim());
      lines.forEach((l, i) => g.fillText(l, 36, y + i * 48));
      g.fillStyle = '#d4ff7a'; g.font = '500 22px "Inter Tight", system-ui, sans-serif'; g.fillText('Pregunta por WhatsApp →', 36, 462);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const done = () => { tex.needsUpdate = true; cards[k].face.material.map = tex; cards[k].face.material.needsUpdate = true; };
      if (s.svg) {
        const img = new Image();
        img.onload = () => { g.drawImage(img, 56, 180, 56, 56); done(); };
        img.onerror = done;
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg);
      } else done();
    });
  }
  stations[1].update = (t, dt, st) => {
    const target = svcTarget === null ? t * 0.12 : -(svcTarget / N_CARDS) * Math.PI * 2;
    if (svcTarget === null) carRot = lerp(carRot, target, damp(dt, 0.5));
    else { let d = target - carRot; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; carRot += d * damp(dt, 0.15); }
    carousel.rotation.y = carRot;
    carousel.position.y = Math.sin(t * 0.5) * 0.08;
    cards.forEach(({ holder, face }, k) => {
      const wp = holder.getWorldPosition(tmpV); const facing = clamp01((wp.z - stations[1].g.position.z + RAD) / (RAD * 2));
      face.material.opacity = 0.25 + facing * 0.75;
      holder.position.y = Math.sin(t * 0.7 + k) * 0.06;
    });
  };

  // 2 nosotros: floating icon cluster
  const cluster = ['bone', 'pill', 'syringe', 'steth', 'heart', 'paw', 'cross', 'pill', 'bone', 'heart'].map((tp, k) => {
    const ic = makeIcon(tp); const a = (k / 10) * Math.PI * 2;
    const base = new Vector3(Math.cos(a) * (1.1 + (k % 3) * 0.55), Math.sin(a * 1.3) * 1.1, Math.sin(a) * 1.0);
    ic.scale.setScalar(0.75 + (k % 3) * 0.12); stations[2].g.add(ic); return { ic, base, k };
  });
  const orb = mesh(new THREE.IcosahedronGeometry(0.75, low ? 3 : 6), M.irid); stations[2].g.add(orb);
  stations[2].update = (t, dt, st) => {
    cluster.forEach(({ ic, base, k }) => {
      ic.position.set(base.x + Math.sin(t * 0.4 + k) * 0.15 + st.mx * 0.15 * (k % 3), base.y + Math.sin(t * 0.55 + k * 1.7) * 0.22 + st.my * 0.1, base.z + Math.cos(t * 0.35 + k) * 0.15);
      ic.rotation.set(t * 0.25 + k, t * 0.32 + k * 2, Math.sin(t * 0.3 + k) * 0.4);
    });
    orb.rotation.set(t * 0.1, t * 0.15, 0); orb.scale.setScalar(1 + Math.sin(t * 1.2) * 0.03);
  };

  // 3 urgencias: heart + ECG
  const heart = mesh(ext(heartShape(), 0.55, 0.16, 6, 32), M.coral, [0, 0.15, 0], [1.05, 1.05, 1.05]); stations[3].g.add(heart);
  const ecgPts = []; const ecgShape = [[-2.6, 0], [-1.2, 0], [-1.0, 0.12], [-0.8, 0], [-0.55, 0], [-0.45, -0.2], [-0.3, 1.1], [-0.15, -0.55], [0, 0], [0.35, 0], [0.6, 0.28], [0.85, 0], [2.6, 0]];
  ecgShape.forEach(([x, y]) => ecgPts.push(new Vector3(x, y * 0.8 - 1.45, 0.75)));
  const ecgCurve = new THREE.CurvePath(); for (let k = 0; k < ecgPts.length - 1; k++) ecgCurve.add(new THREE.LineCurve3(ecgPts[k], ecgPts[k + 1]));
  const ECG_SEG = 260, ECG_RAD = 8;
  const ecgGeo = new THREE.TubeGeometry(ecgCurve, ECG_SEG, 0.028, ECG_RAD, false);
  const ecg = new Mesh(ecgGeo, M.ecg); stations[3].g.add(ecg);
  const ecgDot = mesh(SPH, M.ecg, [0, 0, 0], [0.07, 0.07, 0.07]); stations[3].g.add(ecgDot);
  const rings = [0, 1, 2].map(() => { const m = new Mesh(new THREE.TorusGeometry(1.25, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: 0xff8a7a, transparent: true, opacity: 0, toneMapped: false })); stations[3].g.add(m); return m; });
  stations[3].update = (t) => {
    const ph = (t * 0.9) % 1; // ~54 bpm, gentle
    const beat = Math.exp(-Math.pow((ph - 0.1) / 0.05, 2)) * 0.09 + Math.exp(-Math.pow((ph - 0.28) / 0.06, 2)) * 0.06;
    heart.scale.setScalar(1.05 + beat); heart.rotation.y = Math.sin(t * 0.4) * 0.35; heart.position.y = 0.15 + Math.sin(t * 0.6) * 0.06;
    const draw = (t * 0.35) % 1.3; const prog = clamp01(draw);
    ecgGeo.setDrawRange(0, Math.floor(prog * ECG_SEG) * ECG_RAD * 6);
    ecgDot.position.copy(ecgCurve.getPointAt(Math.min(0.999, prog)));
    ecgDot.visible = draw < 1;
    rings.forEach((r, k) => { const p = ((t * 0.25) + k / 3) % 1; r.scale.setScalar(0.6 + p * 1.2); r.material.opacity = Math.sin(p * Math.PI) * 0.5; r.position.z = -0.2; });
  };

  // 4 horario: 3D clock
  const clock = new Group(); stations[4].g.add(clock);
  clock.add(mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.18, 72), M.glass, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  clock.add(mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.05, 72), M.dark, [0, 0, -0.08], [1, 1, 1], [Math.PI / 2, 0, 0]));
  clock.add(mesh(new THREE.TorusGeometry(1.5, 0.09, 20, 96), M.iridLime));
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; clock.add(mesh(new THREE.BoxGeometry(k % 3 ? 0.05 : 0.09, k % 3 ? 0.16 : 0.28, 0.06), k % 3 ? M.metal : M.lime, [Math.sin(a) * 1.18, Math.cos(a) * 1.18, 0.02], [1, 1, 1], [0, 0, -a])); }
  const hand = (len, w, mat, z) => { const p = new Group(); p.position.z = z; p.add(mesh(new THREE.BoxGeometry(w, len, 0.04), mat, [0, len / 2 - 0.12, 0])); clock.add(p); return p; };
  const hH = hand(0.75, 0.09, M.white, 0.06), hM = hand(1.05, 0.06, M.white, 0.1), hS = hand(1.15, 0.022, M.coral, 0.14);
  clock.add(mesh(SPH, M.lime, [0, 0, 0.16], [0.08, 0.08, 0.05]));
  stations[4].update = (t) => {
    const n = mxTime(); const s = n.s + (performance.now() % 1000) / 1000;
    hS.rotation.z = -(s / 60) * Math.PI * 2; hM.rotation.z = -((n.m + s / 60) / 60) * Math.PI * 2; hH.rotation.z = -(((n.h % 12) + n.m / 60) / 12) * Math.PI * 2;
    clock.rotation.y = Math.sin(t * 0.3) * 0.35; clock.rotation.x = Math.sin(t * 0.23) * 0.12; clock.position.y = Math.sin(t * 0.5) * 0.08;
  };

  // 5 map + pin
  const map = new Group(); stations[5].g.add(map); map.position.y = -0.9;
  map.add(mesh(new THREE.BoxGeometry(6.4, 0.08, 6.4), M.dark, [0, -0.04, 0]));
  const blocks = []; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { if (x === 0 && z === 0) continue; if (Math.abs(x) === 3 && Math.abs(z) === 3) continue; blocks.push([x * 0.86, z * 0.86, 0.12 + Math.random() * (Math.abs(x) + Math.abs(z) < 2 ? 0.25 : 0.7)]); }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 1, 0.62), M.block, blocks.length);
  const mtx = new THREE.Matrix4();
  blocks.forEach(([x, z, h], k) => { mtx.compose(new Vector3(x, h / 2, z), new THREE.Quaternion(), new Vector3(1, h, 1)); inst.setMatrixAt(k, mtx); });
  map.add(inst);
  const roads = new THREE.MeshBasicMaterial({ color: 0x1f5a4b, toneMapped: false });
  for (let k = -3; k <= 3; k++) { map.add(mesh(new THREE.BoxGeometry(6.2, 0.012, 0.06), roads, [0, 0.005, k * 0.86 + 0.43])); map.add(mesh(new THREE.BoxGeometry(0.06, 0.012, 6.2), roads, [k * 0.86 + 0.43, 0.005, 0])); }
  map.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 40), M.lime, [0, 0.02, 0]));
  const pin = new Group(); map.add(pin);
  pin.add(mesh(SPH, M.coral, [0, 1.05, 0], [0.34, 0.34, 0.34]));
  pin.add(mesh(new THREE.ConeGeometry(0.3, 0.75, 40), M.coral, [0, 0.62, 0], [1, 1, 1], [Math.PI, 0, 0]));
  pin.add(mesh(SPH, M.white, [0, 1.05, 0.26], [0.12, 0.12, 0.1]));
  const pinShadow = contact(0.9, 0.9); pinShadow.position.y = 0.05; map.add(pinShadow);
  const ripple = new Mesh(new THREE.RingGeometry(0.3, 0.34, 64), new THREE.MeshBasicMaterial({ color: 0xd4ff7a, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide })); ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.06; map.add(ripple);
  let pinT = 0;
  stations[5].update = (t, dt) => {
    pinT += dt;
    const fall = clamp01(pinT / 1.4);
    const bounce = (x) => { const n1 = 7.5625, d1 = 2.75; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75; if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375; return n1 * (x -= 2.625 / d1) * x + 0.984375; };
    pin.position.y = (1 - bounce(fall)) * 4 + (fall >= 1 ? Math.sin((pinT - 1.4) * 1.6) * 0.08 + 0.08 : 0);
    pin.rotation.y = t * 0.6;
    pinShadow.scale.setScalar(0.5 + 0.5 * (1 - pin.position.y / 4));
    const rp = ((pinT - 1.0) * 0.5) % 1; ripple.scale.setScalar(1 + Math.max(0, rp) * 5); ripple.material.opacity = pinT > 1 ? (1 - rp) * 0.6 : 0;
    map.rotation.y = Math.sin(t * 0.15) * 0.25;
  };

  // 6 reviews: stars
  const stars = []; const starGeo = ext(starShape(), 0.25, 0.08, 3, 4);
  const halfMat = M.gold.clone(); const clipPlane = new THREE.Plane(new Vector3(-1, 0, 0), 0); halfMat.clippingPlanes = [clipPlane];
  const dimMat = new THREE.MeshPhysicalMaterial({ color: 0x2c4a40, roughness: 0.4, transparent: true, opacity: 0.6 });
  for (let k = 0; k < 5; k++) {
    const g = new Group(); g.position.set((k - 2) * 1.05, Math.cos((k - 2) * 0.6) * 0.35, 0); stations[6].g.add(g);
    if (k < 4) g.add(mesh(starGeo, M.gold, [0, 0, 0], [0.45, 0.45, 0.45]));
    else { g.add(mesh(starGeo, dimMat, [0, 0, 0], [0.45, 0.45, 0.45])); g.add(mesh(starGeo, halfMat, [0, 0, 0.002], [0.452, 0.452, 0.452])); }
    stars.push(g);
  }
  const sparkGeo = new THREE.BufferGeometry(); const sp = new Float32Array(80 * 3); for (let k = 0; k < sp.length; k++) sp[k] = (Math.random() - 0.5) * (k % 3 === 0 ? 6 : 2.2);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffe08a, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  stations[6].g.add(sparks);
  stations[6].update = (t) => {
    stars.forEach((g, k) => { g.position.y = Math.cos((k - 2) * 0.6) * 0.35 + Math.sin(t * 0.9 + k * 0.7) * 0.12; g.rotation.y = k < 4 ? Math.sin(t * 0.6 + k) * 0.9 : Math.sin(t * 0.5) * 0.2; g.rotation.z = Math.sin(t * 0.4 + k) * 0.1; });
    const w = stars[4].getWorldPosition(tmpV); clipPlane.constant = w.x; clipPlane.normal.set(-1, 0, 0);
    sparks.rotation.y = t * 0.05; sparks.material.opacity = 0.6 + Math.sin(t * 2) * 0.3;
  };

  // 7 agendar: chat bubble + calendar
  const bub = new Group(); stations[7].g.add(bub);
  bub.add(mesh(ext(bubbleShape(), 0.3, 0.1, 4, 24), M.iridLime, [0, 0.1, 0], [0.9, 0.9, 0.9]));
  const dots = [-0.45, 0, 0.45].map((x) => { const m = mesh(SPH, M.black, [x, 0.2, 0.25], [0.12, 0.12, 0.08]); bub.add(m); return m; });
  const cal = new Group(); cal.position.set(1.45, -0.75, -0.4); stations[7].g.add(cal);
  cal.add(mesh(new THREE.BoxGeometry(1.1, 1.1, 0.12), M.white));
  cal.add(mesh(new THREE.BoxGeometry(1.1, 0.3, 0.14), M.coral, [0, 0.42, 0.01]));
  for (let k = 0; k < 9; k++) cal.add(mesh(new THREE.BoxGeometry(0.18, 0.13, 0.02), k === 4 ? M.lime : M.metal, [((k % 3) - 1) * 0.3, 0.05 - Math.floor(k / 3) * 0.22, 0.07]));
  const paw7 = makeIcon('paw'); paw7.position.set(-1.5, -0.8, 0.3); paw7.scale.setScalar(0.8); stations[7].g.add(paw7);
  stations[7].update = (t) => {
    dots.forEach((d, k) => (d.position.y = 0.2 + Math.max(0, Math.sin(t * 3 - k * 0.7)) * 0.12));
    bub.rotation.y = Math.sin(t * 0.4) * 0.3; bub.position.y = Math.sin(t * 0.6) * 0.1;
    cal.rotation.set(Math.sin(t * 0.5) * 0.1, -0.4 + Math.sin(t * 0.3) * 0.2, Math.sin(t * 0.45) * 0.06);
    paw7.rotation.set(Math.sin(t * 0.5) * 0.3, t * 0.4, 0.2);
  };

  /* ambient dust */
  const DUST = low ? 500 : 1600;
  const dg = new THREE.BufferGeometry(); const dp = new Float32Array(DUST * 3);
  for (let k = 0; k < DUST; k++) { dp[k * 3] = -6 + Math.random() * 70; dp[k * 3 + 1] = 6 - Math.random() * 30; dp[k * 3 + 2] = -10 + Math.random() * 14; }
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: 0x9fffd8, size: 0.09, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false }));
  scene.add(dust);

  /* time */
  let mxCache = { h: 0, m: 0, s: 0 }, mxAt = 0;
  function mxTime() {
    const now = Date.now(); if (now - mxAt < 1000) return mxCache; mxAt = now;
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (k) => +p.find((x) => x.type === k).value; mxCache = { h: g('hour') % 24, m: g('minute'), s: g('second') }; return mxCache;
  }

  /* camera views */
  const tmpV = new Vector3(), tmpA = new Vector3(), tmpB = new Vector3(), tA = new Vector3(), tB = new Vector3();
  const views = { 1: { dist: 8.8, up: 0.8 }, 2: { dist: 7.8 }, 5: { dist: 7.6, up: 3.6 }, 6: { dist: 8.8 } };
  function viewFor(i, outPos, outTarget) {
    const st = stations[i]; const v = views[i] || {};
    const mob = mobile();
    const dist = (v.dist || 7.2) * (mob ? 1.32 : 1); const up = v.up ?? 0.45;
    const rotY = st.g.rotation.y;
    const right = new Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
    outTarget.copy(st.g.position);
    if (mob) outTarget.y -= (i === 5 ? 1.9 : 2.0); else { outTarget.addScaledVector(right, i === 0 ? -1.6 : -1.9); if (i === 0) outTarget.y -= 0.35; }
    outPos.set(Math.sin(rotY) * dist, up, Math.cos(rotY) * dist).add(outTarget);
    if (i === 5) outTarget.y -= 0.5;
  }

  /* render pipeline */
  let composer = null, bloom = null, bokeh = null, usePost = tier === 'high';
  function buildPost() {
    composer = new EffectComposer(renderer);
    const bgPass = new RenderPass(copyScene, fsCam); composer.addPass(bgPass);
    const main = new RenderPass(scene, camera); main.clear = false; composer.addPass(main);
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.2, 0.25, 1.9); composer.addPass(bloom);
    bokeh = new BokehPass(scene, camera, { focus: 7.4, aperture: 0.0012, maxblur: 0.004 }); composer.addPass(bokeh);
    composer.addPass(new OutputPass());
  }
  if (usePost) { try { buildPost(); } catch (e) { usePost = false; } }

  let bgScale = low ? 0.35 : 0.5;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < 820 ? 42 : 35; camera.updateProjectionMatrix();
    bgRT.setSize(Math.max(2, Math.round(w * bgScale)), Math.max(2, Math.round(h * bgScale)));
    bgMat.uniforms.uRes.value.set(w, h);
    if (composer) { composer.setPixelRatio(dpr); composer.setSize(w, h); }
  }
  resize(); addEventListener('resize', resize);

  /* state */
  const st = { s: 0, sT: 0, mx: 0, my: 0, mxT: 0, myT: 0, intro: 0, scroll: 0, scrollT: 0, running: true, active: 0 };
  const camPos = new Vector3(), camTgt = new Vector3();
  viewFor(0, camPos, camTgt); camPos.z += 4; camPos.y += 1.5;
  camera.position.copy(camPos);

  let last = performance.now(), frames = 0, slowFrames = 0, t0 = performance.now();
  function frame(now) {
    if (!st.running) return;
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const t = (now - t0) / 1000;
    // adaptive quality
    if (frames < 150) { frames++; if (frames > 20 && dt > 0.033) slowFrames++;
      if (frames === 150 && slowFrames > 60) {
        if (usePost) { usePost = false; } else if (dpr > 1) { dpr = 1; renderer.setPixelRatio(1); bgScale = 0.35; resize(); }
      } }
    st.intro = Math.min(1, st.intro + dt * 0.45);
    st.mx += (st.mxT - st.mx) * damp(dt, 0.06); st.my += (st.myT - st.my) * damp(dt, 0.06);
    st.s += (st.sT - st.s) * damp(dt, 0.02);
    st.scroll += (st.scrollT - st.scroll) * damp(dt, 0.05);

    // station interpolation
    const i0 = Math.max(0, Math.min(STATIONS - 1, Math.floor(st.s))); const i1 = Math.min(STATIONS - 1, i0 + 1);
    const f = st.s - i0; const k = smooth(0.0, 1.0, f);
    viewFor(i0, tA, tmpA); viewFor(i1, tB, tmpB);
    const desiredPos = tA.clone().lerp(tB, k); desiredPos.y += Math.sin(k * Math.PI) * 1.4; desiredPos.z += Math.sin(k * Math.PI) * 1.2;
    const desiredTgt = tmpA.clone().lerp(tmpB, k);
    // intro dolly + mouse parallax
    desiredPos.x += st.mx * 0.35; desiredPos.y += st.my * 0.25 + (1 - st.intro) * 1.5; desiredPos.z += (1 - smooth(0, 1, st.intro)) * 4;
    camPos.lerp(desiredPos, damp(dt, 0.04)); camTgt.lerp(desiredTgt, damp(dt, 0.04));
    camera.position.copy(camPos); camera.lookAt(camTgt);
    fillL.position.copy(camTgt).add(new Vector3(1.5, 1.5, 3));

    // update near stations only
    const near = Math.round(st.s);
    if (near !== st.active) { st.active = near; if (near === 5) pinT = 0; if (near === 0) wagBoost = 1; }
    stations.forEach((s, i) => { const vis = Math.abs(i - st.s) < 1.6; s.g.visible = vis; if (vis) s.update(t, dt, st); });
    dust.position.y = Math.sin(t * 0.05) * 0.5; dust.rotation.y = Math.sin(t * 0.03) * 0.02;

    // bg
    const u = bgMat.uniforms; u.uTime.value = t; u.uScroll.value = st.scroll; u.uIntro.value = Math.min(1, st.intro * 1.5);
    u.uMouse.value.set(st.mx, st.my); u.uWarm.value = lerp(u.uWarm.value, Math.max(0, 1 - Math.abs(st.s - 3)) * 0.55, damp(dt, 0.2));
    u.uLinear.value = usePost ? 1 : 0;
    renderer.setRenderTarget(bgRT); renderer.render(bgScene, fsCam); renderer.setRenderTarget(null);

    if (usePost && composer) {
      if (bokeh) bokeh.uniforms.focus.value = camPos.distanceTo(camTgt) * (mobile() ? 0.95 : 0.98);
      composer.render(dt);
    } else {
      renderer.clear(); renderer.render(copyScene, fsCam); renderer.render(scene, camera);
    }
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) st.running = false;
    else if (!st.running) { st.running = true; last = performance.now(); requestAnimationFrame(frame); }
  });

  return {
    setStation(s) { st.sT = s; },
    setScroll(p) { st.scrollT = p; },
    setMouse(x, y) { st.mxT = x; st.myT = y; },
    setService(i) { svcTarget = i; },
    setServices(list) { drawCards(list); },
    poke() { wagBoost = 1; },
    get tier() { return usePost ? 'high' : tier; },
  };
}
