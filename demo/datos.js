// ===== BÚHO · datos y funciones de almacenamiento =====
// Se carga ANTES que app.js. Aquí vive todo lo que tiene que ver con "qué información guarda la app".

// --- Almacenamiento seguro (si el navegador lo bloquea, el demo sigue funcionando) ---
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const leer = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const quitar = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
const leerJSON = (k, defecto) => { try { return JSON.parse(localStorage.getItem(k)) ?? defecto; } catch (e) { return defecto; } };
const guardarJSON = (k, v) => guardar(k, JSON.stringify(v));

// --- Gestión de Tema (Claro / Oscuro) ---
function obtenerTema() {
  return leer("buho_tema") === "oscuro" ? "oscuro" : "claro";
}
function esTemaOscuro() {
  return obtenerTema() === "oscuro";
}
function aplicarTema(tema) {
  const oscuro = tema === "oscuro";
  document.documentElement.dataset.tema = oscuro ? "oscuro" : "claro";
  guardar("buho_tema", oscuro ? "oscuro" : "claro");
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", oscuro ? "#141824" : "#26275f");
}
// Sincronizar al cargar script
aplicarTema(obtenerTema());

// --- Rutas disponibles (distancias, carreteras y tiempos referenciales para el demo) ---
const RUTAS = [
  { origen: "Ayacucho", destino: "Callao",   km: 580, duracion: "9 h 30 min", riesgo: "alto", via: "PE-28A / PE-22", coords: "-13.1631, -74.2236 → -12.0566, -77.1181", perfilGeo: "sierra-costa" },
  { origen: "Lima",     destino: "Ica",      km: 305, duracion: "4 h 20 min", riesgo: "medio",  via: "PE-1S Panam. Sur", coords: "-12.0464, -77.0428 → -14.0678, -75.7286", perfilGeo: "costa-sur" },
  { origen: "Lima",     destino: "Chiclayo", km: 770, duracion: "11 h",       riesgo: "alto", via: "PE-1N Panam. Norte", coords: "-12.0464, -77.0428 → -6.7714, -79.8409", perfilGeo: "costa-norte" },
  { origen: "Lima",     destino: "Ayacucho", km: 570, duracion: "9 h 30 min", riesgo: "alto", via: "PE-22 / PE-28A", coords: "-12.0464, -77.0428 → -13.1631, -74.2236", perfilGeo: "costa-sierra" },
];

// Riesgo de fatiga según las horas de manejo de la ruta (≥8 h alto, ≥3 h medio)
function riesgoPorMinutos(min) {
  return min >= 480 ? "alto" : min >= 180 ? "medio" : "bajo";
}

// --- Viajes de ejemplo (para que Historial y Rutas no se vean vacíos al exponer) ---
const ev = (h, tipo) => ({ h, tipo });
const MUESTRA = [
  { id: "m1",  origen: "Lima",     destino: "Chiclayo", fecha: "2026-11-17", horaInicio: "06:30", duracionMin: 540, eventos: [ev(8,"bostezo"), ev(9,"bostezo"), ev(11,"micro"), ev(14,"micro"), ev(14,"distraccion")] },
  { id: "m2",  origen: "Lima",     destino: "Ayacucho", fecha: "2026-11-12", horaInicio: "07:00", duracionMin: 480, eventos: [ev(10,"bostezo"), ev(13,"micro"), ev(14,"bostezo")] },
  { id: "m3",  origen: "Ayacucho", destino: "Callao",   fecha: "2026-11-05", horaInicio: "05:30", duracionMin: 600, eventos: [ev(7,"bostezo"), ev(9,"micro"), ev(12,"distraccion"), ev(14,"micro"), ev(15,"bostezo")] },
  { id: "m4",  origen: "Lima",     destino: "Ica",      fecha: "2026-10-21", horaInicio: "14:00", duracionMin: 260, eventos: [ev(15,"micro"), ev(16,"bostezo")] },
  { id: "m5",  origen: "Lima",     destino: "Chiclayo", fecha: "2026-10-08", horaInicio: "06:00", duracionMin: 560, eventos: [ev(8,"bostezo"), ev(13,"distraccion"), ev(14,"micro"), ev(14,"bostezo"), ev(17,"micro")] },
  { id: "m6",  origen: "Lima",     destino: "Ica",      fecha: "2026-09-15", horaInicio: "13:00", duracionMin: 250, eventos: [ev(14,"micro")] },
  { id: "m7",  origen: "Ayacucho", destino: "Callao",   fecha: "2026-09-02", horaInicio: "06:00", duracionMin: 590, eventos: [ev(9,"bostezo"), ev(13,"micro"), ev(15,"micro")] },
  { id: "m8",  origen: "Lima",     destino: "Ayacucho", fecha: "2026-08-19", horaInicio: "07:30", duracionMin: 500, eventos: [ev(11,"bostezo"), ev(14,"distraccion")] },
  { id: "m9",  origen: "Lima",     destino: "Chiclayo", fecha: "2026-07-22", horaInicio: "06:30", duracionMin: 550, eventos: [ev(8,"bostezo"), ev(12,"micro"), ev(15,"bostezo")] },
  { id: "m10", origen: "Lima",     destino: "Ica",      fecha: "2026-06-10", horaInicio: "09:00", duracionMin: 270, eventos: [ev(11,"bostezo")] },
].map((v) => ({ ...v, muestra: true }));

// --- Viajes: los reales (guardados al finalizar un monitoreo) + los de ejemplo ---
function todosLosViajes() {
  const reales = leerJSON("buho_viajes", []);
  return [...reales, ...MUESTRA].sort((a, b) => (b.fecha + b.horaInicio).localeCompare(a.fecha + a.horaInicio));
}
function guardarViaje(v) {
  const reales = leerJSON("buho_viajes", []);
  reales.unshift(v);
  guardarJSON("buho_viajes", reales.slice(0, 50));
}

// --- Cálculos sobre un viaje ---
function conteos(v) {
  const c = { micro: 0, bostezo: 0, distraccion: 0 };
  v.eventos.forEach((e) => c[e.tipo]++);
  return c;
}
function indiceFatiga(v) {
  const c = conteos(v);
  return Math.min(100, c.micro * 30 + c.bostezo * 12 + c.distraccion * 6);
}
function nivelIdx(v) {
  const n = indiceFatiga(v);
  return n < 30 ? 0 : n < 60 ? 1 : 2;
}

// --- Formatos para mostrar ---
function fmtDuracion(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
}
function fmtFecha(iso) {
  const t = new Date(iso + "T12:00:00").toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// --- Perfil del conductor (integra datos previos del formulario de registro si existen) ---
function perfil() {
  const guardado = leerJSON("buho_perfil", null);
  if (guardado && Object.keys(guardado).length > 0) return guardado;
  const reg = leerJSON("buho_registro_demo", null);
  if (reg && reg.nombre) {
    const mapVehiculo = { urbano: "auto / taxi", pesada: "bus / carga pesada", gestor: "flota" };
    return {
      nombre: reg.nombre,
      tel: reg.cel || "987654321",
      vehiculo: mapVehiculo[reg.perfil] || "bus",
      ccorreo: reg.correo || "familia@gmail.com"
    };
  }
  return {};
}

// --- Mapa cartográfico interactivo de ruta ---
function resolverRutaMapa(rutaParam) {
  if (rutaParam && rutaParam.origen && rutaParam.destino) {
    const encontrada = RUTAS.find((r) => r.origen === rutaParam.origen && r.destino === rutaParam.destino);
    return { ...(encontrada || {}), ...rutaParam };
  }
  const act = leerJSON("buho_rutaActual", null);
  if (act && Date.now() - act.inicio < 12 * 3600 * 1000) {
    const encontrada = RUTAS.find((r) => r.origen === act.origen && r.destino === act.destino);
    return { ...(encontrada || {}), ...act, enCurso: true };
  }
  const elegida = leerJSON("buho_rutaElegida", null);
  if (elegida && elegida.origen) {
    const encontrada = RUTAS.find((r) => r.origen === elegida.origen && r.destino === elegida.destino);
    return { ...(encontrada || {}), ...elegida, enCurso: false };
  }
  return { ...RUTAS[1], enCurso: false };
}

let _mapaUid = 0;
function mapaSVG(rutaParam, zoom = 1) {
  const uid = ++_mapaUid;
  const r = resolverRutaMapa(rutaParam);
  const perfilGeo = r.perfilGeo || "costa-sur";

  // Coordenadas visuales por corredor geográfico peruano
  const escenarios = {
    "costa-sur": {
      mar: "M0,45 Q75,78 125,112 T230,175 L255,210 L0,210 Z",
      costaLinea: "M0,45 Q75,78 125,112 T230,175 L255,210",
      valle1: "M125,52 Q165,42 195,68 Q170,92 132,78 Z",
      valle2: "M250,128 Q295,116 330,145 Q300,170 258,154 Z",
      sierra1: "M240,0 Q290,38 355,22 L420,0 Z",
      sierra2: "M305,35 Q355,68 420,58 L420,95 Q345,98 292,62 Z",
      rutaPath: "M 92,56 C 138,76 172,96 218,118 C 254,135 282,144 316,154",
      ox: 92, oy: 56,
      dx: 316, dy: 154,
      mx: 204, my: 111,
      vx: 152, vy: 84,
      parada: "Parada Cañete",
      escudo: "PE-1S"
    },
    "costa-norte": {
      mar: "M0,0 L165,0 Q138,65 110,115 T62,210 L0,210 Z",
      costaLinea: "M165,0 Q138,65 110,115 T62,210",
      valle1: "M118,125 Q162,115 188,142 Q155,165 112,150 Z",
      valle2: "M168,38 Q215,28 242,56 Q208,78 164,64 Z",
      sierra1: "M270,0 Q315,58 375,85 L420,85 L420,0 Z",
      sierra2: "M255,105 Q318,132 420,125 L420,178 Q305,175 245,142 Z",
      rutaPath: "M 96,162 C 122,126 144,96 168,68 C 186,48 198,38 214,28",
      ox: 96, oy: 162,
      dx: 214, dy: 28,
      mx: 156, my: 82,
      vx: 132, vy: 112,
      parada: "Control Chimbote",
      escudo: "PE-1N"
    },
    "costa-sierra": {
      mar: "M0,0 L78,0 Q92,85 68,210 L0,210 Z",
      costaLinea: "M78,0 Q92,85 68,210",
      valle1: "M90,82 Q132,72 152,96 Q125,116 88,104 Z",
      valle2: "M295,126 Q340,115 368,142 Q335,166 292,152 Z",
      sierra1: "M185,15 Q245,55 315,35 L420,20 L420,92 Q305,105 192,68 Z",
      sierra2: "M210,95 Q285,125 385,112 L420,145 L420,195 L225,180 Z",
      rutaPath: "M 86,96 C 142,84 188,64 238,76 C 282,86 308,118 338,144",
      ox: 86, oy: 96,
      dx: 338, dy: 144,
      mx: 218, my: 72,
      vx: 158, vy: 76,
      parada: "Paso Ticlio / Altura",
      escudo: "PE-22"
    },
    "sierra-costa": {
      mar: "M0,0 L78,0 Q92,85 68,210 L0,210 Z",
      costaLinea: "M78,0 Q92,85 68,210",
      valle1: "M295,126 Q340,115 368,142 Q335,166 292,152 Z",
      valle2: "M90,82 Q132,72 152,96 Q125,116 88,104 Z",
      sierra1: "M185,15 Q245,55 315,35 L420,20 L420,92 Q305,105 192,68 Z",
      sierra2: "M210,95 Q285,125 385,112 L420,145 L420,195 L225,180 Z",
      rutaPath: "M 338,144 C 308,118 282,86 238,76 C 188,64 142,84 82,96",
      ox: 338, oy: 144,
      dx: 82, dy: 96,
      mx: 218, my: 72,
      vx: 274, vy: 94,
      parada: "Descanso Huancavelica",
      escudo: "PE-28A"
    }
  };

  const g = escenarios[perfilGeo] || escenarios["costa-sur"];
  const cx = 210, cy = 105;
  const transform = zoom !== 1 ? `translate(${cx} ${cy}) scale(${zoom}) translate(${-cx} ${-cy})` : "";

  return `
    <svg viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="cuadricula-mapa-${uid}" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M 28 0 L 0 0 0 28" fill="none" class="mapa-grid-line" stroke-width="0.7"/>
        </pattern>
        <filter id="sombra-pin-${uid}" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-opacity="0.28"/>
        </filter>
      </defs>

      <g transform="${transform}">
        <!-- Base terrestre y cuadrícula cartográfica -->
        <rect width="420" height="210" class="mapa-tierra"/>
        <rect width="420" height="210" fill="url(#cuadricula-mapa-${uid})"/>

        <!-- Relieve andino y valles agrícolas -->
        <path d="${g.sierra1}" class="mapa-relieve"/>
        <path d="${g.sierra2}" class="mapa-relieve-suave"/>
        <path d="${g.valle1}" class="mapa-valle"/>
        <path d="${g.valle2}" class="mapa-valle"/>

        <!-- Océano Pacífico y borde costero -->
        <path d="${g.mar}" class="mapa-mar"/>
        <path d="${g.costaLinea}" fill="none" class="mapa-costa" stroke-width="2.2"/>

        <!-- Red vial secundaria y tramas urbanas -->
        <g class="mapa-via-sec" fill="none" stroke-width="2.2" stroke-linecap="round">
          <path d="M 40,30 L 160,185"/>
          <path d="M 110,12 L 265,195"/>
          <path d="M 15,135 L 395,78"/>
          <path d="M 190,10 L 360,190"/>
        </g>

        <!-- Cuadrícula urbana en origen y destino -->
        <g class="mapa-urbano" stroke-width="1.4" opacity="0.75">
          <rect x="${g.ox - 18}" y="${g.oy - 14}" width="36" height="28" rx="4" fill="none"/>
          <path d="M${g.ox - 18},${g.oy} H${g.ox + 18} M${g.ox},${g.oy - 14} V${g.oy + 14}"/>
          <rect x="${g.dx - 18}" y="${g.dy - 14}" width="36" height="28" rx="4" fill="none"/>
          <path d="M${g.dx - 18},${g.dy} H${g.dx + 18} M${g.dx},${g.dy - 14} V${g.dy + 14}"/>
        </g>

        <!-- Carretera principal (borde + trazo de ruta activa) -->
        <path d="${g.rutaPath}" fill="none" class="mapa-ruta-borde" stroke-width="8.5" stroke-linecap="round"/>
        <path d="${g.rutaPath}" fill="none" class="mapa-ruta-linea" stroke-width="4.5" stroke-linecap="round"/>
        <path d="${g.rutaPath}" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="6 6" stroke-linecap="round" opacity="0.85"/>

        <!-- Escudo vial de carretera -->
        <g transform="translate(${g.mx - 22}, ${g.my - 26})" filter="url(#sombra-pin-${uid})">
          <rect width="44" height="17" rx="4" class="mapa-escudo-bg"/>
          <text x="22" y="11.5" text-anchor="middle" font-size="8.5" font-weight="700" class="mapa-escudo-txt">${g.escudo}</text>
        </g>

        <!-- Punto intermedio de descanso -->
        <circle cx="${g.mx}" cy="${g.my}" r="4" fill="#ffffff" stroke="#c98a00" stroke-width="2.2"/>

        <!-- Marcador de vehículo / Copiloto BÚHO en ruta -->
        <g transform="translate(${g.vx}, ${g.vy})" filter="url(#sombra-pin-${uid})">
          <circle r="11" fill="#26275f" opacity="0.22"/>
          <circle r="6.5" fill="#26275f" stroke="#ffffff" stroke-width="2"/>
          <circle r="2" fill="#7be0a8"/>
        </g>

        <!-- Pin Origen (Verde) + Etiqueta -->
        <g transform="translate(${g.ox}, ${g.oy})" filter="url(#sombra-pin-${uid})">
          <circle r="12" fill="#1a8a4a" opacity="0.24"/>
          <circle r="6.5" fill="#1a8a4a" stroke="#ffffff" stroke-width="2.2"/>
          <g transform="translate(-34, -27)">
            <rect width="68" height="18" rx="9" fill="#1a8a4a"/>
            <text x="34" y="12" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">${r.origen}</text>
          </g>
        </g>

        <!-- Pin Destino (Rojo) + Etiqueta -->
        <g transform="translate(${g.dx}, ${g.dy})" filter="url(#sombra-pin-${uid})">
          <circle r="12" fill="#cf2d2d" opacity="0.22"/>
          <circle r="6.5" fill="#cf2d2d" stroke="#ffffff" stroke-width="2.2"/>
          <g transform="translate(-34, 11)">
            <rect width="68" height="18" rx="9" fill="#cf2d2d"/>
            <text x="34" y="12" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">${r.destino}</text>
          </g>
        </g>
      </g>
    </svg>`;
}

// Mapa SVG esquemático: respaldo cuando Leaflet no está disponible (mapa-real.js define renderizarMapaRuta)
function renderizarMapaRutaSVG(contenedor, opciones = {}) {
  if (!contenedor) return;
  let zoom = 1;
  let gpsTexto = "";
  const interactivo = opciones.interactivo !== false;

  const pintar = () => {
    const r = resolverRutaMapa(opciones.ruta);
    const riesgoClase = r.riesgo === "bajo" ? "tag-ok" : "tag-aviso";
    const selectorHTML = interactivo && opciones.permitirCambio
      ? `<select class="mapa-select" aria-label="Seleccionar ruta en el mapa">
          ${RUTAS.map((item, idx) => `<option value="${idx}" ${item.origen === r.origen && item.destino === r.destino ? "selected" : ""}>${item.origen} → ${item.destino}</option>`).join("")}
         </select>`
      : `<span class="mapa-ruta-titulo">${r.origen} → ${r.destino}</span>`;

    contenedor.innerHTML = `
      <div class="mapa-lienzo">${mapaSVG(r, zoom)}</div>
      <div class="mapa-hud-top">
        <div class="mapa-pill">
          <span class="mapa-dot ${r.enCurso ? "activo" : ""}" aria-hidden="true"></span>
          ${selectorHTML}
        </div>
        ${interactivo ? `
        <div class="mapa-controles" role="group" aria-label="Controles del mapa">
          <button type="button" class="mapa-btn" data-mapa-accion="gps" title="Ubicar mi GPS">GPS</button>
          <button type="button" class="mapa-btn" data-mapa-accion="zoom-in" aria-label="Acercar mapa">+</button>
          <button type="button" class="mapa-btn" data-mapa-accion="zoom-out" aria-label="Alejar mapa">−</button>
        </div>` : ""}
      </div>
      <div class="mapa-hud-bottom">
        <div class="mapa-datos">
          <strong>${r.km || 305} km</strong>
          <span>· ${r.duracion || "4 h 20 min"}</span>
          ${gpsTexto ? `<span class="mapa-gps-tag">· ${gpsTexto}</span>` : ""}
        </div>
        <div class="mapa-acciones-pie">
          <span class="tag ${riesgoClase}">Riesgo ${r.riesgo || "bajo"}</span>
          ${opciones.enlaceRutas ? `<a href="rutas.html" class="mapa-link">Rutas ›</a>` : ""}
        </div>
      </div>
    `;
  };

  contenedor.addEventListener("change", (e) => {
    const sel = e.target.closest(".mapa-select");
    if (!sel) return;
    const elegida = RUTAS[Number(sel.value)];
    if (elegida) {
      guardarJSON("buho_rutaElegida", elegida);
      opciones.ruta = elegida;
      const estadoSistema = document.getElementById("estado-sistema");
      if (estadoSistema) estadoSistema.textContent = "Ruta: " + elegida.origen + " → " + elegida.destino;
      pintar();
    }
  });

  contenedor.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mapa-accion]");
    if (!btn) return;
    const acc = btn.dataset.mapaAccion;
    if (acc === "zoom-in") {
      zoom = Math.min(1.65, Number((zoom + 0.2).toFixed(2)));
      pintar();
    } else if (acc === "zoom-out") {
      zoom = Math.max(1, Number((zoom - 0.2).toFixed(2)));
      pintar();
    } else if (acc === "gps") {
      if (!("geolocation" in navigator)) {
        gpsTexto = "GPS no disponible";
        pintar();
        return;
      }
      gpsTexto = "Ubicando…";
      pintar();
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          gpsTexto = `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`;
          pintar();
        },
        () => {
          const r = resolverRutaMapa(opciones.ruta);
          gpsTexto = (r.coords || "-12.046, -77.043").split("→")[0].trim() + " (ref.)";
          pintar();
        },
        { timeout: 5000 }
      );
    }
  });

  pintar();
}
