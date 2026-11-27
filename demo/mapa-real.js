// ===== BÚHO · mapa real =====
// Leaflet + OpenStreetMap/CARTO (mapa), Nominatim (buscador de destinos) y OSRM (ruta por carretera).
// Todo gratuito y sin claves. Se carga DESPUÉS de datos.js y vendor/leaflet y ANTES de app.js.
// Si Leaflet no cargó, renderizarMapaRuta cae al mapa SVG esquemático de datos.js.

const OSRM_URL = "https://router.project-osrm.org/route/v1/driving/";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/";
const TILES_CLARO = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const TILES_OSCURO = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const TILES_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

// Proveedores de mosaicos en orden de preferencia. Si uno falla (bloqueo de red, caída, límite),
// el mapa cambia solo al siguiente sin perder la vista.
const ATTR_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const ATTR_ESRI = 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ';
function proveedoresTiles(oscuro) {
  // CARTO ya exige API key (devuelve mosaicos con marca de agua), por eso no se usa.
  // El modo oscuro se logra con un filtro CSS (.tiles-oscuro) sobre mosaicos claros.
  const cls = oscuro ? "tiles-oscuro" : "";
  return [
    { url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", attr: ATTR_OSM, sub: "abc", cls },
    { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", attr: ATTR_ESRI, sub: "abc", cls },
  ];
}
function agregarTilesConRespaldo(mapa, oscuro) {
  const lista = proveedoresTiles(oscuro);
  let i = 0, errores = 0, capa = null;
  function poner() {
    if (capa) mapa.removeLayer(capa);
    const p = lista[i];
    errores = 0;
    capa = L.tileLayer(p.url, { maxZoom: 18, subdomains: p.sub, attribution: p.attr, className: p.cls });
    capa.on("tileerror", () => {
      errores++;
      if (errores >= 4 && i < lista.length - 1) { i++; poner(); }
    });
    capa.addTo(mapa);
    capa.bringToBack();
  }
  poner();
}

// ---- Utilidades geográficas ----
function parseCoordsRuta(r) {
  const n = String((r && r.coords) || "").match(/-?\d+(?:\.\d+)?/g);
  if (!n || n.length < 4) return null;
  const v = n.map(Number);
  return { o: [v[0], v[1]], d: [v[2], v[3]] };
}
const coordsTexto = (o, d) => `${o[0].toFixed(5)}, ${o[1].toFixed(5)} → ${d[0].toFixed(5)}, ${d[1].toFixed(5)}`;

function distKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

// Distancias acumuladas (km) a lo largo de la polilínea
function acumularRuta(pts) {
  const acum = [0];
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + distKm(pts[i - 1], pts[i]));
  return acum;
}

// Posición interpolada sobre la ruta para una fracción 0..1 del recorrido
function posicionEnRuta(pts, acum, fraccion) {
  if (!pts.length) return null;
  const total = acum[acum.length - 1] || 1;
  const objetivo = Math.max(0, Math.min(1, fraccion)) * total;
  let i = 1;
  while (i < acum.length - 1 && acum[i] < objetivo) i++;
  const tramo = acum[i] - acum[i - 1] || 1;
  const f = Math.max(0, Math.min(1, (objetivo - acum[i - 1]) / tramo));
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
}

function submuestrear(pts, max) {
  if (pts.length <= max) return pts;
  const paso = (pts.length - 1) / (max - 1), out = [];
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * paso)]);
  return out;
}

// Geometría real de la carretera (OSRM). Se guarda en localStorage para reutilizarla en Monitoreo.
// Si no hay internet, devuelve una línea recta estimada para que la app no se rompa.
async function obtenerGeometriaRuta(r) {
  const c = parseCoordsRuta(r);
  if (!c) return null;
  const clave = c.o.join(",") + ">" + c.d.join(",");
  const cache = leerJSON("buho_rutaGeom", null);
  if (cache && cache.clave === clave && cache.pts && cache.pts.length > 1) return cache;
  try {
    const ctrl = new AbortController();
    const corte = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch(`${OSRM_URL}${c.o[1]},${c.o[0]};${c.d[1]},${c.d[0]}?overview=full&geometries=geojson`, { signal: ctrl.signal });
    clearTimeout(corte);
    const data = await res.json();
    const ru = data.routes && data.routes[0];
    if (!ru) throw new Error("sin ruta");
    const out = {
      clave,
      pts: submuestrear(ru.geometry.coordinates.map(([lo, la]) => [la, lo]), 900),
      km: Math.max(1, Math.round(ru.distance / 1000)),
      min: Math.max(1, Math.round(ru.duration / 60)),
      real: true,
    };
    guardarJSON("buho_rutaGeom", out);
    return out;
  } catch (e) {
    const km = Math.max(1, Math.round(distKm(c.o, c.d) * 1.3));
    return { clave, pts: [c.o, c.d], km, min: Math.round((km / 55) * 60), real: false };
  }
}

// ---- Mapa de ruta interactivo ----
function renderizarMapaRuta(contenedor, opciones = {}) {
  if (!contenedor) return;
  if (typeof L === "undefined") return renderizarMapaRutaSVG(contenedor, opciones);

  const interactivo = opciones.interactivo !== false;
  const buscador = interactivo && !!opciones.permitirCambio;   // buscador solo en Inicio
  const guardarEleccion = !!opciones.permitirCambio;

  let r = { ...resolverRutaMapa(opciones.ruta) };
  if (!parseCoordsRuta(r)) r = { ...RUTAS[1], enCurso: !!r.enCurso };
  let token = 0, gpsTexto = "";

  contenedor.classList.add("mapa-real");
  contenedor.innerHTML = `
    <div class="mapa-leaflet"></div>
    <div class="mapa-hud-top ${interactivo ? "con-zoom" : ""}">
      ${buscador ? `
      <div class="mapa-busca">
        <input type="search" class="mapa-input" placeholder="Buscar destino (ej. Trujillo, Cusco…)" autocomplete="off" aria-label="Buscar destino en el Perú" aria-expanded="false">
        <ul class="mapa-sug" role="listbox" hidden></ul>
      </div>` : `
      <div class="mapa-pill"><span class="mapa-dot ${r.enCurso ? "activo" : ""}" aria-hidden="true"></span><span class="mapa-ruta-titulo"></span></div>`}
      ${interactivo ? `<button type="button" class="mapa-gps" title="Usar mi ubicación como origen">GPS</button>` : ""}
    </div>
    <div class="mapa-hud-bottom">
      <div class="mapa-datos"></div>
      <div class="mapa-acciones-pie"></div>
    </div>`;

  const el = (s) => contenedor.querySelector(s);
  const oscuro = typeof esTemaOscuro === "function" && esTemaOscuro();
  const mapa = L.map(el(".mapa-leaflet"), { zoomControl: false, preferCanvas: true, minZoom: 4 }).setView([-10, -76], 5);
  if (interactivo) L.control.zoom({ position: "topright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
  agregarTilesConRespaldo(mapa, oscuro);

  const icono = (clase) => L.divIcon({ className: "", html: `<span class="mapa-pin ${clase}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] });
  const mkOrigen = L.marker([0, 0], { icon: icono("pin-o"), keyboard: false }).addTo(mapa);
  const mkDestino = L.marker([0, 0], { icon: icono("pin-d"), draggable: interactivo && guardarEleccion, keyboard: false }).addTo(mapa);
  const etiqueta = (mk, clase) => mk.bindTooltip("", { permanent: true, direction: "top", offset: [0, -8], className: "mapa-tip " + clase });
  etiqueta(mkOrigen, "tip-o"); etiqueta(mkDestino, "tip-d");
  const lineaBorde = L.polyline([], { color: oscuro ? "#0f1420" : "#ffffff", weight: 9, opacity: 0.9, lineCap: "round" }).addTo(mapa);
  const linea = L.polyline([], { color: oscuro ? "#7e88ff" : "#26275f", weight: 5, lineCap: "round" }).addTo(mapa);

  function pintarDatos() {
    const min = r.min || 0;
    const riesgo = r.riesgo || (min ? riesgoPorMinutos(min) : "medio");
    const clase = riesgo === "bajo" ? "tag-ok" : riesgo === "medio" ? "tag-aviso" : "tag-alerta";
    const t = el(".mapa-ruta-titulo");
    if (t) t.textContent = r.origen + " → " + r.destino;
    el(".mapa-datos").innerHTML = r.calculando
      ? `<span>Calculando ruta…</span>`
      : `<strong>${r.km} km</strong><span>· ${r.duracion}</span>${gpsTexto ? `<span class="mapa-gps-tag">· ${gpsTexto}</span>` : ""}`;
    el(".mapa-acciones-pie").innerHTML =
      `<span class="tag ${clase}">Riesgo ${riesgo}</span>` + (opciones.enlaceRutas ? `<a href="rutas.html" class="mapa-link">Rutas ›</a>` : "");
    mkOrigen.setTooltipContent(r.origen);
    mkDestino.setTooltipContent(r.destino);
    const es = document.getElementById("estado-sistema");
    if (es && guardarEleccion) es.textContent = "Ruta: " + r.origen + " → " + r.destino;
  }

  // Calcula la carretera real, la dibuja y actualiza km / tiempo / riesgo
  async function cargarRuta(ajustar = true) {
    const c = parseCoordsRuta(r);
    const mi = ++token;
    mkOrigen.setLatLng(c.o);
    mkDestino.setLatLng(c.d);
    r.calculando = true;
    pintarDatos();
    const geo = await obtenerGeometriaRuta(r);
    if (mi !== token) return;                      // llegó una búsqueda más nueva
    r.calculando = false;
    r.km = geo.km;
    r.min = geo.min;
    r.duracion = fmtDuracion(geo.min);
    r.riesgo = riesgoPorMinutos(geo.min);
    lineaBorde.setLatLngs(geo.pts);
    linea.setLatLngs(geo.pts);
    linea.setStyle({ dashArray: geo.real ? null : "8 8" });
    if (ajustar) mapa.fitBounds(L.latLngBounds(geo.pts), { padding: [48, 48], maxZoom: 12 });
    if (guardarEleccion) {
      const { calculando, enCurso, ...limpia } = r;
      guardarJSON("buho_rutaElegida", limpia);
    }
    pintarDatos();
  }

  function fijarDestino(lat, lon, nombre) {
    const o = parseCoordsRuta(r).o;
    r = { origen: r.origen, destino: nombre, via: "", coords: coordsTexto(o, [lat, lon]), enCurso: r.enCurso };
    cargarRuta();
  }
  function fijarOrigen(lat, lon, nombre) {
    const d = parseCoordsRuta(r).d;
    r = { origen: nombre, destino: r.destino, via: "", coords: coordsTexto([lat, lon], d), enCurso: r.enCurso };
    cargarRuta();
  }
  function elegirPreset(p) {
    r = { ...p, enCurso: r.enCurso };
    cargarRuta();
  }

  const nombreCorto = (txt) => String(txt || "").split(",")[0].trim() || "Destino";

  // Pone nombre real a un punto tocado en el mapa (geocodificación inversa)
  async function nombrarPunto(lat, lon) {
    try {
      const res = await fetch(`${NOMINATIM_URL}reverse?format=jsonv2&zoom=10&accept-language=es&lat=${lat}&lon=${lon}`);
      const d = await res.json();
      const a = d.address || {};
      return a.city || a.town || a.village || a.county || a.state || nombreCorto(d.display_name) || "Punto en el mapa";
    } catch (e) { return "Punto en el mapa"; }
  }
  async function destinoDesdePunto(lat, lon) {
    fijarDestino(lat, lon, "Punto en el mapa");
    const nombre = await nombrarPunto(lat, lon);
    if (parseCoordsRuta(r) && r.destino === "Punto en el mapa") {
      r.destino = nombre;
      if (guardarEleccion && !r.calculando) { const { calculando, enCurso, ...l } = r; guardarJSON("buho_rutaElegida", l); }
      pintarDatos();
    }
  }

  if (interactivo && guardarEleccion) {
    mapa.on("click", (e) => destinoDesdePunto(e.latlng.lat, e.latlng.lng));
    mkDestino.on("dragend", () => { const p = mkDestino.getLatLng(); destinoDesdePunto(p.lat, p.lng); });
  }

  // ---- Buscador de destinos ----
  if (buscador) {
    const input = el(".mapa-input"), lista = el(".mapa-sug");
    let temporizador, resultados = [];
    const cerrar = () => { lista.hidden = true; input.setAttribute("aria-expanded", "false"); };
    const abrir = () => { lista.hidden = false; input.setAttribute("aria-expanded", "true"); };
    const fila = (titulo, detalle, alElegir) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      const b = document.createElement("b"); b.textContent = titulo;
      li.appendChild(b);
      if (detalle) { const s = document.createElement("small"); s.textContent = detalle; li.appendChild(s); }
      if (alElegir) li.addEventListener("click", () => { cerrar(); alElegir(); });
      else li.className = "info";
      return li;
    };
    const cabecera = (t) => { const li = document.createElement("li"); li.className = "cab"; li.textContent = t; return li; };

    function mostrarPresets() {
      lista.replaceChildren(cabecera("Rutas frecuentes"));
      RUTAS.forEach((p) => lista.appendChild(fila(p.origen + " → " + p.destino, p.km + " km · " + p.duracion, () => { input.value = ""; elegirPreset(p); })));
      abrir();
    }
    function mostrarResultados(items) {
      resultados = items;
      lista.replaceChildren(...(items.length
        ? items.map((it) => fila(nombreCorto(it.display_name), it.display_name.split(",").slice(1, 4).join(",").trim(),
            () => { input.value = ""; fijarDestino(Number(it.lat), Number(it.lon), nombreCorto(it.display_name)); }))
        : [fila("Sin resultados en Perú", "Prueba con otro nombre o toca el mapa", null)]));
      abrir();
    }
    async function buscar(q) {
      lista.replaceChildren(fila("Buscando…", "", null)); abrir();
      try {
        const res = await fetch(`${NOMINATIM_URL}search?format=jsonv2&countrycodes=pe&limit=6&accept-language=es&q=${encodeURIComponent(q)}`);
        if (input.value.trim() !== q) return;
        mostrarResultados(await res.json());
      } catch (e) {
        lista.replaceChildren(fila("No se pudo buscar", "Revisa tu conexión o elige una ruta frecuente", null)); abrir();
      }
    }
    input.addEventListener("focus", () => { if (input.value.trim().length < 3) mostrarPresets(); });
    input.addEventListener("input", () => {
      clearTimeout(temporizador);
      const q = input.value.trim();
      if (q.length < 3) { mostrarPresets(); return; }
      temporizador = setTimeout(() => buscar(q), 450);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { cerrar(); input.blur(); }
      if (e.key === "Enter") {
        e.preventDefault();
        const primero = lista.querySelector("li:not(.cab):not(.info)");
        if (primero) primero.click();
      }
    });
    document.addEventListener("click", (e) => { if (!el(".mapa-busca").contains(e.target)) cerrar(); });
  }

  // ---- Botón GPS: tu ubicación pasa a ser el origen ----
  const btnGps = el(".mapa-gps");
  if (btnGps) btnGps.addEventListener("click", () => {
    if (!("geolocation" in navigator)) { gpsTexto = "GPS no disponible"; pintarDatos(); return; }
    gpsTexto = "Ubicando…"; pintarDatos();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsTexto = "GPS ✓";
        if (guardarEleccion) fijarOrigen(pos.coords.latitude, pos.coords.longitude, "Mi ubicación");
        else { mapa.setView([pos.coords.latitude, pos.coords.longitude], 13); pintarDatos(); }
      },
      () => { gpsTexto = "GPS sin permiso"; pintarDatos(); },
      { timeout: 8000, enableHighAccuracy: true }
    );
  });

  setTimeout(() => mapa.invalidateSize(), 0);
  cargarRuta();
  return mapa;
}
