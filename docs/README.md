# BÚHO — Tu copiloto digital incansable

Landing Page oficial y **Aplicación Web Progresiva (PWA)** del proyecto **BÚHO**, sistema de detección temprana de somnolencia y distracción en conductores mediante visión artificial en navegador con cámara web convencional y alertas escalonadas.

## Información Académica
- **Universidad:** Universidad Peruana de Ciencias Aplicadas (UPC) — Facultad de Ingeniería
- **Curso:** HCI for UX Design (`1ASI0784`)
- **Ciclo / Sección:** `2026-20` · Sección `15398`
- **Docentes:** Silvia Adelma Campos Benites / Marco Antoni Mendoza Rodríguez
- **Equipo BÚHO:**
  - Anderson Joel Calisaya Mamani (`U20251E654`)
  - Cristian Alberto Condori Chara (`U20251F004`)
  - Luis Felipe Delgado Choñocca (`U20251E611`)
  - Josue Kerip De la Cruz Huaman (`U20251F028`)
  - Luis Elias Bellido Isidro (`U20251G006`)

## Enlaces de Diseño UX/UI (Figma)
- **Wireflow Diagrams:** [Ver en Figma](https://www.figma.com/design/4PU8HNQwsg0uBlPmPsdUYm/Sin-t%C3%ADtulo?node-id=0-1&t=8QtFVVXF7SSsvQpr-1)
- **Prototipo Interactivo:** [Ver en Figma](https://www.figma.com/design/aOCbZjoe7BdxFTgxPzazMA/Prototipo-de-BUHO?node-id=0-1&t=YXYy5a5cdmF1ODlB-1)


## Mejoras UX/UI e Interacción Humano-IA Incorporadas
- **Transparencia del Modelo IA en Tiempo Real (Explainable AI):** Indicador en vivo de confianza de detección facial (`%`), luminosidad en cabina (`EAR` y `MAR`) y aviso proactivo ante baja iluminación.
- **Modo Nocturno Antideslumbramiento en Cabina:** Interfaz de bajo brillo para conducción nocturna que mantiene activo el monitoreo y las alertas de voz, desactivándose automáticamente ante cualquier alerta crítica.
- **Alerta Escalonada de 2 Niveles con Confirmación Activa:** Escalado progresivo desde aviso preventivo calmado (Nivel 1) hacia alerta crítica con volumen al 100 %, vibración reforzada, botón táctil de confirmación (`Estoy alerta`) y llamada directa al contacto de emergencia (Nivel 2).
- **Prueba de Audio en Cabina y Continuidad de Registro:** Verificación inmediata de voz/tono desde el panel principal y transferencia automática de datos del formulario de piloto al perfil del conductor.
- **Analítica Desglosada y Recomendación Preventiva:** Distribución porcentual por tipo de señal (micro-sueños, bostezos, distracciones) y ajuste de sensibilidad en un clic desde el historial.

## Estructura del Repositorio
```text
├── index.html               # Landing Page principal (punto de entrada GitHub Pages)
├── favicon.ico              # Ícono del sitio
├── .nojekyll                # Desactiva Jekyll en GitHub Pages
├── README.md                # Documentación del proyecto
├── assets/images/           # Recursos gráficos de la Landing Page
├── css/styles.css           # Hoja de estilos de la Landing Page
├── js/main.js               # Interactividad de la Landing Page
├── docs/README.md           # Documentación técnica extendida
└── demo/                    # Aplicación Web Responsive e Instalable (PWA)
    ├── index.html           # Inicio de sesión (diseño dividido en escritorio / móvil)
    ├── inicio.html          # Panel principal del conductor (Dashboard)
    ├── monitoreo.html       # Consentimiento, calibración y monitoreo en vivo con IA
    ├── rutas.html           # Selección de rutas y registro de viajes
    ├── historial.html       # Analítica visual por hora y por mes
    ├── perfil.html          # Perfil, contactos de emergencia y ajustes conectados
    ├── style.css            # Diseño responsive (sidebar en PC / barra inferior en móvil)
    ├── datos.js             # Persistencia local y métricas de fatiga
    ├── app.js               # Lógica de navegación, perfil e instalación PWA
    ├── monitoreo.js         # Motor MediaPipe FaceLandmarker + alertas configurables
    ├── manifest.webmanifest # Manifiesto de aplicación web instalable (PWA)
    ├── sw.js                # Service Worker para soporte offline del shell
    └── images/              # Íconos de aplicación (192x192, 512x512) y recursos UI
```

## Cómo ejecutar e instalar como App (PWA)
1. **En local (VS Code):** Abre la carpeta del proyecto, inicia **Live Server** sobre `index.html` o `demo/index.html` (`http://127.0.0.1:5500`). *(Nota: la cámara y los módulos ES requieren `http://localhost` o `https://`, no `file://`.)*
2. **En GitHub Pages:** Sube el contenido del repositorio a GitHub y activa **Settings → Pages → Deploy from branch (`main` / `/root`)**.
3. **Instalar en formato App:** Al abrir `demo/index.html` en Chrome, Edge o Safari móvil, pulsa **«Instalar aplicación»** (o *Agregar a pantalla de inicio*) para ejecutar BÚHO en ventana independiente como aplicación nativa.
