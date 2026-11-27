// -------------- MONITOREO DEL CONDUCTOR (CONECTADO AL PERFIL) --------------
(function () {
  if (pagina !== "monitoreo") return;

  const VISTAS = ["v-consent", "v-cal", "v-mon", "v-alerta", "v-resumen"];
  let vistaActual = "v-consent";
  const vista = (id) => {
    vistaActual = id;
    VISTAS.forEach((v) => {
      const el = $(v);
      if (el) el.hidden = v !== id;
    });
    document.body.dataset.vista = id;
    if (id !== "v-mon") setModoCabina(false);
    window.scrollTo(0, 0);
    if (id === "v-mon" && prog.mapa) setTimeout(() => prog.mapa.invalidateSize(), 0);
  };

  // Lectura dinámica de preferencias guardadas desde Perfil
  const SENS_MS = { alta: 1000, media: 1500, baja: 2000 };
  const SENS_LBL = { alta: "Alta (1.0 s)", media: "Media (1.5 s)", baja: "Baja (2.0 s)" };

  function obtenerConfig() {
    const sensKey = leer("buho_sensibilidad") || "media";
    const tipoAlerta = leer("buho_tipoAlerta") || "voz";
    const volPct = Math.max(20, Math.min(100, Number(leer("buho_volumen") || 70)));
    return {
      sensKey,
      microMs: SENS_MS[sensKey] || 1500,
      sensTexto: SENS_LBL[sensKey] || SENS_LBL.media,
      tipoAlerta,
      volPct,
      volumen: volPct / 100
    };
  }

  function pintarConfigActiva() {
    const cfg = obtenerConfig();
    if ($("cfg-activa")) {
      $("cfg-activa").textContent = `Sensibilidad: ${cfg.sensTexto} · ${cfg.tipoAlerta === "tono" ? "Tono" : "Voz"} (${cfg.volPct}%)`;
    }
  }
  pintarConfigActiva();

  // Modo Nocturno / Antideslumbramiento en Cabina
  let modoCabina = false;
  function setModoCabina(activo) {
    modoCabina = !!activo;
    const ov = $("overlay-cabina");
    const btn = $("btn-modo-cabina");
    if (ov) ov.hidden = !modoCabina;
    if (btn) {
      btn.setAttribute("aria-pressed", String(modoCabina));
      btn.classList.toggle("activo", modoCabina);
    }
  }
  if ($("btn-modo-cabina")) {
    $("btn-modo-cabina").addEventListener("click", () => setModoCabina(!modoCabina));
  }
  if ($("btn-salir-cabina")) {
    $("btn-salir-cabina").addEventListener("click", () => setModoCabina(false));
  }

  const ruta = leerJSON("buho_rutaElegida", null);
  const origen = ruta ? ruta.origen : "Ubicación actual";
  const destino = ruta ? ruta.destino : "Sin destino";
  const etiquetaRuta = ruta ? "Ruta: " + origen + " → " + destino : "Ruta libre (sin destino elegido)";
  if ($("ruta-mon")) $("ruta-mon").textContent = etiquetaRuta;
  if ($("ruta-cal")) $("ruta-cal").textContent = etiquetaRuta;

  // Variables del monitoreo
  let stream = null, faceLandmarker = null, rafId = null;
  let ses = null, alertaActual = null;
  let tickId, velId, beepId, escaladoId, audioCtx, wakeLock;
  let velActual = 0;
  const DEMO_X = 60;   // en el demo el viaje avanza 60 veces más rápido que en la realidad (1 = tiempo real)
  const prog = { activo: false, mapa: null, marcador: null, pts: [], acum: [], km: 0, recorrido: 0, gps: false, watchId: null, timerId: null, llego: false };
  const video = $("video-cal");
  const canvasMon = $("canvas-mon");
  const ctxMon = canvasMon ? canvasMon.getContext("2d") : null;
  const canvasLuz = document.createElement("canvas");
  canvasLuz.width = 64; canvasLuz.height = 48;
  const ctxLuz = canvasLuz.getContext("2d", { willReadFrequently: true });

  // Parámetros de detección
  const EAR_UMBRAL = 0.21;          // Ojos cerrados
  const DESVIO_MS = 3000;           // Distracción de 3 s (HU02)
  const MAR_UMBRAL = 0.60;          // Boca abierta (bostezo)
  const BOSTEZO_MS = 2000;          // Bostezo de 2 s (HU04)
  const ROSTRO_PERDIDO_MS = 15000;  // 15 s sin rostro (HU39)
  const GRACIA_OJOS_ABIERTOS_MS = 2000; // la alarma sigue 2 s más tras abrir los ojos
  const ESCALADO_NIVEL2_MS = 3800;  // Escalamiento a Nivel 2 si no hay reacción en 3.8 s

  let tOjosCerrados = 0, tOjosAbiertos = 0, tDesvio = 0, tBostezo = 0, tSinRostro = 0;
  let bostezoContado = false, avisoSinRostroDado = false;
  let bostezosRecientes = [];

  // Cálculos faciales
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function calcularEAR(lm) {
    const ear = (i) => (dist(lm[i[1]], lm[i[5]]) + dist(lm[i[2]], lm[i[4]])) / (2 * dist(lm[i[0]], lm[i[3]]));
    const izq = ear([33, 160, 158, 133, 153, 144]);
    const der = ear([362, 385, 387, 263, 373, 380]);
    return (izq + der) / 2;
  }
  function calcularMAR(lm) {
    return dist(lm[13], lm[14]) / dist(lm[78], lm[308]);
  }
  function cabezaDesviada(lm) {
    const dIzq = dist(lm[1], lm[234]);
    const dDer = dist(lm[1], lm[454]);
    const ratio = dIzq / (dIzq + dDer);
    return ratio < 0.28 || ratio > 0.72;
  }
  function medirBrillo() {
    if (!video || video.readyState < 2) return 0;
    ctxLuz.drawImage(video, 0, 0, 64, 48);
    const d = ctxLuz.getImageData(0, 0, 64, 48).data;
    let suma = 0;
    for (let i = 0; i < d.length; i += 4) suma += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return suma / (64 * 48);
  }

  // Cálculo transparente de confianza del modelo IA (0-100%)
  function calcularConfianzaIA(lm, brillo) {
    if (!lm) return 0;
    const nose = lm[1];
    const centradoX = Math.max(0, 1 - Math.abs(nose.x - 0.5) * 1.8);
    const centradoY = Math.max(0, 1 - Math.abs(nose.y - 0.5) * 1.8);
    const factorLuz = Math.min(1, Math.max(0.45, brillo / 95));
    const score = (0.45 + 0.30 * ((centradoX + centradoY) / 2) + 0.25 * factorLuz) * 100;
    return Math.round(Math.max(52, Math.min(99, score)));
  }

  function actualizarTelemetriaIA(lm, brillo, ear, mar) {
    const luzPct = Math.round(Math.min(100, (brillo / 160) * 100));
    const conf = calcularConfianzaIA(lm, brillo);
    const luzOk = brillo >= 45;

    if ($("cal-luz-pct")) $("cal-luz-pct").textContent = luzPct + "%";
    if ($("cal-conf-pct")) $("cal-conf-pct").textContent = lm ? conf + "%" : "0%";

    if ($("ia-luz-estado")) {
      $("ia-luz-estado").textContent = brillo >= 80 ? "Óptima" : luzOk ? "Aceptable" : "Baja luz";
    }
    if ($("ia-conf-badge")) {
      const badge = $("ia-conf-badge");
      badge.textContent = lm ? `Confianza ${conf}%` : "Sin rostro";
      badge.className = "tag " + (!lm ? "tag-alerta" : conf >= 80 && luzOk ? "tag-ok" : "tag-aviso");
    }
    if ($("cabina-conf")) {
      $("cabina-conf").textContent = lm ? `Confianza IA ${conf}%` : "Buscando rostro…";
    }
    if ($("banner-luz")) {
      $("banner-luz").hidden = !lm || luzOk;
    }
    if ($("m-mar")) {
      $("m-mar").textContent = typeof mar === "number" ? mar.toFixed(2) : "—";
    }
  }

  // Alertas de sonido y voz respetando volumen y tipo configurados en Perfil (y elevando a 100% en Nivel 2)
  function hablar(texto, forzarMaxVol) {
    const cfg = obtenerConfig();
    if (cfg.tipoAlerta === "tono" && !forzarMaxVol) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = "es-PE";
      u.volume = forzarMaxVol ? 1 : cfg.volumen;
      u.rate = forzarMaxVol ? 1.04 : 0.96;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  function beep(forzarMaxVol) {
    if (!audioCtx) return;
    const cfg = obtenerConfig();
    const vol = forzarMaxVol ? 1 : cfg.volumen;
    try {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = (cfg.tipoAlerta === "tono" || forzarMaxVol) ? "square" : "sine";
      o.frequency.value = forzarMaxVol ? 1040 : 880;
      g.gain.value = (cfg.tipoAlerta === "tono" || forzarMaxVol ? 0.38 : 0.22) * vol;
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.35);
    } catch (e) {}
  }

  // Carga del modelo MediaPipe
  async function cargarModelo() {
    if (faceLandmarker) return true;
    try {
      $("estado-cam").textContent = "Cargando detector facial…";
      const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
      faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        numFaces: 1
      });
      return true;
    } catch (e) {
      $("estado-cam").textContent = "No se pudo cargar el modelo IA (revisa tu conexión).";
      return false;
    }
  }

  // Control de cámara
  async function iniciarCamara() {
    vista("v-cal");
    $("err-permiso").hidden = true;
    $("btn-iniciar-ruta").disabled = true;
    $("chk-cam").className = "";
    $("chk-rostro").className = "";
    $("chk-luz").className = "";

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      video.srcObject = stream;
      await video.play();
      $("chk-cam").className = "ok";
      const okModelo = await cargarModelo();
      if (okModelo) bucleVision();
    } catch (e) {
      $("chk-cam").className = "mal";
      $("estado-cam").textContent = "Permiso de cámara denegado";
      $("err-permiso").hidden = false;
    }
  }

  function detenerCamara() {
    cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (video) video.srcObject = null;
  }

  // Procesamiento de video
  let ultimoVideoTime = -1;
  function bucleVision() {
    rafId = requestAnimationFrame(bucleVision);
    if (!faceLandmarker || !video || video.readyState < 2) return;
    if (video.currentTime === ultimoVideoTime) return;
    ultimoVideoTime = video.currentTime;

    const ahora = performance.now();
    const res = faceLandmarker.detectForVideo(video, ahora);
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    const brillo = medirBrillo();

    // Calibración de cámara (HU37)
    if (vistaActual === "v-cal") {
      const luzOk = brillo >= 45;
      const rostroOk = !!lm;
      $("chk-rostro").className = rostroOk ? "ok" : "mal";
      $("chk-luz").className = luzOk ? "ok" : "mal";
      $("guia-cal").classList.toggle("ok", rostroOk && luzOk);
      actualizarTelemetriaIA(lm, brillo, null, null);
      $("estado-cam").textContent = !rostroOk
        ? "Rostro no detectado, ajusta la cámara"
        : !luzOk ? "Poca iluminación en cabina" : "Encuadre listo · Confianza óptima";
      $("btn-iniciar-ruta").disabled = !(rostroOk && luzOk);
      return;
    }

    // Monitoreo activo o alerta
    if (vistaActual !== "v-mon" && vistaActual !== "v-alerta") return;

    // Renderizar vista previa en vivo en v-mon
    if (vistaActual === "v-mon" && canvasMon && ctxMon) {
      if (canvasMon.width !== video.videoWidth || canvasMon.height !== video.videoHeight) {
        canvasMon.width = video.videoWidth || 640;
        canvasMon.height = video.videoHeight || 480;
      }
      ctxMon.drawImage(video, 0, 0, canvasMon.width, canvasMon.height);
    }

    if (!lm) {
      $("banner-rostro").hidden = false;
      $("m-ear").textContent = "—";
      actualizarTelemetriaIA(null, brillo, null, null);
      if ($("estado-mon-cam")) $("estado-mon-cam").textContent = "Buscando rostro del conductor…";
      if (!tSinRostro) tSinRostro = ahora;
      if (ahora - tSinRostro >= ROSTRO_PERDIDO_MS && !avisoSinRostroDado) {
        avisoSinRostroDado = true;
        beep(false);
        hablar("Cámara desalineada. No veo tu rostro.", false);
      }
      return;
    }

    // Rostro recuperado
    $("banner-rostro").hidden = true;
    tSinRostro = 0;
    avisoSinRostroDado = false;

    const ear = calcularEAR(lm);
    const mar = calcularMAR(lm);
    const desviado = cabezaDesviada(lm);
    $("m-ear").textContent = ear.toFixed(2);
    actualizarTelemetriaIA(lm, brillo, ear, mar);

    if ($("estado-mon-cam")) {
      $("estado-mon-cam").textContent = ear < EAR_UMBRAL
        ? "Ojos cerrados detectados…"
        : desviado ? "Mirada desviada de la vía…"
        : "Rostro seguido en tiempo real · Atención normal";
    }

    // Cierre automático de alertas
    if (alertaActual && !alertaActual.simulada) {
      if (alertaActual.tipo === "micro") {
        if (ear >= EAR_UMBRAL) {
          // Ojos abiertos: la alarma sigue sonando 2 s más antes de apagarse
          if (!tOjosAbiertos) tOjosAbiertos = ahora;
          const faltan = GRACIA_OJOS_ABIERTOS_MS - (ahora - tOjosAbiertos);
          if (faltan <= 0) { cerrarAlerta("auto"); return; }
          else $("al-sub").textContent = `Ojos abiertos · la alerta se apaga en ${Math.ceil(faltan / 1000)} s`;
        } else if (tOjosAbiertos) {
          // Volvió a cerrar los ojos durante los 2 s: se cancela el apagado
          tOjosAbiertos = 0;
          $("al-sub").textContent = alertaActual.nivel === 2
            ? "Sin reacción detectada · Detente en un lugar seguro"
            : TEXTOS.micro.s;
        }
      }
      if (alertaActual.tipo === "distraccion" && !desviado) cerrarAlerta("auto");
      return;
    }

    // Detección de microsueño usando sensibilidad configurada en Perfil (HU01 + HU40)
    const microUmbralMs = obtenerConfig().microMs;
    if (ear < EAR_UMBRAL) {
      if (!tOjosCerrados) tOjosCerrados = ahora;
      if (ahora - tOjosCerrados >= microUmbralMs) {
        tOjosCerrados = 0;
        disparar("micro", false);
        return;
      }
    } else {
      tOjosCerrados = 0;
    }

    // Detección de distracción (HU02)
    if (desviado) {
      if (!tDesvio) tDesvio = ahora;
      if (ahora - tDesvio >= DESVIO_MS) {
        tDesvio = 0;
        disparar("distraccion", false);
        return;
      }
    } else {
      tDesvio = 0;
    }

    // Detección de bostezos (HU04)
    if (mar > MAR_UMBRAL) {
      if (!tBostezo) tBostezo = ahora;
      if (ahora - tBostezo >= BOSTEZO_MS && !bostezoContado) {
        bostezoContado = true;
        ses.eventos.push({ t: Date.now(), tipo: "bostezo", nivel: 1 });
        actualizarFatiga();
        const hace5Min = Date.now() - 5 * 60000;
        bostezosRecientes = bostezosRecientes.filter((t) => t >= hace5Min);
        bostezosRecientes.push(Date.now());
        if (bostezosRecientes.length >= 3) {
          bostezosRecientes = [];
          beep(false);
          hablar("Sugerimos ventilar la cabina y planificar una pausa.", false);
          aviso("3 bostezos detectados: ventila la cabina.");
        }
      }
    } else {
      tBostezo = 0;
      bostezoContado = false;
    }
  }

  // Sesión de monitoreo
  async function iniciarSesion() {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    ses = { inicio: Date.now(), eventos: [] };
    alertaActual = null;
    pintarConfigActiva();
    guardarJSON("buho_rutaActual", { origen, destino, inicio: ses.inicio, coords: ruta && ruta.coords, km: ruta && ruta.km, duracion: ruta && ruta.duracion, riesgo: ruta && ruta.riesgo });
    guardar("buho_calibracion", String(ses.inicio));
    try { wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}
    vista("v-mon");

    clearInterval(tickId);
    tickId = setInterval(() => {
      const s = Math.floor((Date.now() - ses.inicio) / 1000);
      const txtReloj = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
      $("m-tiempo").textContent = txtReloj;
      if ($("cabina-tiempo")) $("cabina-tiempo").textContent = txtReloj;
    }, 500);

    clearInterval(velId);
    velActual = 42;
    $("m-vel").textContent = velActual;
    $("al-vel").textContent = velActual;
    velId = setInterval(() => {
      if (prog.gps) return;   // con GPS real la velocidad la marca el GPS
      velActual = Math.max(25, Math.min(60, velActual + Math.round((Math.random() - 0.5) * 6)));
      $("m-vel").textContent = velActual;
      $("al-vel").textContent = velActual;
    }, 1500);

    iniciarProgreso();
    actualizarFatiga();
  }

  const viajeTemp = () => ({ eventos: ses.eventos.map((e) => ({ h: new Date(e.t).getHours(), tipo: e.tipo, nivel: e.nivel || 1 })) });

  function actualizarFatiga() {
    const n = indiceFatiga(viajeTemp());
    const nivelTexto = n < 30 ? "Baja" : n < 60 ? "Moderada" : "Alta";
    $("barra-in").style.width = Math.max(n, 4) + "%";
    $("barra-in").style.background = n < 30 ? "var(--ok)" : n < 60 ? "var(--warn)" : "var(--danger)";
    $("barra").setAttribute("aria-valuenow", n);
    $("nivel-txt").textContent = nivelTexto;
    if ($("cabina-fatiga")) $("cabina-fatiga").textContent = nivelTexto;
    $("m-alertas").textContent = ses.eventos.length;
  }

  const TEXTOS = {
    micro: { t: "¡MANTENTE ALERTA!", s: "Cierre prolongado de ojos detectado", v: "Atención. Busca un lugar seguro para detenerte y descansar." },
    distraccion: { t: "MIRA AL FRENTE", s: "Mirada sostenida fuera de la vía", v: "Atención al frente. Mantén tu mirada en la vía." },
  };

  function escalarANivel2() {
    if (!alertaActual || alertaActual.nivel === 2) return;
    alertaActual.nivel = 2;
    if ($("al-nivel-tag")) $("al-nivel-tag").textContent = "NIVEL 2 · ALERTA CRÍTICA ESCALONADA";
    if ($("al-circulo")) $("al-circulo").classList.add("nivel-2");
    $("al-titulo").textContent = "¡DETÉN EL VEHÍCULO!";
    $("al-sub").textContent = "Sin reacción detectada · Escalamiento automático activo";
    if ($("al-voz-eti")) $("al-voz-eti").textContent = "ALERTA CRÍTICA ESCALONADA (100% VOLUMEN)";
    const msgCritico = "Alerta crítica. No detectamos reacción. Detén el vehículo de inmediato en un lugar seguro.";
    $("al-voz").textContent = "“" + msgCritico + "”";

    // Habilitar llamada rápida a contacto de emergencia configurado en Perfil
    const p = perfil();
    const btnEmerg = $("btn-alerta-contacto");
    if (btnEmerg) {
      if (p.ctel && p.ctel !== "—") {
        btnEmerg.href = "tel:" + p.ctel.replace(/\s+/g, "");
        btnEmerg.textContent = `Llamar a ${p.contacto || "emergencia"} (${p.ctel})`;
      } else {
        btnEmerg.href = "tel:106";
        btnEmerg.textContent = "Llamar a emergencias (106)";
      }
      btnEmerg.hidden = false;
    }

    clearInterval(beepId);
    beep(true);
    beepId = setInterval(() => beep(true), 650);
    if (navigator.vibrate) navigator.vibrate([400, 120, 400, 120, 500]);
    hablar(msgCritico, true);
  }

  function disparar(tipo, simulada) {
    if (alertaActual) return;
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    }
    const cfg = obtenerConfig();
    alertaActual = { tipo, inicio: Date.now(), simulada: !!simulada, nivel: 1 };
    tOjosAbiertos = 0;

    // Salir automáticamente del modo atenuado si salta una alerta
    setModoCabina(false);

    const x = TEXTOS[tipo];
    if ($("al-nivel-tag")) $("al-nivel-tag").textContent = "Nivel 1 · Aviso preventivo";
    if ($("al-circulo")) $("al-circulo").classList.remove("nivel-2");
    if ($("btn-alerta-contacto")) $("btn-alerta-contacto").hidden = true;

    $("al-titulo").textContent = x.t;
    $("al-sub").textContent = x.s;
    if ($("al-voz-eti")) {
      $("al-voz-eti").textContent = cfg.tipoAlerta === "tono"
        ? `ALERTA SONORA · TONO (${cfg.volPct}%)`
        : `ALERTA POR VOZ (${cfg.volPct}%)`;
    }
    $("al-voz").textContent = cfg.tipoAlerta === "tono"
      ? "Tono acústico continuo activo. Mantén la atención en la vía."
      : "“" + x.v + "”";
    vista("v-alerta");
    beep(false);
    clearInterval(beepId);
    beepId = setInterval(() => beep(false), cfg.tipoAlerta === "tono" ? 850 : 1400);
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    hablar(x.v, false);

    // Programar escalamiento a Nivel 2 si el conductor no reacciona en 3.8 s
    clearTimeout(escaladoId);
    escaladoId = setTimeout(() => {
      if (alertaActual) escalarANivel2();
    }, ESCALADO_NIVEL2_MS);

    if (simulada) {
      setTimeout(() => {
        if (alertaActual && alertaActual.simulada) cerrarAlerta("simulada");
      }, 6500);
    }
  }

  function cerrarAlerta(motivo) {
    if (!alertaActual) return;
    clearInterval(beepId);
    clearTimeout(escaladoId);
    try { speechSynthesis.cancel(); } catch (e) {}
    ses.eventos.push({
      t: Date.now(),
      tipo: alertaActual.tipo,
      nivel: alertaActual.nivel || 1,
      motivo: motivo || "confirmada"
    });
    alertaActual = null;
    tOjosAbiertos = 0;
    tOjosCerrados = 0;
    vista("v-mon");
    actualizarFatiga();
  }

  if ($("btn-confirmar-alerta")) {
    $("btn-confirmar-alerta").addEventListener("click", () => {
      cerrarAlerta("confirmada");
      aviso("Confirmación registrada. Mantente atento a la vía.");
    });
  }

  // ---- Avance del viaje en vivo sobre la ruta real ----
  function pintarProgreso() {
    const pct = prog.km ? Math.min(100, (prog.recorrido / prog.km) * 100) : 0;
    $("barra-progreso-viaje").style.width = pct.toFixed(1) + "%";
    $("pista-progreso").setAttribute("aria-valuenow", Math.round(pct));
    $("texto-progreso-ruta").textContent = `Avance: ${prog.recorrido.toFixed(1)} km / ${prog.km} km (${pct.toFixed(0)}%)`;
    $("texto-restante-ruta").textContent = prog.llego ? "¡Llegaste a tu destino!" : `Restante: ${Math.max(0, prog.km - prog.recorrido).toFixed(1)} km`;
    $("progreso-modo").textContent = prog.gps ? "GPS real" : `Demo ×${DEMO_X}`;
    $("m-vel-eti").textContent = prog.gps ? "Velocidad GPS" : "Velocidad simulada";
  }

  function moverVehiculo() {
    if (!prog.pts.length) return;
    const pos = posicionEnRuta(prog.pts, prog.acum, prog.recorrido / prog.km);
    if (prog.marcador && pos) {
      prog.marcador.setLatLng(pos);
      prog.mapa.panTo(pos, { animate: true });
    }
    pintarProgreso();
  }

  async function iniciarProgreso() {
    const card = $("card-progreso");
    if (!card || !ruta || !parseCoordsRuta(ruta)) return;   // ruta libre: no hay avance que mostrar
    card.hidden = false;
    prog.activo = true; prog.recorrido = 0; prog.gps = false; prog.llego = false; prog.km = ruta.km || 1;
    pintarProgreso();

    const geo = await obtenerGeometriaRuta(ruta);
    if (!prog.activo || !geo) return;
    prog.pts = geo.pts; prog.acum = acumularRuta(geo.pts); prog.km = geo.km;

    if (typeof L !== "undefined") {
      if (prog.mapa) { prog.mapa.remove(); prog.mapa = null; }
      const oscuro = typeof esTemaOscuro === "function" && esTemaOscuro();
      prog.mapa = L.map("mini-mapa-monitoreo", { zoomControl: false, attributionControl: false, preferCanvas: true });
      L.tileLayer(oscuro ? TILES_OSCURO : TILES_CLARO, { maxZoom: 18, subdomains: "abcd" }).addTo(prog.mapa);
      L.polyline(geo.pts, { color: oscuro ? "#0f1420" : "#ffffff", weight: 8, opacity: 0.9 }).addTo(prog.mapa);
      L.polyline(geo.pts, { color: oscuro ? "#7e88ff" : "#26275f", weight: 4, dashArray: geo.real ? null : "8 8" }).addTo(prog.mapa);
      const ic = (c) => L.divIcon({ className: "", html: `<span class="mapa-pin ${c}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] });
      L.marker(geo.pts[geo.pts.length - 1], { icon: ic("pin-d"), interactive: false }).addTo(prog.mapa);
      prog.marcador = L.marker(geo.pts[0], { icon: ic("pin-v"), interactive: false, zIndexOffset: 1000 }).addTo(prog.mapa);
      prog.mapa.setView(geo.pts[0], 11);
      setTimeout(() => prog.mapa.invalidateSize(), 0);
    }

    // GPS real: si el dispositivo se mueve de verdad (> 1.5 m/s) se usa su posición sobre la ruta
    if ("geolocation" in navigator) {
      try {
        prog.watchId = navigator.geolocation.watchPosition((p) => {
          if (!prog.activo || (p.coords.speed || 0) < 1.5) return;
          const aqui = [p.coords.latitude, p.coords.longitude];
          let mejor = 0, dMin = Infinity;
          prog.pts.forEach((q, i) => { const d = distKm(aqui, q); if (d < dMin) { dMin = d; mejor = i; } });
          if (dMin > 5) return;   // estás lejos de la ruta elegida: se mantiene la simulación
          prog.gps = true;
          prog.recorrido = (prog.acum[mejor] / prog.acum[prog.acum.length - 1]) * prog.km;
          velActual = Math.round(p.coords.speed * 3.6);
          $("m-vel").textContent = velActual;
          $("al-vel").textContent = velActual;
          moverVehiculo();
        }, () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
      } catch (e) {}
    }

    // Simulación: avanza cada segundo según la velocidad mostrada
    clearInterval(prog.timerId);
    prog.timerId = setInterval(() => {
      if (prog.gps || prog.llego) return;
      prog.recorrido = Math.min(prog.km, prog.recorrido + (velActual / 3600) * DEMO_X);
      if (prog.recorrido >= prog.km) { prog.llego = true; aviso("¡Llegaste a tu destino!"); }
      moverVehiculo();
    }, 1000);
    moverVehiculo();
  }

  function detenerProgreso() {
    prog.activo = false;
    clearInterval(prog.timerId);
    try { if (prog.watchId !== null) navigator.geolocation.clearWatch(prog.watchId); } catch (e) {}
    prog.watchId = null;
    if (prog.mapa) { prog.mapa.remove(); prog.mapa = null; }
  }

  // Eventos de botones
  $("chk-consent").addEventListener("change", (e) => {
    $("btn-consent-ok").disabled = !e.target.checked;
  });
  $("btn-consent-ok").addEventListener("click", () => {
    guardar("buho_consent", "1");
    iniciarCamara();
  });
  $("btn-reintentar-cam").addEventListener("click", iniciarCamara);
  $("btn-iniciar-ruta").addEventListener("click", iniciarSesion);
  $("btn-probar").addEventListener("click", () => disparar("micro", true));

  $("btn-finalizar").addEventListener("click", () => {
    clearInterval(tickId);
    clearInterval(velId);
    clearInterval(beepId);
    clearTimeout(escaladoId);
    detenerProgreso();
    detenerCamara();
    try { wakeLock && wakeLock.release(); } catch (e) {}
    const fin = Date.now(), f = new Date(ses.inicio), dos = (n) => String(n).padStart(2, "0");
    const viaje = {
      id: String(ses.inicio), origen, destino,
      fecha: f.getFullYear() + "-" + dos(f.getMonth() + 1) + "-" + dos(f.getDate()),
      horaInicio: dos(f.getHours()) + ":" + dos(f.getMinutes()),
      duracionMin: Math.max(1, Math.round((fin - ses.inicio) / 60000)),
      eventos: viajeTemp().eventos, muestra: false,
    };
    guardarViaje(viaje);
    quitar("buho_rutaActual");
    const c = conteos(viaje);
    $("res-sub").textContent = usuario + " · " + origen + " → " + destino;
    $("r-tiempo").textContent = fmtDuracion(viaje.duracionMin);
    $("r-total").textContent = viaje.eventos.length;
    $("r-micro").textContent = c.micro;
    $("r-bost").textContent = c.bostezo;
    $("r-dis").textContent = c.distraccion;
    vista("v-resumen");
  });

  window.addEventListener("beforeunload", detenerCamara);

  // Verificar consentimiento de cámara
  if (leer("buho_consent") === "1") {
    iniciarCamara();
  } else {
    vista("v-consent");
  }
})();
