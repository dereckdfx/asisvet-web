# Asis Vet · sitio web

Sitio de una sola página para **Asis Vet**, hospital veterinario en Los Héroes Tecámac.

- Vite + Three.js (fondo aurora en shader + partículas que se transforman: huella, cruz, corazón, pulso, reloj, pin, gatito)
- GSAP ScrollTrigger + Lenis (scroll suave), animaciones lentas y suaves, respeta `prefers-reduced-motion`
- Horario en vivo (America/Mexico_City), mapa embebido, chat de citas (`src/chat.js`)
- `src/config.js` → `API_BASE` del bot (POST /api/publico/chat, GET /api/publico/disponibilidad). Vacío = flujo guiado que termina en WhatsApp.

Fuentes: Instrument Serif, Inter Tight, JetBrains Mono (Google Fonts, SIL OFL). Logo, íconos y 3D originales/procedurales.

    npm i && npm run dev
