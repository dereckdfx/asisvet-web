import './style.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initChat } from './chat.js';

gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.documentElement.classList.add('js');

/* ---------- horario (America/Mexico_City) ---------- */
const HOURS = { 0: [10, 16], 1: [9, 20], 2: [9, 20], 3: [9, 20], 4: [9, 20], 5: [9, 20], 6: [9, 20] };
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
function mxNow() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day: wd, h: +get('hour') % 24, m: +get('minute') };
}
const fmtH = (h) => h + ':00';
function dur(min) { const h = Math.floor(min / 60), m = min % 60; return (h ? h + ' h ' : '') + m + ' min'; }
function status() {
  const { day, h, m } = mxNow();
  const now = h * 60 + m;
  const [o, c] = HOURS[day];
  if (now >= o * 60 && now < c * 60) {
    return { open: true, title: 'Abierto ahora', sub: 'cierra en ' + dur(c * 60 - now) + ' · ' + fmtH(c), frac: (now - o * 60) / ((c - o) * 60), h, m };
  }
  let nd = day, label;
  if (now < o * 60) label = 'hoy a las ' + fmtH(o);
  else { nd = (day + 1) % 7; label = (nd === 0 ? 'el domingo' : 'mañana') + ' a las ' + fmtH(HOURS[nd][0]); if (nd !== (day + 1) % 7) label = DAYS[nd]; }
  return { open: false, title: 'Cerrado ahora', sub: 'abrimos ' + label, frac: 0, h, m };
}
function paintStatus() {
  const s = status();
  document.documentElement.classList.toggle('is-open', s.open);
  document.querySelectorAll('[data-status] b').forEach((el) => (el.textContent = s.open ? 'abierto ahora' : 'cerrado'));
  document.querySelectorAll('[data-status-text]').forEach((el) => (el.textContent = s.title));
  document.querySelectorAll('[data-status-sub]').forEach((el) => (el.textContent = s.sub));
  document.querySelectorAll('[data-clock]').forEach((el) => (el.textContent = String(s.h).padStart(2, '0') + ':' + String(s.m).padStart(2, '0') + ' cdmx'));
  const ring = document.querySelector('[data-ring]');
  if (ring && ring.dataset.shown) ring.style.strokeDashoffset = String(326.7 * (1 - (s.open ? Math.max(0.04, 1 - s.frac) : 0.02)));
  const today = mxNow().day;
  const wl = document.querySelector('[data-weeklist]');
  if (wl) wl.innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => '<li class="' + (d === today ? 'today' : '') + '"><span>' + DAYS[d] + '</span><span class="h">' + fmtH(HOURS[d][0]) + ' – ' + fmtH(HOURS[d][1]) + '</span></li>').join('');
  const wk = document.querySelector('[data-week]');
  if (wk) wk.innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => '<span class="' + (d === today ? 'today' : '') + '">' + SHORT[d] + '</span>').join('');
}
paintStatus();
setInterval(paintStatus, 30000);
document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = String(new Date().getFullYear())));

/* ---------- split headings into words ---------- */
document.querySelectorAll('.split').forEach((el) => {
  const walk = (node) => {
    [...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach((tok) => {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { frag.append(' '); return; }
          const w = document.createElement('span'); w.className = 'w';
          const inner = document.createElement('span'); inner.textContent = tok; w.append(inner); frag.append(w);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1) walk(ch);
    });
  };
  walk(el);
});


/* ---------- intro ---------- */
const intro = document.querySelector('.intro');
const introDelay = reduce || !intro ? 0 : 1.15;
if (intro) {
  if (reduce) intro.remove();
  else { setTimeout(() => intro.classList.add('done'), 1150); setTimeout(() => intro.remove(), 2900); }
}

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true, wheelMultiplier: 0.85, touchMultiplier: 1.2 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href');
  const target = id.length > 1 && document.querySelector(id);
  if (!target) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(target, { offset: -70, duration: 2.4 }); else target.scrollIntoView();
}));

/* ---------- text scramble ---------- */
const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789·/+*';
function scramble(el, dur = 1.4) {
  const final = el.dataset.final || (el.dataset.final = el.textContent);
  const start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / (dur * 1000));
    let out = '';
    for (let i = 0; i < final.length; i++) {
      const ch = final[i];
      if (ch === ' ' || i < p * final.length) out += ch;
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- reveals ---------- */
if (!reduce) {
  // hero entrance (after intro)
  const hero = gsap.timeline({ delay: introDelay });
  hero.to('.hero h1 .w > span', { y: 0, opacity: 1, duration: 1.8, ease: 'power3.out', stagger: 0.09 })
    .to('.hero .reveal', { opacity: 1, y: 0, filter: 'blur(0px)', rotateX: 0, duration: 1.8, ease: 'power3.out', stagger: 0.14, clearProps: 'transform,filter,opacity', onComplete() { document.querySelectorAll('.hero .reveal').forEach((e) => e.classList.add('in')); } }, '-=1.3')
    .add(() => document.querySelectorAll('.hero .eyebrow').forEach((e) => scramble(e)), 0);

  gsap.utils.toArray('.split').forEach((el) => {
    if (el.closest('.hero')) return;
    gsap.to(el.querySelectorAll('.w > span'), { y: 0, opacity: 1, duration: 1.7, ease: 'power3.out', stagger: 0.07,
      scrollTrigger: { trigger: el, start: 'top 88%' } });
  });
  ScrollTrigger.batch('.reveal:not(.hero .reveal)', {
    start: 'top 90%',
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, rotateX: 0, scale: 1, filter: 'blur(0px)', duration: 1.8, ease: 'power3.out', stagger: 0.12, overwrite: true, clearProps: 'transform,filter,opacity', onComplete() { els.forEach((e) => e.classList.add('in')); },
      onStart() { els.forEach((e) => e.querySelectorAll?.('.b-label').forEach((l) => scramble(l, 1.2))); } }),
  });
  gsap.utils.toArray('.eyebrow').forEach((el) => { if (!el.closest('.hero')) ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => scramble(el) }); });
  gsap.utils.toArray('.sec-head').forEach((el) => gsap.fromTo(el, { y: 40 }, { y: -40, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 1.5 } }));
  gsap.utils.toArray('.sec-line').forEach((el) => gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 45%', scrub: 1.5 } }));
  gsap.fromTo('.foot-big', { xPercent: -6 }, { xPercent: 2, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: 2 } });
  gsap.to('.hero-copy', { yPercent: -12, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1.5 } });
  gsap.to('.hero-card', { yPercent: -25, rotateX: 10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 2 } });
  gsap.from('.urg-panel', { scale: 0.93, rotateX: 8, ease: 'none', scrollTrigger: { trigger: '.urg', start: 'top bottom', end: 'center center', scrub: 1.5 } });
  gsap.utils.toArray('.marquee-track').forEach((el) => gsap.to(el, { x: -200, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 2 } }));
} else {
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
}

/* ---------- counters ---------- */
document.querySelectorAll('[data-count]').forEach((el) => {
  const to = parseFloat(el.dataset.count); const dec = +(el.dataset.dec || 0);
  if (reduce) { el.textContent = to.toFixed(dec); return; }
  const o = { v: 0 };
  ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () =>
    gsap.to(o, { v: to, duration: 2.6, ease: 'power2.out', onUpdate: () => (el.textContent = o.v.toFixed(dec)) }) });
});
const ring = document.querySelector('[data-ring]');
if (ring) ScrollTrigger.create({ trigger: ring, start: 'top 85%', once: true, onEnter: () => { ring.dataset.shown = '1'; paintStatus(); } });

/* ---------- nav + progress + paw trail ---------- */
const nav = document.querySelector('.nav');
const prog = document.querySelector('.progress'); const progBar = prog?.querySelector('.progress-fill'); const progPaw = prog?.querySelector('.progress-paw'); const progPct = prog?.querySelector('.progress-pct');
const trail = document.querySelector('.paw-trail');
const PAW_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor"><ellipse cx="32" cy="40" rx="11" ry="9.5"/><ellipse cx="18.5" cy="27" rx="4.6" ry="5.8" transform="rotate(-18 18.5 27)"/><ellipse cx="27" cy="19.5" rx="4.6" ry="6"/><ellipse cx="37" cy="19.5" rx="4.6" ry="6"/><ellipse cx="45.5" cy="27" rx="4.6" ry="5.8" transform="rotate(18 45.5 27)"/></g></svg>';
let lastY = scrollY, trailAcc = 0, stepSide = 0;
function onScroll() {
  const y = scrollY; const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  nav.classList.toggle('hide', y > 300 && y > lastY + 2);
  if (y < lastY - 2) nav.classList.remove('hide');
  const p = Math.min(1, y / max);
  if (prog) { progBar.style.transform = 'scaleY(' + p + ')'; progPaw.style.top = (p * 100) + '%'; progPct.textContent = String(Math.round(p * 100)).padStart(2, '0'); prog.classList.toggle('show', y > 80); }
  if (trail && !reduce) {
    trailAcc += Math.abs(y - lastY);
    if (trailAcc > 120) {
      trailAcc = 0; stepSide ^= 1;
      const s = document.createElement('span'); s.className = 'paw-step'; s.innerHTML = PAW_SVG;
      const down = y >= lastY;
      s.style.left = (stepSide ? 14 : 34) + 'px'; s.style.top = (innerHeight * (0.35 + Math.random() * 0.3)) + 'px';
      s.style.setProperty('--rot', (down ? 180 : 0) + (stepSide ? -12 : 12) + 'deg');
      trail.append(s); setTimeout(() => s.remove(), 3200);
    }
  }
  lastY = y;
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- bubbles ---------- */
if (!reduce) document.querySelectorAll('[data-bubbles]').forEach((box) => {
  for (let i = 0; i < 14; i++) {
    const b = document.createElement('i');
    const s = 6 + Math.random() * 26;
    b.style.cssText = 'left:' + (Math.random() * 100) + '%;width:' + s + 'px;height:' + s + 'px;animation-duration:' + (12 + Math.random() * 14) + 's;animation-delay:' + (-Math.random() * 20) + 's;--dx:' + ((Math.random() - 0.5) * 80) + 'px';
    box.append(b);
  }
});

/* ---------- pointer: cursor, glow, magnetic, tilt ---------- */
if (finePointer && !reduce) {
  const glow = document.querySelector('.cursor-glow'); const dot = document.querySelector('.cursor-dot'); const ringC = document.querySelector('.cursor-ring');
  const gx = gsap.quickTo(glow, 'x', { duration: 1.4, ease: 'power3' }), gy = gsap.quickTo(glow, 'y', { duration: 1.4, ease: 'power3' });
  const dx = gsap.quickTo(dot, 'x', { duration: 0.15 }), dy = gsap.quickTo(dot, 'y', { duration: 0.15 });
  const rx = gsap.quickTo(ringC, 'x', { duration: 0.7, ease: 'power3' }), ry = gsap.quickTo(ringC, 'y', { duration: 0.7, ease: 'power3' });
  document.documentElement.classList.add('has-cursor');
  // soft glowing trail
  const tc = document.querySelector('.trail-canvas'); const tg = tc.getContext('2d'); const pts = [];
  const sizeTc = () => { tc.width = innerWidth; tc.height = innerHeight; }; sizeTc(); addEventListener('resize', sizeTc);
  addEventListener('pointermove', (e) => { gx(e.clientX); gy(e.clientY); dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); pts.push({ x: e.clientX, y: e.clientY, a: 1 }); if (pts.length > 40) pts.shift(); });
  gsap.ticker.add(() => {
    tg.clearRect(0, 0, tc.width, tc.height);
    for (let i = 0; i < pts.length; i++) { const p = pts[i]; p.a *= 0.94; if (p.a < 0.02) continue;
      tg.beginPath(); tg.arc(p.x, p.y, 2 + p.a * 5, 0, 6.283); tg.fillStyle = 'rgba(212,255,122,' + (p.a * 0.22) + ')'; tg.fill(); }
  });
  document.querySelectorAll('a, button, [data-tilt]').forEach((el) => {
    el.addEventListener('pointerenter', () => ringC.classList.add('hover'));
    el.addEventListener('pointerleave', () => ringC.classList.remove('hover'));
  });
  document.querySelectorAll('[data-magnetic], .nav-links a, .brand').forEach((b) => {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.22) + 'px'); b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.3) + 'px'); });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
  });
  document.querySelectorAll('[data-tilt], .glass:not(.chat):not(.map):not(.chat-pop):not(.urg-panel)').forEach((c) => {
    c.classList.add('tilt');
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      c.style.setProperty('--px', px * 100 + '%'); c.style.setProperty('--py', py * 100 + '%');
      c.style.setProperty('--tx', ((0.5 - py) * 7) + 'deg'); c.style.setProperty('--ty', ((px - 0.5) * 9) + 'deg'); c.classList.add('tilting');
    });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--tx', '0deg'); c.style.setProperty('--ty', '0deg'); c.classList.remove('tilting'); });
  });
}

/* ---------- map (lazy) ---------- */
const mapBox = document.querySelector('[data-map]');
function loadMap() {
  if (!mapBox || mapBox.querySelector('iframe')) return;
  const f = document.createElement('iframe');
  f.title = 'Mapa de Asis Vet'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
  f.src = 'https://www.google.com/maps?q=' + encodeURIComponent('Asis Vet, Calle Bosque de las Caobas C. 4, Los Héroes Tecámac, 55764') + '&z=16&output=embed';
  f.addEventListener('load', () => f.classList.add('ready'));
  mapBox.append(f);
  mapBox.querySelector('.map-load')?.remove();
}
mapBox?.querySelector('.map-load')?.addEventListener('click', loadMap);
if ('IntersectionObserver' in window && mapBox) {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { loadMap(); io.disconnect(); } }, { rootMargin: '300px' });
  io.observe(mapBox);
}

/* ---------- chat ---------- */
initChat();

/* ---------- 3D (lazy, after first paint) ---------- */
function canWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
const cores = navigator.hardwareConcurrency || 8; const mem = navigator.deviceMemory || 8;
const lowPower = cores <= 4 || mem <= 3 || navigator.connection?.saveData;
const tier = lowPower ? 'low' : (finePointer && innerWidth >= 1024 && cores >= 6 ? 'high' : 'mid');
document.documentElement.dataset.tier = tier;
if (!reduce && canWebGL()) {
  const boot = () => import('./scene3d.js').then(async ({ createScene }) => {
    const canvas = document.getElementById('gl');
    const s = createScene(canvas, { tier });
    window.__asis3d = s;
    canvas.classList.add('on');
    document.documentElement.classList.add('has-3d');
    // services → 3D cards
    try { await document.fonts.ready; } catch {}
    const list = [...document.querySelectorAll('.svc')].map((el) => {
      const svg = el.querySelector('.svc-ico svg')?.cloneNode(true);
      if (svg) { svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', '48'); svg.setAttribute('height', '48'); svg.setAttribute('stroke', '#d4ff7a'); }
      return { title: el.querySelector('h3').textContent, svg: svg ? svg.outerHTML : '' };
    });
    s.setServices(list);
    document.querySelectorAll('.svc').forEach((el, i) => {
      el.addEventListener('pointerenter', () => s.setService(i));
      el.addEventListener('pointerleave', () => s.setService(null));
      el.addEventListener('focusin', () => s.setService(i));
    });
    // station from scroll position
    const secs = [...document.querySelectorAll('[data-station]')];
    const calc = () => {
      const vh = innerHeight; const pivot = vh * (innerWidth < 820 ? 0.7 : 0.5);
      let idx = 0, frac = 0;
      secs.forEach((sec, i) => { const r = sec.getBoundingClientRect(); if (r.top <= pivot) { idx = i; frac = Math.min(1, (pivot - r.top) / Math.max(1, r.height)); } });
      const st = +secs[idx].dataset.station;
      const next = secs[idx + 1] ? +secs[idx + 1].dataset.station : st;
      const k = Math.max(0, (frac - 0.72) / 0.28);
      s.setStation(st + (next - st) * Math.min(1, k));
      s.setScroll(scrollY / Math.max(1, document.documentElement.scrollHeight - vh));
    };
    calc(); addEventListener('scroll', calc, { passive: true }); addEventListener('resize', calc);
    if (finePointer) addEventListener('pointermove', (e) => s.setMouse((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), { passive: true });
    else {
      // gyro on phones (iOS asks permission on first touch)
      const onOri = (e) => { if (e.gamma == null) return; s.setMouse(Math.max(-1, Math.min(1, e.gamma / 30)), Math.max(-1, Math.min(1, (45 - e.beta) / 30))); };
      const enable = () => {
        const D = window.DeviceOrientationEvent;
        if (D && typeof D.requestPermission === 'function') D.requestPermission().then((r) => { if (r === 'granted') addEventListener('deviceorientation', onOri); }).catch(() => {});
        else addEventListener('deviceorientation', onOri);
      };
      if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function') addEventListener('touchend', enable, { once: true });
      else enable();
      addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) s.setMouse((t.clientX / innerWidth) * 2 - 1, -(t.clientY / innerHeight) * 2 + 1); }, { passive: true });
    }
    document.querySelectorAll('.hero .btn').forEach((b) => b.addEventListener('pointerenter', () => s.poke()));
  }).catch((err) => console.warn('3D desactivado', err));
  if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 900 }); else setTimeout(boot, 300);
}
