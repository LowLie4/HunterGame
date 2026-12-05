# Normas del proyecto «Escondecosas» (escondite de objetos 3D en el navegador)

Estas normas las ha fijado el dueño del proyecto y se respetan siempre.

## Idioma
- Hablar con el usuario **siempre en español**.
- Textos del juego, comentarios del código, mensajes de commit, README y CHANGELOG: **en español**.

## Tecnología (obligatorio)
- **Three.js 0.160** en `vendor/three.module.js`, cargado con *import map* (`"three"` → `./vendor/three.module.js`).
  Complementos en `vendor/` (`BufferGeometryUtils.js`, `RoundedBoxGeometry.js`).
- JavaScript con **módulos ES**, **sin paso de compilación**: nada de npm build, Vite, TypeScript ni bundlers
  en el proyecto. Se sirve con cualquier servidor estático y debe poder publicarse tal cual en GitHub Pages
  (rutas siempre relativas).
- **Todo el arte 3D se genera por código** (geometrías de Three.js y texturas dibujadas en `<canvas>`).
  Nada de modelos, imágenes ni audios descargados.
- Física y lógica a **60 Hz con paso fijo**, separadas del dibujo.
- La lógica (reglas, rondas, colisiones, impactos, mapas como datos) va en **módulos puros sin Three.js
  ni DOM**: `game.js`, `physics.js`, `sim.js`, `maps.js`, `props.js` (las piezas de los objetos son datos),
  `rng.js`, `protocol.js`… Deben poder importarse desde Node.
- **Tests**: `node --test tests/*.test.mjs`, sin librerías externas. Cada cambio de lógica añade o
  actualiza tests. Los tests deben pasar antes de cada commit.
- **Multijugador P2P con Trystero** (`vendor/trystero.mjs`, estrategia Nostr). **Sin servidor propio.**
  - El **anfitrión manda**: simula la partida y decide impactos, puntos y fin de ronda. Los invitados solo
    envían controles y dibujan lo que reciben (con interpolación y predicción del propio jugador).
  - Salas con **código de 5 letras** sin I, O, 0 ni 1.
  - Instantáneas compactas a ~20 Hz.
  - Las listas que viajan por la red (tipos de objeto, eventos, campos de la instantánea, mapas…) **solo
    crecen por el final**: nunca reordenar ni borrar entradas; para retirar algo se marca como obsoleto.
  - Si se desconecta un invitado la partida sigue; si se va el anfitrión, la sala se cierra con aviso.
    Se puede volver a entrar con el mismo código.
- **Sin inicio de sesión** (nombre, color y sombrero en `localStorage`). **Sin jugadores controlados por IA.**

## Estilo
- Cartoon low-poly, colores vivos, luz suave de día, sombras suaves, bordes redondeados, aspecto de juguete.
- Interfaz grande y redondeada, iconos SVG propios, sonidos y música generados con **Web Audio**.
- **Nada de propiedad intelectual de terceros** (nombres, personajes, logotipos de juegos o marcas).

## Rendimiento
- Objetos estáticos repetidos en **InstancedMesh**; geometría estática del mapa **fusionada por material**.
- Objetivo: **< 150 llamadas de dibujo**, pocos materiales compartidos, pocas transparencias,
  **una sola luz con sombra**.
- Selector de calidad (sombras, resolución, densidad de decoración).

## Forma de trabajar
- Después de cada cambio: pasar los tests, añadir entrada al **CHANGELOG** (`js/version.js`, la nueva
  al principio, y subir `VERSION`), actualizar el **README** si cambian controles, modos, mapas o
  estructura, y hacer **commit en español**.
- No afirmar que algo funciona en el navegador sin haberlo comprobado; decir qué debe probar el usuario.
- Comprobación automática en navegador: `node tools/check-browser.mjs` (Chromium sin cabeza con Playwright,
  solo como herramienta de desarrollo; no forma parte del juego). Capturas para comparar gráficos:
  `node tools/vistas.mjs [baja|media|alta]`.

## Estructura
```
index.html        menú, sala, HUD y ajustes
css/style.css     estilos de la interfaz
js/main.js        estados de pantalla, bucle, unión de todo
js/input.js       teclado, ratón (bloqueo de puntero) y mando
js/ui.js          pantallas, HUD e iconos SVG
js/game.js        reglas puras: rondas, equipos, vida, impactos, puntos
js/physics.js     movimiento, colisiones y rayos (puro)
js/sim.js         simulación pura: aplica controles, mueve cuerpos, resuelve disparos
js/maps.js        mapas (datos) y sus constructores
js/props.js       catálogo de objetos: piezas, vida, tamaño y sonido (datos)
js/decor.js       decoración no disfrazable (datos)
js/rng.js         números aleatorios con semilla
js/ao.js          oclusión ambiental a partir de cajas (puro)
js/render.js      escena Three.js, cámaras y efectos
js/post.js        postprocesado propio (contorno, brillo, color)
js/models.js      convierte piezas de datos en geometría Three.js
js/textures.js    texturas dibujadas en canvas
js/audio.js       efectos y música con Web Audio
js/music.js       música de cada mapa (datos y secuenciador puro)
js/acoustics.js   paredes y suelos apagan los sonidos (puro)
js/net.js         transporte Trystero (y local para pruebas)
js/online.js      sala: anfitrión e invitado (puro, sin DOM)
js/protocol.js    protocolo puro: códigos, instantáneas, controles, chat
js/version.js     versión e historial
tests/            pruebas de la lógica (node --test)
tools/            utilidades de desarrollo (no se cargan en el juego)
vendor/           librerías copiadas
```
