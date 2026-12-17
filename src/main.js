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
  if (lenis) lenis.scrollTo(target, { offset: -70, duration: 2.2 }); else target.scrollIntoView();
}));

/* ---------- reveals ---------- */
if (!reduce) {
  gsap.utils.toArray('.split').forEach((el) => {
    gsap.to(el.querySelectorAll('.w > span'), { y: 0, opacity: 1, duration: 1.6, ease: 'power3.out', stagger: 0.07,
      scrollTrigger: { trigger: el, start: 'top 88%' } });
  });
  ScrollTrigger.batch('.reveal', {
    start: 'top 90%',
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.7, ease: 'power3.out', stagger: 0.12, overwrite: true }),
  });
  // parallax on headings and big footer type
  gsap.utils.toArray('.sec-head').forEach((el) => gsap.fromTo(el, { y: 40 }, { y: -40, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 1.5 } }));
  gsap.fromTo('.foot-big', { xPercent: -6 }, { xPercent: 2, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: 2 } });
  gsap.to('.hero-copy', { yPercent: -14, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1.5 } });
  gsap.to('.hero-card', { yPercent: -30, rotateX: 8, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 2 } });
  gsap.from('.urg-panel', { scale: 0.94, ease: 'none', scrollTrigger: { trigger: '.urg', start: 'top bottom', end: 'center center', scrub: 1.5 } });
} else {
  document.querySelectorAll('.reveal').forEach((el) => { el.style.opacity = 1; el.style.transform = 'none'; el.style.filter = 'none'; });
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

/* ---------- nav hide on scroll down ---------- */
const nav = document.querySelector('.nav'); const fab = document.querySelector('.chat-fab');
let lastY = 0;
function onScroll() {
  const y = scrollY;
  nav.classList.toggle('hide', y > 300 && y > lastY + 2);
  if (y < lastY - 2) nav.classList.remove('hide');
  lastY = y;
}
addEventListener('scroll', onScroll, { passive: true });

/* ---------- pointer: glow, magnetic, tilt ---------- */
if (finePointer && !reduce) {
  const glow = document.querySelector('.cursor-glow');
  const gx = gsap.quickTo(glow, 'x', { duration: 1.4, ease: 'power3' });
  const gy = gsap.quickTo(glow, 'y', { duration: 1.4, ease: 'power3' });
  addEventListener('pointermove', (e) => { gx(e.clientX); gy(e.clientY); });
  document.querySelectorAll('[data-magnetic]').forEach((b) => {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.22) + 'px'); b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.3) + 'px'); });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
  });
  document.querySelectorAll('[data-tilt]').forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      c.style.setProperty('--px', px * 100 + '%'); c.style.setProperty('--py', py * 100 + '%');
      c.style.transform = 'perspective(900px) rotateX(' + ((0.5 - py) * 7) + 'deg) rotateY(' + ((px - 0.5) * 9) + 'deg) translateY(-4px)';
    });
    c.addEventListener('pointerleave', () => (c.style.transform = ''));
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
const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3 || navigator.connection?.saveData;
if (!reduce && canWebGL()) {
  const boot = () => import('./scene.js').then(({ createScene }) => {
    const canvas = document.getElementById('gl');
    const s = createScene(canvas, { low: lowPower });
    canvas.classList.add('on');
    const sections = gsap.utils.toArray('[data-shape]');
    sections.forEach((sec, i) => {
      ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%',
        onToggle: (self) => { if (self.isActive) { s.setMorph(+sec.dataset.shape); s.setSide(i % 2 === 0 ? 1 : -1); } } });
    });
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => s.setScroll(self.progress) });
    if (finePointer) addEventListener('pointermove', (e) => s.setMouse((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), { passive: true });
  }).catch((err) => console.warn('3D desactivado', err));
  if ('requestIdleCallback' in window) requestIdleCallback(boot, { timeout: 1200 }); else setTimeout(boot, 300);
}
