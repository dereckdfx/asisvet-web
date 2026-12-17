import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, BufferGeometry, BufferAttribute,
  ShaderMaterial, Points, Mesh, AdditiveBlending, Group, Vector3, Color
} from 'three';

const S = 220; // sample canvas size

function sampleShape(draw, n) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g);
  const d = g.getImageData(0, 0, S, S).data;
  const pts = [];
  for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) if (d[(y * S + x) * 4 + 3] > 128) pts.push(x, y);
  const out = new Float32Array(n * 3);
  const count = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const k = (Math.random() * count) | 0;
    const x = pts[k * 2] + Math.random(), y = pts[k * 2 + 1] + Math.random();
    out[i * 3] = (x / S - 0.5) * 2;
    out[i * 3 + 1] = -(y / S - 0.5) * 2;
    out[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
  }
  return out;
}

const shapes = [
  // 0 paw
  (g) => {
    const e = (x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, Math.PI * 2); g.fill(); };
    e(110, 140, 46, 38); e(56, 92, 19, 24, -0.35); e(88, 58, 19, 26); e(132, 58, 19, 26); e(164, 92, 19, 24, 0.35);
  },
  // 1 cross
  (g) => { const r = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill(); }; r(82, 30, 56, 160); r(30, 82, 160, 56); },
  // 2 heart
  (g) => {
    g.beginPath(); g.moveTo(110, 186);
    g.bezierCurveTo(20, 128, 16, 74, 46, 50); g.bezierCurveTo(74, 28, 104, 42, 110, 66);
    g.bezierCurveTo(116, 42, 146, 28, 174, 50); g.bezierCurveTo(204, 74, 200, 128, 110, 186); g.fill();
  },
  // 3 pulse in ring
  (g) => {
    g.lineWidth = 12; g.beginPath(); g.arc(110, 110, 88, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 13; g.beginPath(); g.moveTo(36, 114); g.lineTo(78, 114); g.lineTo(94, 72); g.lineTo(118, 156); g.lineTo(136, 98); g.lineTo(148, 114); g.lineTo(184, 114); g.stroke();
  },
  // 4 clock
  (g) => {
    g.lineWidth = 14; g.beginPath(); g.arc(110, 110, 84, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.arc(110 + Math.cos(a) * 62, 110 + Math.sin(a) * 62, i % 3 ? 3.5 : 6, 0, 7); g.fill(); }
    g.lineWidth = 11; g.beginPath(); g.moveTo(110, 110); g.lineTo(110, 58); g.moveTo(110, 110); g.lineTo(146, 128); g.stroke();
  },
  // 5 map pin
  (g) => {
    g.beginPath(); g.moveTo(110, 200); g.bezierCurveTo(70, 150, 44, 118, 44, 86); g.arc(110, 86, 66, Math.PI, 0); g.bezierCurveTo(176, 118, 150, 150, 110, 200); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(110, 86, 26, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  },
  // 6 cat head
  (g) => {
    g.beginPath(); g.ellipse(110, 122, 76, 66, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(42, 98); g.lineTo(52, 24); g.lineTo(98, 62); g.fill();
    g.beginPath(); g.moveTo(178, 98); g.lineTo(168, 24); g.lineTo(122, 62); g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.ellipse(82, 116, 10, 14, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(138, 116, 10, 14, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(102, 142); g.lineTo(118, 142); g.lineTo(110, 152); g.fill();
    g.globalCompositeOperation = 'source-over';
  },
];

const particleVert = String.raw`
  attribute vec3 s0; attribute vec3 s1; attribute vec3 s2; attribute vec3 s3; attribute vec3 s4; attribute vec3 s5; attribute vec3 s6;
  attribute vec4 aRnd;
  uniform float uTime, uMorph, uSize, uPixel, uIntro;
  uniform vec3 uMouse;
  varying float vA; varying vec3 vC;
  vec3 shapeAt(float i){
    if(i<0.5) return s0; if(i<1.5) return s1; if(i<2.5) return s2; if(i<3.5) return s3; if(i<4.5) return s4; if(i<5.5) return s5; return s6;
  }
  void main(){
    float m = clamp(uMorph, 0., 6.);
    float i0 = floor(m); float f = m - i0;
    float ff = smoothstep(0., 1., clamp((f - aRnd.x * 0.35) / 0.65, 0., 1.));
    vec3 p = mix(shapeAt(i0), shapeAt(min(i0 + 1., 6.)), ff);
    vec3 dir = normalize(aRnd.yzw - 0.5 + 0.0001);
    float burst = sin(ff * 3.14159);
    p += dir * burst * (0.25 + aRnd.x * 0.55);
    // intro: gather from a wide cloud
    p = mix(dir * (2.5 + aRnd.x * 3.0), p, smoothstep(0., 1., clamp(uIntro * 1.4 - aRnd.y * 0.4, 0., 1.)));
    float t = uTime;
    p.x += sin(t * .33 + aRnd.y * 6.283) * .018;
    p.y += cos(t * .29 + aRnd.z * 6.283) * .018;
    p.z += sin(t * .23 + aRnd.w * 6.283) * .06;
    vec4 w = modelMatrix * vec4(p, 1.);
    vec2 d = w.xy - uMouse.xy; float dist = length(d);
    w.xy += normalize(d + 0.0001) * smoothstep(.7, 0., dist) * .22;
    vec4 mv = viewMatrix * w;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (.55 + aRnd.x * 1.1) * uPixel / -mv.z;
    vA = (.45 + .55 * (.5 + .5 * sin(t * .9 + aRnd.w * 40.))) * (1. - burst * .35);
    vC = mix(vec3(.37, .95, .76), vec3(.83, 1., .48), smoothstep(-.8, .9, p.y + (aRnd.z - .5) * .8));
    vC = mix(vC, vec3(1.), step(.96, aRnd.x) * .6);
  }
`;
const particleFrag = `
  varying float vA; varying vec3 vC; uniform float uOpacity;
  void main(){
    float d = length(gl_PointCoord - .5);
    float a = pow(smoothstep(.5, 0., d), 1.7);
    gl_FragColor = vec4(vC, a * vA * uOpacity);
  }
`;

const auroraVert = `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;
const auroraFrag = (oct) => `
  precision highp float;
  uniform float uTime, uScroll, uIntro; uniform vec2 uRes; uniform vec2 uMouse;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<${oct};i++){ v += a*n(p); p = p*2.03 + 7.1; a *= .5; } return v; }
  void main(){
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 p = uv - .5; p.x *= uRes.x / uRes.y;
    float ang = -.42 + uScroll * .9 + (uMouse.x) * .05;
    p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p;
    float t = uTime * .045;
    vec3 col = vec3(.012, .058, .047);
    for(int i=0;i<3;i++){
      float fi = float(i);
      float y = .23 * sin(p.x * 1.6 + t * 3. + fi * 1.9 + uScroll * 3.) + .3 * (fbm(vec2(p.x * 1.2 + t + fi * 3.1, t * .6 + fi)) - .5) + (fi - 1.) * .07 + uMouse.y * .03;
      float d = abs(p.y - y);
      float band = exp(-d * 5.5) * .32;
      float core = exp(-d * 70.) * .9;
      float fil = pow(.5 + .5 * sin((p.y - y) * 160. + fbm(p * 2.5 + t * 2.) * 9.), 10.) * exp(-d * 9.) * .5;
      vec3 c = mix(vec3(.3, .92, .72), vec3(.8, 1., .42), fi / 2.);
      float flick = .65 + .35 * sin(p.x * 2.3 + t * 6. + fi * 2.);
      col += c * (band + core + fil) * flick * .55;
    }
    float v = smoothstep(1.25, .15, length((uv - vec2(.62, .52)) * vec2(1., 1.2)));
    col *= mix(.35, 1., v) * uIntro;
    col += (h(uv * uRes + uTime) - .5) * .012;
    gl_FragColor = vec4(col, 1.);
  }
`;

export function createScene(canvas, { low = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  let dprCap = low ? 1 : 1.6;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setClearColor(new Color('#04110e'), 1);
  renderer.autoClear = false;

  // aurora background
  const bgScene = new Scene();
  const bgCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bgGeo = new BufferGeometry();
  bgGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const bgMat = new ShaderMaterial({
    vertexShader: auroraVert, fragmentShader: auroraFrag(low ? 3 : 5), depthWrite: false, depthTest: false,
    uniforms: { uTime: { value: 0 }, uScroll: { value: 0 }, uIntro: { value: 0 }, uRes: { value: [1, 1] }, uMouse: { value: [0, 0] } },
  });
  const bg = new Mesh(bgGeo, bgMat); bg.frustumCulled = false; bgScene.add(bg);

  // particles
  const N = low ? 2600 : (innerWidth < 760 ? 4200 : 9000);
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0, 5.4);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));
  shapes.forEach((fn, i) => geo.setAttribute('s' + i, new BufferAttribute(sampleShape(fn, N), 3)));
  const rnd = new Float32Array(N * 4); for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
  geo.setAttribute('aRnd', new BufferAttribute(rnd, 4));
  const mat = new ShaderMaterial({
    vertexShader: particleVert, fragmentShader: particleFrag, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uSize: { value: low ? 19 : 16 }, uPixel: { value: renderer.getPixelRatio() },
      uMouse: { value: new Vector3(99, 99, 0) }, uOpacity: { value: 1 }, uIntro: { value: 0 } },
  });
  const pts = new Points(geo, mat); pts.frustumCulled = false;
  const group = new Group(); group.add(pts); scene.add(group);

  const st = { morph: 0, morphT: 0, scroll: 0, scrollT: 0, mx: 0, my: 0, mxT: 0, myT: 0, side: 1, sideT: 1, intro: 0, running: true, mobile: false };

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    bgMat.uniforms.uRes.value = [w * renderer.getPixelRatio(), h * renderer.getPixelRatio()];
    mat.uniforms.uPixel.value = renderer.getPixelRatio() * (h / 900);
    st.mobile = w < 820;
  }
  resize();
  addEventListener('resize', resize);

  const tmp = new Vector3();
  let last = performance.now(), slow = 0, frames = 0;
  function frame(now) {
    if (!st.running) return;
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    // adaptive quality
    if (frames < 120) { frames++; if (dt > 0.034) slow++; if (frames === 120 && slow > 50 && dprCap > 1) { dprCap = 1; renderer.setPixelRatio(1); resize(); } }
    const k = 1 - Math.pow(0.001, dt); // ~ smooth
    st.intro = Math.min(1, st.intro + dt * 0.28);
    st.morph += (st.morphT - st.morph) * (1 - Math.pow(0.18, dt));
    st.scroll += (st.scrollT - st.scroll) * k * 0.5;
    st.mx += (st.mxT - st.mx) * (1 - Math.pow(0.05, dt));
    st.my += (st.myT - st.my) * (1 - Math.pow(0.05, dt));
    st.side += (st.sideT - st.side) * (1 - Math.pow(0.2, dt));
    const t = now / 1000;
    const u = mat.uniforms;
    u.uTime.value = t; u.uMorph.value = st.morph; u.uIntro.value = st.intro;
    bgMat.uniforms.uTime.value = t; bgMat.uniforms.uScroll.value = st.scroll; bgMat.uniforms.uIntro.value = Math.min(1, st.intro * 1.6);
    bgMat.uniforms.uMouse.value = [st.mx, st.my];

    if (st.mobile) { group.position.set(0, 1.2, 0); group.scale.setScalar(0.6); u.uOpacity.value = 0.6; }
    else { group.position.set(1.85, 0.35 - st.scroll * 0.1, 0); group.scale.setScalar(1.2); u.uOpacity.value = 1; }
    group.rotation.y = Math.sin(t * 0.17) * 0.32 + st.mx * 0.35;
    group.rotation.x = Math.cos(t * 0.13) * 0.12 - st.my * 0.2;
    group.rotation.z = Math.sin(t * 0.09) * 0.05;
    camera.position.z = 5.4 - Math.sin(st.scroll * Math.PI) * 0.5;
    camera.position.y = -st.scroll * 0.2;
    camera.lookAt(0, camera.position.y * 0.5, 0);

    // mouse to world plane z=0
    tmp.set(st.mx, st.my, 0.5).unproject(camera).sub(camera.position).normalize();
    const dist = -camera.position.z / tmp.z;
    u.uMouse.value.copy(camera.position).addScaledVector(tmp, dist);

    renderer.clear();
    renderer.render(bgScene, bgCam);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) st.running = false;
    else if (!st.running) { st.running = true; last = performance.now(); requestAnimationFrame(frame); }
  });

  return {
    setMorph(i) { st.morphT = i; },
    setSide(s) { st.sideT = s; },
    setScroll(p) { st.scrollT = p; },
    setMouse(x, y) { st.mxT = x; st.myT = y; },
  };
}
