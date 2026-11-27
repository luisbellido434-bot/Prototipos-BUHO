// ----------- LÓGICA GENERAL DE LA APLICACIÓN WEB BÚHO -----------

const $ = (id) => document.getElementById(id);
const pagina = document.body.dataset.pagina || "login";

// Aplicar tema guardado inmediatamente
if (typeof aplicarTema === "function" && typeof obtenerTema === "function") {
  aplicarTema(obtenerTema());
}

// Registro de Service Worker (PWA instalable en http/https)
if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// Mostrar avisos temporales
let toastTimer;
function aviso(texto) {
  let t = $("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.textContent = texto;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3000);
}

// Eventos de notificación
document.querySelectorAll("[data-pronto]").forEach((el) =>
  el.addEventListener("click", () => aviso(el.dataset.pronto))
);

// Descarga directa de acceso portátil HTML para ejecutar o guardar en el dispositivo
function descargarAccesoDirectoApp() {
  const urlActual = location.protocol === "file:"
    ? "index.html"
    : new URL("./index.html", window.location.href).href;

  const htmlPortatil = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>BÚHO · Copiloto Digital (Acceso Directo)</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:"Segoe UI",system-ui,sans-serif;background:#1b1c47;color:#fff;padding:20px;text-align:center}
    .card{max-width:420px;background:#26275f;border:1px solid rgba(255,255,255,.16);border-radius:18px;padding:30px 24px;box-shadow:0 20px 50px rgba(0,0,0,.35)}
    h1{margin:0 0 8px;font-size:1.7rem}
    p{color:#d3d6f5;font-size:.95rem;line-height:1.5;margin:0 0 22px}
    a{display:inline-block;background:#1a8a4a;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:12px}
  </style>
</head>
<body>
  <div class="card">
    <h1>BÚHO · Copiloto Digital</h1>
    <p>Acceso directo guardado de la aplicación web BÚHO para monitoreo preventivo de somnolencia.</p>
    <a href="${urlActual}">Abrir aplicación BÚHO</a>
  </div>
  <script>
    if (/^https?:/.test("${urlActual}")) {
      setTimeout(() => { window.location.href = "${urlActual}"; }, 600);
    }
  <\/script>
</body>
</html>`;

  const blob = new Blob([htmlPortatil], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "BUHO-Copiloto-Digital.html";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  aviso("Descargando acceso directo de BÚHO…");
}

function abrirModalInstalacion() {
  let dlg = $("dlg-instalar-app");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "dlg-instalar-app";
    dlg.className = "modal";
    dlg.innerHTML = `
      <h2 style="margin-bottom:6px">Descargar / Instalar BÚHO</h2>
      <p class="subtitulo" style="margin-bottom:14px">Guarda BÚHO en tu celular o computadora para abrirlo rápido y sin conexión en ruta.</p>
      <div class="instalar-opciones">
        <button type="button" class="btn btn-primario" id="btn-descargar-portatil">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
          Descargar acceso directo (.html)
        </button>
        <div class="instalar-guia">
          <strong>O instálalo como App nativa desde tu navegador:</strong>
          <ul>
            <li><b>Android (Chrome):</b> Menú <b>⋮</b> → <em>Instalar aplicación</em>.</li>
            <li><b>iPhone / iPad (Safari):</b> Botón <b>Compartir</b> → <em>Agregar a inicio</em>.</li>
            <li><b>PC / Laptop (Chrome o Edge):</b> Ícono <b>⊕</b> en la barra de direcciones → <em>Instalar</em>.</li>
          </ul>
        </div>
      </div>
      <button type="button" class="btn btn-borde" id="btn-cerrar-instalar" style="margin-top:14px">Cerrar</button>
    `;
    document.body.appendChild(dlg);
    dlg.querySelector("#btn-descargar-portatil").addEventListener("click", () => {
      descargarAccesoDirectoApp();
      dlg.close();
    });
    dlg.querySelector("#btn-cerrar-instalar").addEventListener("click", () => dlg.close());
  }
  dlg.showModal();
}

// Manejo de instalación PWA ("Formato App")
let deferredPrompt = null;
function actualizarBotonesInstalar() {
  const esStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  document.querySelectorAll("[data-instalar-app]").forEach((btn) => {
    btn.hidden = esStandalone;
  });
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  actualizarBotonesInstalar();
});
window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  actualizarBotonesInstalar();
  aviso("BÚHO instalado como aplicación.");
});
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-instalar-app]");
  if (!btn) return;
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    deferredPrompt = null;
    actualizarBotonesInstalar();
    if (res && res.outcome === "accepted") return;
  }
  abrirModalInstalacion();
});

// Validar sesión del usuario
const usuario = leer("buho_usuario");
if (pagina !== "login" && !usuario) window.location.replace("index.html");

// Mostrar errores de validación
function marcar(caja, msgId, texto) {
  $(caja).classList.toggle("error", !!texto);
  $(msgId).textContent = texto;
  const campo = $(caja).querySelector("input, select");
  if (campo) campo.setAttribute("aria-invalid", texto ? "true" : "false");
  return !texto;
}

// Navegación responsiva (barra inferior en móvil / sidebar lateral en escritorio)
const ICONOS = {
  inicio: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 2 12h3v8h5v-5h4v5h5v-8h3z"/></svg>',
  rutas: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15 9-2 5-4 1 2-5z"/></svg>',
  historial: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  perfil: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
};
const SECCIONES = [["inicio", "Inicio"], ["rutas", "Rutas"], ["historial", "Historial"], ["perfil", "Perfil"]];
if ($("nav")) {
  const brandHTML = `<div class="nav-brand"><img src="images/buho-img.png" alt=""><div>BÚHO<small>Copiloto Digital</small></div></div>`;
  const linksHTML = SECCIONES.map(([id, txt]) =>
    `<a href="${id === "inicio" ? "inicio" : id}.html" ${id === pagina ? 'aria-current="page"' : ""}>${ICONOS[id]}<span>${txt}</span></a>`
  ).join("");
  const footerHTML = `<div class="nav-footer">
    <button type="button" class="btn btn-instalar" data-instalar-app>Descargar / Instalar app</button>
    <a href="../index.html">← Página principal</a>
  </div>`;
  $("nav").innerHTML = brandHTML + linksHTML + footerHTML;
}
actualizarBotonesInstalar();

// -------- INICIO DE SESIÓN --------
const form = $("form-login");
if (form) {
  const correo = $("correo");
  const clave = $("clave");

  const regPrevio = leerJSON("buho_registro_demo", null);
  if (regPrevio && regPrevio.correo && !correo.value) {
    correo.value = regPrevio.correo;
  }

  const validarCorreo = () => {
    const v = correo.value.trim();
    if (!v) return marcar("caja-correo", "err-correo", "Escribe tu correo electrónico.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
      return marcar("caja-correo", "err-correo", "Revisa el formato, por ejemplo: nombre@gmail.com");
    return marcar("caja-correo", "err-correo", "");
  };
  const validarClave = () => {
    if (!clave.value) return marcar("caja-clave", "err-clave", "Escribe tu contraseña.");
    if (clave.value.length < 6) return marcar("caja-clave", "err-clave", "Usa al menos 6 caracteres.");
    return marcar("caja-clave", "err-clave", "");
  };

  correo.addEventListener("blur", validarCorreo);
  clave.addEventListener("blur", validarClave);

  $("ver-clave").addEventListener("click", (e) => {
    const visible = clave.type === "text";
    clave.type = visible ? "password" : "text";
    e.currentTarget.setAttribute("aria-pressed", String(!visible));
    e.currentTarget.setAttribute("aria-label", visible ? "Mostrar contraseña" : "Ocultar contraseña");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const okCorreo = validarCorreo();
    const okClave = validarClave();
    if (!okCorreo || !okClave) {
      (okCorreo ? clave : correo).focus();
      return;
    }
    const nombreBase = (regPrevio && regPrevio.nombre)
      ? regPrevio.nombre
      : correo.value.split("@")[0].replace(/[._-]+/g, " ");
    guardar("buho_usuario", nombreBase);
    const btn = $("btn-ingresar");
    btn.disabled = true;
    btn.textContent = "Ingresando…";
    setTimeout(() => (window.location.href = "inicio.html"), 500);
  });
}

// ------- PÁGINA DE INICIO -------
if (pagina === "inicio") {
  $("nombre").textContent = usuario;
  const p = perfil();
  $("rol").textContent = p.vehiculo ? "Conductor de " + p.vehiculo : "Conductor";

  $("txt-camara").textContent = leer("buho_consent") === "1" ? "autorizada" : "pendiente";
  const cal = Number(leer("buho_calibracion"));
  $("txt-calibracion").textContent = !cal ? "sin calibrar"
    : new Date(cal).toDateString() === new Date().toDateString() ? "hoy"
    : new Date(cal).toLocaleDateString("es-PE", { day: "numeric", month: "short" });
  const rutaMapa = resolverRutaMapa();
  $("estado-sistema").textContent = "Ruta: " + rutaMapa.origen + " → " + rutaMapa.destino;

  if ($("mapa-inicio") && typeof renderizarMapaRuta === "function") {
    renderizarMapaRuta($("mapa-inicio"), {
      ruta: rutaMapa,
      permitirCambio: true,
      enlaceRutas: true,
      interactivo: true
    });
  }

  const viajes = todosLosViajes();
  const ultimo = viajes[0];
  $("st-horas").textContent = fmtDuracion(viajes.reduce((a, v) => a + v.duracionMin, 0));
  $("st-viajes").textContent = viajes.length;
  $("st-ultimo").textContent = fmtDuracion(ultimo.duracionMin);
  $("txt-ultimo").textContent = "Último viaje recorrido: " + ultimo.origen + " → " + ultimo.destino;

  $("btn-monitoreo").addEventListener("click", () => (window.location.href = "monitoreo.html"));

  const niveles = [
    { clave: "bajo", texto: "BAJO", detalle: "Estado normal" },
    { clave: "media", texto: "MEDIA", detalle: "Señales leves de cansancio" },
    { clave: "alta", texto: "ALTA", detalle: "Riesgo alto: detente a descansar" },
  ];
  let idx = nivelIdx(ultimo);

  function pintarNivel() {
    const n = niveles[idx];
    const v = $("nivel-valor");
    v.textContent = n.texto;
    v.className = "nivel-valor " + n.clave;
    $("nivel-texto").textContent = n.detalle;
    [...$("barra").children].forEach((seg, i) => {
      seg.className = i <= idx ? "on-" + n.clave : "";
    });
  }
  pintarNivel();

  const sensMapInicio = { alta: "Alta (1.0 s)", media: "Media (1.5 s)", baja: "Baja (2.0 s)" };
  const sKeyInicio = leer("buho_sensibilidad") || "media";
  const tKeyInicio = leer("buho_tipoAlerta") || "voz";
  const vKeyInicio = leer("buho_volumen") || "70";
  if ($("inicio-cfg-tag")) {
    $("inicio-cfg-tag").textContent = `${(sensMapInicio[sKeyInicio] || "Media").split(" ")[0]} · ${tKeyInicio === "tono" ? "Tono" : "Voz"} ${vKeyInicio}%`;
  }
  if ($("link-alerta-emergencia")) {
    if (p.ctel && p.ctel !== "—") {
      $("link-alerta-emergencia").href = "tel:" + p.ctel.replace(/\s+/g, "");
      $("link-alerta-emergencia").textContent = `Llamar a ${p.contacto || "contacto"} (${p.ctel})`;
    } else {
      $("link-alerta-emergencia").href = "tel:106";
      $("link-alerta-emergencia").textContent = "Llamar a emergencias (106)";
    }
  }

  if ($("btn-probar-voz-inicio")) {
    $("btn-probar-voz-inicio").addEventListener("click", () => {
      const vol = Math.max(0.2, Math.min(1, Number(leer("buho_volumen") || 70) / 100));
      const tipo = leer("buho_tipoAlerta") || "voz";
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = tipo === "tono" ? "square" : "sine";
        o.frequency.value = 880;
        g.gain.value = 0.28 * vol;
        o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.3);
      } catch (e) {}
      if (tipo === "voz" && "speechSynthesis" in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance("Copiloto BÚHO activo. Audio verificado en cabina.");
        u.lang = "es-PE";
        u.volume = vol;
        speechSynthesis.speak(u);
      }
      aviso(`Audio probado (${tipo === "tono" ? "Tono" : "Voz"} al ${Math.round(vol * 100)}%).`);
    });
  }

  $("btn-simular").addEventListener("click", () => {
    idx = (idx + 1) % niveles.length;
    pintarNivel();
    if (niveles[idx].clave === "alta") $("alerta").showModal();
  });
  $("btn-alerta-ok").addEventListener("click", () => {
    $("alerta").close();
    idx = 0;
    pintarNivel();
    aviso("Confirmación registrada. Nivel reiniciado.");
  });
}

// --------- GESTIÓN DE RUTAS ----------
if (pagina === "rutas") {
  const act = leerJSON("buho_rutaActual", null);
  const caja = $("ruta-actual");
  if (act && Date.now() - act.inicio < 12 * 3600 * 1000) {
    const hora = new Date(act.inicio).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
    const min = Math.max(1, Math.round((Date.now() - act.inicio) / 60000));
    caja.innerHTML = `
      <span class="tag tag-ok">En camino</span>
      <p class="ruta-nombre">${act.origen} → ${act.destino}</p>
      <p class="subtitulo">Inicio: ${hora} · Transcurrido: ${fmtDuracion(min)}</p>
      <div class="mapa mapa-mini" id="mapa-ruta-actual" aria-label="Mapa de la ruta actual"></div>
      <div class="fila-btn">
        <a class="btn btn-primario" href="monitoreo.html">Retomar monitoreo</a>
        <button type="button" class="btn btn-borde" id="btn-cancelar-ruta" style="margin-top:0">Cancelar ruta</button>
      </div>`;
    if ($("mapa-ruta-actual") && typeof renderizarMapaRuta === "function") {
      renderizarMapaRuta($("mapa-ruta-actual"), { ruta: act, interactivo: true });
    }
    $("btn-cancelar-ruta").addEventListener("click", () => { quitar("buho_rutaActual"); location.reload(); });
  } else {
    caja.innerHTML = `
      <span class="tag">Sin ruta activa</span>
      <p class="subtitulo" style="margin-top:8px">No tienes un viaje en curso. Elige una ruta de la lista o inicia un monitoreo libre.</p>
      <a class="btn btn-primario" href="monitoreo.html">Iniciar monitoreo</a>`;
  }

  $("lista-rutas").innerHTML = RUTAS.map((r, i) => `
    <div class="ruta-item">
      <div><strong>${r.origen} → ${r.destino}</strong>
        <small>${r.km} km · ${r.duracion} · riesgo ${r.riesgo}</small></div>
      <button type="button" class="btn btn-primario" data-ruta="${i}">Iniciar</button>
    </div>`).join("");
  $("lista-rutas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ruta]");
    if (!b) return;
    guardarJSON("buho_rutaElegida", RUTAS[b.dataset.ruta]);
    window.location.href = "monitoreo.html";
  });

  const lvl = ["tag-ok", "tag-aviso", "tag-alerta"];
  $("lista-viajes").innerHTML = todosLosViajes().slice(0, 8).map((v) => {
    const n = nivelIdx(v), c = conteos(v);
    return `
    <article class="viaje">
      <div class="viaje-cab"><strong>${v.origen} → ${v.destino}</strong>${v.muestra ? '<span class="tag">ejemplo</span>' : '<span class="tag tag-ok">real</span>'}</div>
      <p>${fmtFecha(v.fecha)} · ${v.horaInicio} · ${fmtDuracion(v.duracionMin)}</p>
      <div class="chips">
        <span class="tag ${lvl[n]}">${v.eventos.length} alertas</span>
        <span class="tag">${c.micro} micro-sueños</span><span class="tag">${c.bostezo} bostezos</span><span class="tag">${c.distraccion} distracciones</span>
      </div>
    </article>`;
  }).join("");
}

// -------- HISTORIAL DE VIAJES --------
if (pagina === "historial") {
  const viajes = todosLosViajes();
  const totalAlertas = viajes.reduce((a, v) => a + v.eventos.length, 0);
  $("h-viajes").textContent = viajes.length;
  $("h-alertas").textContent = totalAlertas;
  $("h-prom").textContent = (totalAlertas / viajes.length).toFixed(1);

  function datosPorHora() {
    const c = new Array(24).fill(0);
    viajes.forEach((v) => v.eventos.forEach((e) => c[e.h]++));
    let a = 6, b = 20;
    c.forEach((n, h) => { if (n) { a = Math.min(a, h); b = Math.max(b, h); } });
    const etq = [], val = [];
    for (let h = a; h <= b; h++) { etq.push(h + "h"); val.push(c[h]); }
    return { etq, val, desde: a };
  }

  function datosPorMes() {
    const hoy = new Date(), etq = [], val = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const clave = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      etq.push(MESES[d.getMonth()]);
      val.push(viajes.filter((v) => v.fecha.startsWith(clave)).reduce((a, v) => a + v.eventos.length, 0));
    }
    return { etq, val };
  }

  function pintar(modo) {
    const { etq, val, desde } = modo === "hora" ? datosPorHora() : datosPorMes();
    const max = Math.max(...val, 1);
    const mayor = Math.max(...val);
    $("grafico").innerHTML = val.map((n, i) => `
      <div class="col">
        <span class="num">${n}</span>
        <div class="barra-g ${n === 0 ? "cero" : n === mayor ? "pico" : ""}" style="height:${Math.round((n / max) * 150)}px"></div>
        <span class="eti">${etq[i]}</span>
      </div>`).join("");
    $("grafico").setAttribute("aria-label", "Alertas " + (modo === "hora" ? "por hora del día" : "por mes") + ": " + etq.map((e, i) => e + " " + val[i]).join(", "));

    const i = val.indexOf(mayor);
    $("interpreta").textContent = mayor === 0 ? "Aún no hay alertas registradas."
      : modo === "hora"
        ? `Tu mayor frecuencia de alertas está entre las ${desde + i}:00 y las ${desde + i + 1}:00 (${mayor} alertas). Considera hacer una pausa antes de esa hora.`
        : `${etq[i]} fue el mes con más alertas (${mayor}). Revisa qué rutas y horarios usaste ese mes.`;
  }
  const botones = document.querySelectorAll(".segmentado button");
  botones.forEach((b) => b.addEventListener("click", () => {
    botones.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    pintar(b.dataset.modo);
  }));
  pintar("hora");

  // Descarga de reporte CSV e impresión PDF del historial
  if ($("btn-descargar-csv")) {
    $("btn-descargar-csv").addEventListener("click", () => {
      const filas = [
        ["Fecha", "Hora Inicio", "Origen", "Destino", "Duracion (min)", "Total Alertas", "Micro-suenos", "Bostezos", "Distracciones", "Registro"]
      ];
      viajes.forEach((v) => {
        const c = conteos(v);
        filas.push([
          v.fecha,
          v.horaInicio,
          v.origen,
          v.destino,
          v.duracionMin,
          v.eventos.length,
          c.micro,
          c.bostezo,
          c.distraccion,
          v.muestra ? "Ejemplo" : "Real"
        ]);
      });
      const csv = "﻿" + filas.map((f) => f.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "reporte-buho-historial.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      aviso("Reporte CSV descargado correctamente.");
    });
  }
  if ($("btn-imprimir-reporte")) {
    $("btn-imprimir-reporte").addEventListener("click", () => window.print());
  }

  // Desglose por tipo de señal y recomendación preventiva accionable
  const totales = viajes.reduce((acc, v) => {
    const c = conteos(v);
    acc.micro += c.micro;
    acc.bostezo += c.bostezo;
    acc.distraccion += c.distraccion;
    return acc;
  }, { micro: 0, bostezo: 0, distraccion: 0 });
  const sumaSenales = Math.max(1, totales.micro + totales.bostezo + totales.distraccion);

  if ($("desglose-senales")) {
    const filasSenales = [
      { nombre: "Micro-sueños (EAR)", cant: totales.micro, cls: "danger" },
      { nombre: "Bostezos repetitivos (MAR)", cant: totales.bostezo, cls: "warn" },
      { nombre: "Distracción visual (Mirada)", cant: totales.distraccion, cls: "navy" }
    ];
    $("desglose-senales").innerHTML = filasSenales.map((s) => {
      const pct = Math.round((s.cant / sumaSenales) * 100);
      return `
        <div class="desglose-item">
          <div class="desglose-top"><span>${s.nombre}</span><strong>${s.cant} (${pct}%)</strong></div>
          <div class="desglose-pista"><div class="desglose-fill ${s.cls}" style="width:${pct}%"></div></div>
        </div>`;
    }).join("");
  }

  const btnRecSens = $("btn-aplicar-sens-rec");
  const recTexto = $("rec-texto");
  if (recTexto) {
    const { etq, val, desde } = datosPorHora();
    const maxVal = Math.max(...val);
    const idxMax = val.indexOf(maxVal);
    const franja = maxVal > 0 ? `entre las ${desde + idxMax}:00 y las ${desde + idxMax + 1}:00` : "en rutas prolongadas";
    recTexto.textContent = totales.micro >= totales.bostezo
      ? `Predominan alertas por micro-sueño ${franja}. Programa una pausa de 15 min antes de ese horario y usa sensibilidad Alta.`
      : `Predominan bostezos tempranos ${franja}. Ventila la cabina y realiza estiramientos cada 2 horas.`;
  }
  if (btnRecSens) {
    const actualizarBtnRec = () => {
      const esAlta = (leer("buho_sensibilidad") || "media") === "alta";
      btnRecSens.textContent = esAlta ? "✓ Sensibilidad Alta activa" : "Activar sensibilidad Alta (1.0 s)";
      btnRecSens.disabled = esAlta;
    };
    actualizarBtnRec();
    btnRecSens.addEventListener("click", () => {
      guardar("buho_sensibilidad", "alta");
      actualizarBtnRec();
      aviso("Sensibilidad Alta (1.0 s) activada para tus próximos viajes.");
    });
  }
}

// ------------- PERFIL DEL CONDUCTOR Y CONFIGURACIÓN --------------
if (pagina === "perfil") {
  const p = perfil();
  const datos = {
    nombre: p.nombre || usuario || "Josue De la Cruz",
    licencia: p.licencia || "A-IIb",
    tel: p.tel || "987654321",
    vehiculo: p.vehiculo || "bus",
    contacto: p.contacto || "Luis De la Cruz",
    ctel: p.ctel || "987654321",
    ccorreo: p.ccorreo || "familia@gmail.com",
  };

  function sincronizarSwitchTema() {
    const oscuro = esTemaOscuro();
    if ($("chk-modo-oscuro")) $("chk-modo-oscuro").checked = oscuro;
    if ($("lbl-tema-actual")) $("lbl-tema-actual").textContent = oscuro ? "· Activado" : "· Desactivado";
  }

  function pintarPerfil() {
    $("perfil-nombre").textContent = datos.nombre.split(" ")[0];
    $("perfil-rol").textContent = "conductor";
    $("v-nombre").textContent = datos.nombre;
    $("v-licencia").textContent = datos.licencia;
    $("v-tel").textContent = datos.tel;
    $("v-contacto").textContent = datos.contacto;
    $("v-ctel").textContent = datos.ctel;
    $("v-ccorreo").textContent = datos.ccorreo;

    const sensMap = { alta: "Alta (1.0 s)", media: "Media (1.5 s)", baja: "Baja (2.0 s)" };
    const sensVal = leer("buho_sensibilidad") || "media";
    if ($("lbl-sens-actual")) $("lbl-sens-actual").textContent = "· " + (sensMap[sensVal] || sensMap.media);

    const tipoVal = leer("buho_tipoAlerta") || "voz";
    const volVal = leer("buho_volumen") || "70";
    if ($("lbl-sonido-actual")) $("lbl-sonido-actual").textContent = `· ${tipoVal === "tono" ? "Tono" : "Voz"} (${volVal}%)`;

    sincronizarSwitchTema();
  }
  pintarPerfil();

  // Interruptor de Modo Oscuro en Configuración
  if ($("chk-modo-oscuro")) {
    $("chk-modo-oscuro").addEventListener("change", (e) => {
      const activar = e.target.checked;
      aplicarTema(activar ? "oscuro" : "claro");
      sincronizarSwitchTema();
      aviso(activar ? "Modo oscuro activado." : "Modo claro activado.");
    });
  }

  function abrirEdicion() {
    $("p-nombre").value = datos.nombre;
    $("p-licencia").value = datos.licencia;
    $("p-tel").value = datos.tel;
    $("p-contacto").value = datos.contacto;
    $("p-ctel").value = datos.ctel;
    $("p-ccorreo").value = datos.ccorreo;
    $("dlg-perfil").showModal();
  }
  $("card-datos").addEventListener("click", abrirEdicion);
  $("card-contacto").addEventListener("click", abrirEdicion);
  $("btn-cerrar-perfil").addEventListener("click", () => $("dlg-perfil").close());

  $("form-perfil").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = $("p-nombre").value.trim();
    const tel = $("p-tel").value.trim();
    const ok1 = marcar("caja-nombre", "err-nombre", nombre.length < 2 ? "Escribe tu nombre." : "");
    const ok2 = marcar("caja-tel", "err-tel", tel && !/^9\d{8}$/.test(tel) ? "Usa 9 dígitos empezando con 9." : "");
    if (!ok1 || !ok2) return;

    Object.assign(datos, {
      nombre,
      licencia: $("p-licencia").value.trim() || "—",
      tel: tel || "—",
      contacto: $("p-contacto").value.trim() || "—",
      ctel: $("p-ctel").value.trim() || "—",
      ccorreo: $("p-ccorreo").value.trim() || "—",
    });
    guardarJSON("buho_perfil", datos);
    guardar("buho_usuario", datos.nombre);
    pintarPerfil();
    $("dlg-perfil").close();
    aviso("Perfil actualizado.");
  });

  // Configuración de sensibilidad (HU40)
  $("op-sensibilidad").addEventListener("click", () => {
    $("s-nivel").value = leer("buho_sensibilidad") || "media";
    $("dlg-sens").showModal();
  });
  $("btn-guardar-sens").addEventListener("click", () => {
    guardar("buho_sensibilidad", $("s-nivel").value);
    pintarPerfil();
    $("dlg-sens").close();
    aviso("Sensibilidad guardada y aplicada al monitoreo.");
  });

  // Configuración de sonido y volumen (HU06 y HU07)
  $("s-vol").addEventListener("input", (e) => {
    $("s-vol-txt").textContent = e.target.value + "%";
  });
  $("op-sonido").addEventListener("click", () => {
    $("s-tipo").value = leer("buho_tipoAlerta") || "voz";
    const vol = leer("buho_volumen") || "70";
    $("s-vol").value = vol;
    $("s-vol-txt").textContent = vol + "%";
    $("dlg-sonido").showModal();
  });
  if ($("btn-probar-sonido")) {
    $("btn-probar-sonido").addEventListener("click", () => {
      const tipo = $("s-tipo").value;
      const vol = Math.max(0.2, Math.min(1, Number($("s-vol").value) / 100));
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.35 * vol;
        o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.32);
      } catch (e) {}
      if (tipo === "voz" && "speechSynthesis" in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance("Prueba de alerta de voz configurada en BÚHO.");
        u.lang = "es-PE";
        u.volume = vol;
        speechSynthesis.speak(u);
      }
    });
  }
  $("btn-guardar-sonido").addEventListener("click", () => {
    guardar("buho_tipoAlerta", $("s-tipo").value);
    guardar("buho_volumen", $("s-vol").value);
    pintarPerfil();
    $("dlg-sonido").close();
    aviso("Preferencias de audio guardadas.");
  });

  $("btn-salir").addEventListener("click", () => {
    quitar("buho_usuario");
    window.location.href = "index.html";
  });
}
