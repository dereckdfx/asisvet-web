import { API_BASE, WA_NUMBER } from './config.js';

const SERVICES = ['Consulta general', 'Vacunación', 'Desparasitación', 'Cirugía', 'Urgencias', 'Estética y baño', 'Hospitalización', 'Laboratorio'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wa = (text) => 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

let apiState = API_BASE ? 'unknown' : 'off'; // unknown | on | off
let apiCheck = null;
function checkApi() {
  if (apiState !== 'unknown') return Promise.resolve(apiState === 'on');
  if (!apiCheck) {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
    apiCheck = fetch(API_BASE + '/api/publico/disponibilidad', { signal: ctl.signal })
      .then((r) => { apiState = r.ok ? 'on' : 'off'; return r.ok; })
      .catch(() => { apiState = 'off'; return false; })
      .finally(() => clearTimeout(to));
  }
  return apiCheck;
}

function build(root, { closable = false, onClose } = {}) {
  root.innerHTML =
    '<div class="chat-h"><img src="/logo.svg" alt="" width="34" height="34"><div><b>Asis Vet</b><small class="mono" data-mode>asistente de citas</small></div>' +
    (closable ? '<button class="chat-x" type="button" aria-label="Cerrar chat">×</button>' : '') + '</div>' +
    '<div class="chat-body" role="log" aria-live="polite"></div><div class="chips"></div>' +
    '<form class="chat-f"><input type="text" name="m" autocomplete="off" placeholder="Escribe aquí…" aria-label="Mensaje" maxlength="400"><button type="submit" aria-label="Enviar">↑</button></form>';
  const body = root.querySelector('.chat-body'); const chips = root.querySelector('.chips');
  const form = root.querySelector('form'); const input = form.querySelector('input');
  root.querySelector('.chat-x')?.addEventListener('click', onClose);

  const scroll = () => { body.scrollTop = body.scrollHeight; };
  const add = (who, html) => { const p = document.createElement('div'); p.className = 'msg ' + who; p.innerHTML = html; body.append(p); scroll(); return p; };
  const typing = () => add('bot typing', '<i></i><i></i><i></i>');
  const say = (html, delay = 700) => new Promise((res) => { const t = typing(); setTimeout(() => { t.remove(); add('bot', html); res(); }, delay); });
  const setChips = (opts, cb) => {
    chips.innerHTML = '';
    opts.forEach((o) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = o; b.onclick = () => cb(o); chips.append(b); });
  };

  /* ---- modo API (bot real) ---- */
  let sesion = null; try { sesion = sessionStorage.getItem('asisvet_sesion'); } catch {}
  async function apiSend(text) {
    const t = typing();
    try {
      const r = await fetch(API_BASE + '/api/publico/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sesion, mensaje: text }) });
      const j = await r.json().catch(() => ({}));
      t.remove();
      if (j.sesion) { sesion = j.sesion; try { sessionStorage.setItem('asisvet_sesion', sesion); } catch {} }
      const rs = (j.respuestas || []).map((x) => (typeof x === 'string' ? x : x?.texto || x?.text || '')).filter(Boolean);
      if (!r.ok || !rs.length) {
        add('bot', esc(j.error || 'No pude responder ahorita.') + ' <a href="' + wa('Hola Asis Vet, ' + text) + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a>.');
        return;
      }
      rs.forEach((x) => add('bot', linkify(x)));
    } catch {
      t.remove();
      add('bot', 'Se cortó la conexión. <a href="' + wa('Hola Asis Vet, ' + text) + '" target="_blank" rel="noopener">Sigue por WhatsApp</a>.');
    }
  }

  /* ---- modo guiado (sin servidor) ---- */
  const data = {};
  const steps = [
    { key: 'dueno', q: '¡Hola! 🐾 Soy el asistente de citas de Asis Vet. ¿Cuál es tu nombre?' },
    { key: 'mascota', q: (d) => 'Mucho gusto, ' + esc(d.dueno) + '. ¿Cómo se llama tu mascota?' },
    { key: 'especie', q: (d) => '¿' + esc(d.mascota) + ' es perro, gato u otro?', chips: ['Perro', 'Gato', 'Otro'] },
    { key: 'servicio', q: '¿Qué servicio necesitas?', chips: SERVICES },
    { key: 'cuando', q: '¿Para cuándo te gustaría la cita?', chips: ['Hoy', 'Mañana', 'Esta semana', 'Fin de semana'] },
  ];
  let i = 0;
  async function ask() {
    const s = steps[i];
    await say(typeof s.q === 'function' ? s.q(data) : s.q, i === 0 ? 500 : 800);
    if (s.chips) setChips(s.chips, (v) => answer(v)); else chips.innerHTML = '';
    input.placeholder = s.chips ? 'Elige o escribe…' : 'Escribe aquí…';
  }
  async function answer(v) {
    v = v.trim(); if (!v) return;
    chips.innerHTML = '';
    add('me', esc(v));
    if (apiState === 'on') return apiSend(v);
    if (i >= steps.length) { finish(); return; }
    data[steps[i].key] = v; i++;
    if (data.servicio === 'Urgencias' && steps[i - 1].key === 'servicio') {
      await say('Si es una urgencia, por favor <b>llámanos ahora</b> al <a href="tel:+525560480625">55 6048 0625</a> para prepararnos antes de que llegues.', 900);
    }
    if (i < steps.length) ask(); else finish();
  }
  async function finish() {
    const msg = 'Hola Asis Vet, quiero agendar una cita.\n• Nombre: ' + data.dueno + '\n• Mascota: ' + data.mascota + ' (' + data.especie + ')\n• Servicio: ' + data.servicio + '\n• Cuándo: ' + data.cuando;
    await say('¡Listo! Este es tu resumen:\n\n<b>' + esc(data.mascota) + '</b> · ' + esc(data.especie) + '\n' + esc(data.servicio) + ' · ' + esc(data.cuando) + '\n\nToca el botón para mandárnoslo por WhatsApp y te confirmamos el horario.', 900);
    const a = add('bot', '<a class="btn btn-lime btn-sm" style="text-decoration:none;color:#06231c" href="' + wa(msg) + '" target="_blank" rel="noopener">Enviar por WhatsApp →</a>');
    a.style.background = 'transparent'; a.style.padding = '0';
    setChips(['Empezar de nuevo'], () => { body.innerHTML = ''; i = 0; for (const k in data) delete data[k]; ask(); });
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; answer(v); });

  let started = false;
  return {
    async start() {
      if (started) return; started = true;
      const live = await checkApi();
      if (live) {
        root.querySelector('[data-mode]').textContent = 'en línea · responde al momento';
        await say('¡Hola! 🐾 Soy el asistente de Asis Vet. Pregúntame lo que quieras o dime qué día quieres tu cita.', 500);
        setChips(['Quiero agendar una cita', '¿Qué servicios tienen?', '¿Hasta qué hora abren?'], (v) => answer(v));
      } else ask();
    },
  };
}

export function initChat() {
  const inline = document.querySelector('[data-chat-inline]');
  const pop = document.querySelector('[data-chat-pop]');
  const fab = document.querySelector('[data-chat-open]');
  if (inline) {
    const c = build(inline);
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { c.start(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(inline);
  }
  if (pop && fab) {
    let c = null;
    const close = () => { pop.hidden = true; fab.setAttribute('aria-expanded', 'false'); };
    fab.addEventListener('click', () => {
      if (!pop.hidden) return close();
      if (!c) c = build(pop, { closable: true, onClose: close });
      pop.hidden = false; fab.setAttribute('aria-expanded', 'true'); c.start();
      setTimeout(() => pop.querySelector('input')?.focus({ preventScroll: true }), 300);
    });
    // hide FAB while the inline chat section is on screen
    const sec = document.getElementById('agendar');
    if (sec) new IntersectionObserver((es) => fab.classList.toggle('away', es[0].isIntersecting && pop.hidden), { threshold: 0.2 }).observe(sec);
  }
}
