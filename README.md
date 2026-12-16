# Escondecosas

Juego de escondite en 3D para el navegador: un equipo se disfraza de objetos del escenario y el otro
tiene que encontrarlos. Estilo de juguete *low-poly*, todo el arte y el sonido se generan por código.

> Estado: **fase 7 (siete mapas)**. Modo de práctica y salas multijugador con código en la Casa de la abuela,
> el Supermercado, la Juguetería de noche, el Colegio, la Oficina, el Barco de crucero y la Granja.

## Cómo jugar

Sirve la carpeta con cualquier servidor estático y abre `index.html`. Por ejemplo:

```bash
python3 -m http.server 8000
```

Y entra en <http://localhost:8000>. No hace falta instalar nada ni compilar. También funciona publicado
tal cual en GitHub Pages.

Necesita un navegador con WebGL 2 (Chrome, Edge, Firefox o Safari recientes).

## Modos

- **Práctica** (un jugador): elige mapa y si quieres ser objeto o cazador. Sirve para conocer el mapa
  y los controles. No hay rivales ni bots. Desde la pausa puedes cambiar de equipo.
- **Multijugador** (2 a 12 jugadores, sin servidor propio):
  - **Crear sala** da un código de 5 letras (sin I, O, 0 ni 1) y un botón para copiar un enlace directo
    (`…#sala=CÓDIGO`). Los demás pulsan **Unirse con código** y lo escriben.
  - En la sala de espera se ve quién está, se puede chatear, y el anfitrión elige el mapa y la duración
    de la caza (3, 3:30 o 4 min) y pulsa **Empezar ronda** (hacen falta al menos 2 jugadores).
  - Junto a cada jugador, el anfitrión tiene **Echar** (se va de la sala pero puede volver a entrar con el
    código) y **Vetar** (hay que pulsarlo dos veces; ya no puede volver a entrar en esa sala). Con
    **Quitar los vetos** se les deja volver.
  - Cada ronda: 30 s de escondite (los cazadores no ven nada), la caza, radar en el último minuto (cada 20 s
    marca en rojo una zona de unos 7 m de radio donde está cada objeto, sin decir en qué punto) y la
    tabla de la ronda. Después se vuelve a la sala con los puntos acumulados. Aproximadamente 1 cazador
    por cada 2-3 objetos, rotando para que todos lo sean.
  - Si te eliminan, o entras con la ronda empezada, miras la partida desde otro jugador (clic para cambiar).
  - Si el anfitrión cambia de pestaña o minimiza el navegador, la partida sigue para todos.
  - Si se va un invitado la partida sigue y puede volver con el mismo código (conserva sus puntos).
    Si se va el anfitrión, la sala se cierra para todos con un aviso.
  - **Si al unirte sale que no se puede conectar** (la sala existe pero los ordenadores no se hablan, típico
    con algunos routers, redes de empresa o datos móviles), hace falta un repetidor **TURN**. El juego prueba
    uno público gratuito, pero puede estar lleno o caído. Para ir sobre seguro, crea una cuenta gratuita en un
    servicio de TURN y pon sus datos (direcciones `turn:`/`turns:`, usuario y contraseña) en
    **Ajustes → Conexión multijugador**, mejor en los dos ordenadores.

## Reglas (resumen)

- **Objetos**: apuntan a un objeto del mapa y pulsan **E** para transformarse en él; su vida y su tamaño
  pasan a ser los de ese objeto (los grandes aguantan más, pero se ven más). Pueden bloquear el giro (**R**)
  para quedarse mirando a la pared y pegarse al suelo (**F**). Tienen **doble salto** (pulsar otra vez en el aire)
  para llegar a escondites altos, pero hace ruido. Cada 30 s sueltan un silbido obligatorio;
  silbar a mano (**Q**) se puede repetir sin esperar, pero solo da puntos una vez cada 5 s. Los silbidos suenan más bajos y apagados a través de paredes y suelos,
  así se distingue si vienen de otra sala o de otro piso.
- **Cazadores**: pistola de agua o lanzabolas de pintura (con dispersión leve) y una granada de pintura
  por ronda. **Disparar a un objeto que no es un jugador les quita vida.**
- **Marcador**: durante la ronda se ven a la derecha los puntos de todos. Un objeto con un cazador a menos de
  8 m suma puntos (más cuanto más cerca), pero solo si están en la misma planta y sin paredes de por medio
  (los muebles no cuentan). El marcador visible solo se actualiza cada 5 s: cuando a alguien le han subido
  los puntos sale un ▲ verde, así el cazador sabe que hay alguien cerca, pero no paso a paso si se acerca.
- **Fin de ronda**: todos pueden moverse otra vez (los eliminados reaparecen). En el sitio donde estaba cada
  objeto sale una marca con su nombre que se ve a través de las paredes (amarilla si aguantó, roja si lo
  encontraron) y los que aguantaron se ven resaltados aunque haya paredes. Con **Ver dónde estaban** (o un clic
  en el juego) se cierra la tabla para andar por el mapa; **Esc** la vuelve a abrir.
  En la tabla de puntos está el botón **Ir a la sala**. Si lo pulsa el anfitrión, todos
  vuelven a la sala al momento; si lo pulsa un invitado, se vuelve en cuanto lo han pulsado todos. Si nadie
  lo pulsa, se vuelve solo al acabar la cuenta atrás.

## Controles

| Teclado y ratón | Acción |
| --- | --- |
| `W` `A` `S` `D` | Moverse |
| Ratón | Mirar (clic en el juego para capturar el ratón) |
| `Espacio` | Saltar (los objetos, pulsando otra vez en el aire, dan un doble salto) |
| Clic | Cazador: disparar · Objeto: transformarse |
| `E` | Transformarse en el objeto apuntado |
| `R` | Bloquear / desbloquear la rotación |
| `F` | Pegarse al suelo |
| `Q` | Silbar |
| Clic derecho / `G` | Granada de pintura |
| Rueda / `X` | Cambiar de arma |
| `L` | Linterna |
| `Tab` | Tabla de puntos (mantener) |
| `T` | Chat (multijugador) |
| `1`…`9` | Frases rápidas (multijugador) |
| `Esc` | Pausa |

| Mando | Acción |
| --- | --- |
| Stick izquierdo / derecho | Moverse / mirar |
| `A` | Saltar / doble salto (objetos) |
| `RT` | Disparar / transformarse |
| `X` | Transformarse |
| `LB` | Bloquear la rotación |
| `B` | Pegarse al suelo |
| `Y` | Silbar |
| `LT` | Granada |
| `RB` | Cambiar de arma |
| `Start` | Pausa |

## Mapas

1. **Casa de la abuela** *(disponible)*: salón con chimenea, cocina, recibidor, lavadero, baño, dormitorio,
   cuarto de costura, desván con altillo, balcón con escalera exterior y jardín. 66 tipos de objetos.
2. **Supermercado**: aparcamiento, cajas, cinco pasillos de estanterías, frigoríficos, frutería, panadería,
   almacén con estanterías de palés (se puede subir), oficina en un altillo, muelle de carga y callejones.
   Varias puertas para dar la vuelta (entrada, laterales, emergencia y muelle).
3. **Juguetería de noche**: mapa **oscuro** que se juega con linterna (`L`). Calle con farolas, escaparates por los
   que se puede saltar, castillo de juegos, piscina de bolas, altillo alrededor de un hueco central con dos
   escaleras y trastienda con salida al callejón. Algunos juguetes brillan.
4. **Colegio**: dos plantas con aulas, comedor, biblioteca, laboratorio y sala de profesores; gimnasio de doble
   altura con balconada en el piso de arriba; escalera en el vestíbulo y escalera de incendios por fuera;
   aparcamiento delante y patio con pista, areneros y columpios detrás.
5. **Oficina**: una gran sala diáfana en forma de L llena de islas de puestos con ordenador, mamparas y
   espumillón (debajo de las mesas caben los objetos pequeños). Recepción, archivo, reprografía, aseos, sala de
   reuniones, office con cocina y zona de descanso. Escalera interior a la azotea y escalera de incendios por
   fuera; calle delante y aparcamiento en el hueco de la L.
6. **Barco de crucero**: amarrado en un muelle con terminal, contenedores y grúa. Tres cubiertas: abajo la
   sala de máquinas, doce camarotes, lavandería y bodega de carga; en medio el paseo exterior con botes
   salvavidas colgados (se puede subir a ellos), tienda de recuerdos, vestíbulo con piano, comedor con bufé y
   teatro con escenario; arriba la cubierta de sol con piscina (el agua no frena, se puede uno meter dentro),
   tumbonas, bar, chimenea y puente de mando con timón. Se sube por la escalera principal, la de servicio, la de
   popa y la pasarela de embarque; también se entra por la pasarela de carga. Las bordas no dejan caer al mar.
7. **Granja**: casi todo al aire libre. Casa de campo encalada de dos plantas con cocina, salón, dormitorio,
   cuarto de costura y azotea con tendedero; granero rojo de doble altura con cuadras, tractor y un pajar en
   altillo lleno de balas de paja; gallinero con su corral, pocilga, corral de ovejas, huerto con espantapájaros,
   girasoles y un maizal (se puede uno meter entre el maíz), estanque, silo, pozo y molino.

Cada mapa tiene su propia música (generada con Web Audio) y más de 40 tipos de objetos en los que transformarse.

## Ajustes

Calidad gráfica, sensibilidad del ratón, campo de visión, invertir el eje vertical, contorno de dibujo
animado y brillo (activado por defecto), volúmenes y contador de FPS. Se guardan en el navegador junto con
el nombre, el color y el sombrero.

| Calidad | Qué incluye |
| --- | --- |
| Baja | Sin sombras ni efectos, objetos más sencillos, menos resolución y menos decoración. Para ordenadores modestos. |
| Media | Sombras, contorno de dibujo animado, brillo suave, bordes biselados y césped en el jardín. |
| Alta | Sombras más nítidas, texturas a 512 px, objetos con más segmentos, más césped y resolución completa. |

## Tecnología

- [Three.js](https://threejs.org/) 0.160 copiado en `vendor/` y cargado con *import map*. Módulos ES,
  sin paso de compilación.
- Física y reglas a 60 Hz con paso fijo en módulos puros (sin Three.js ni DOM), probados con Node.
- Toda la estructura de un mapa se dibuja en **una sola llamada** gracias a una textura por capas
  (el canal alfa guarda la rugosidad de cada material); los objetos repetidos van en `InstancedMesh`.
- Una única luz con sombra, algo inclinada. Lo que está por encima del techo del piso en el que estás
  no proyecta sombra, y todo lo fijo da sombra desde una sola geometría fusionada.
- La oclusión ambiental (rincones más oscuros) se calcula al cargar el mapa con cajas (`js/ao.js`, puro)
  y se guarda en el color de cada vértice. La luz ambiente sale de un entorno generado por código.
- Postprocesado propio y ligero (`js/post.js`): contorno a partir de la profundidad, brillo suave,
  saturación, viñeta y curva de tono. Son 4 pasadas de pantalla completa.
- Multijugador P2P con [Trystero](https://github.com/dmotz/trystero) (`vendor/trystero.mjs`): los relés
  públicos de Nostr solo sirven para que los navegadores se encuentren; después hablan directamente por
  WebRTC. No hay servidor propio.
  - El **anfitrión manda**: simula la partida a 60 Hz con los controles de todos y envía instantáneas
    compactas a 20 Hz (posiciones en centímetros, ángulos en milésimas) con los eventos ocurridos.
  - Los **invitados** envían sus controles a 30 Hz, predicen su propio movimiento con la misma física y lo
    corrigen al llegar la instantánea; a los demás los dibujan unos 115 ms en el pasado, interpolando.
  - Las listas que viajan por la red (mensajes, campos de la instantánea, eventos, acciones, objetos)
    solo crecen por el final, para no romper la compatibilidad.

## Estructura

```
index.html          menú, ajustes, controles y HUD
css/style.css       estilos de la interfaz
js/main.js          estados de pantalla, bucle, entrada y unión de todo
js/input.js         teclado, ratón y mando
js/ui.js            pantallas, HUD, perfil y ajustes guardados
js/game.js          reglas puras: rondas, equipos, vida, impactos, silbidos, radar y puntos
js/physics.js       movimiento, colisiones y rayos (puro)
js/sim.js           simulación pura: controles, cuerpos, disparos, granadas y disfraces
js/maps.js          mapas como datos y sus constructores
js/props.js         catálogo de objetos disfrazables (piezas, vida, tamaño y sonido)
js/decor.js         decoración no disfrazable (árboles, cuadros, alfombras…)
js/rng.js           números aleatorios con semilla
js/ao.js            oclusión ambiental a partir de cajas (puro)
js/render.js        escena Three.js: luces, cielo, césped, sombras, cámaras y efectos
js/post.js          postprocesado: contorno, brillo, color y viñeta
js/models.js        convierte las piezas en geometría (objetos, cazadores, armas, estructura)
js/textures.js      texturas dibujadas en canvas
js/audio.js         efectos, silbidos y música con Web Audio
js/music.js         música de cada mapa como datos y secuenciador (puro)
js/acoustics.js     cuánto apagan paredes y suelos un sonido (puro)
js/protocol.js      protocolo de red puro: códigos de sala, instantáneas, controles, chat
js/online.js        sala multijugador: anfitrión e invitado (sin DOM, se prueba con Node)
js/net.js           transporte: Trystero (Nostr) o local entre pestañas para pruebas
js/version.js       versión e historial de cambios
tests/*.test.mjs    pruebas de la lógica
tools/              utilidades de desarrollo (no se cargan en el juego)
vendor/             three.module.js, BufferGeometryUtils.js, RoundedBoxGeometry.js, trystero.mjs
```

## Pruebas

```bash
node --test tests/*.test.mjs
```

Comprobación en un navegador sin cabeza (opcional, necesita Playwright con Chromium instalado):

```bash
node tools/check-browser.mjs
```

Comprobación del multijugador con dos pestañas que se hablan sin internet (transporte local,
`?red=local`; el segundo argumento es el retraso simulado en ms):

```bash
node tools/check-online.mjs tools/capturas 60
```

Comprobación de que la partida sigue con la pestaña del anfitrión oculta (el argumento son los segundos):

```bash
node tools/check-fondo.mjs 15
```

Comprobación del marcador de la derecha y del botón «Ir a la sala» de la tabla de fin de ronda (dos pestañas en la misma sala):

```bash
node tools/check-fin.mjs
```

Comprobación de «Echar» y «Vetar» en la sala (dos pestañas):

```bash
node tools/check-expulsar.mjs
```

Para probarlo a mano en un mismo ordenador sin internet, abre dos pestañas con `?red=local` en la
dirección (por ejemplo <http://localhost:8000/?red=local>), crea la sala en una y únete en la otra.

Capturas de un mapa desde cámaras fijas para comparar la calidad gráfica (`baja`, `media` o `alta`;
el tercer argumento es el mapa: `casa`, `super`, `jugueteria`, `colegio`, `oficina`, `barco` o `granja`):

```bash
node tools/vistas.mjs alta tools/capturas/vistas super
```

## Licencias

El código del juego es original. Three.js y Trystero se distribuyen con licencia MIT (ver la cabecera de
cada archivo en `vendor/`).
