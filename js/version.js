// Versión del juego e historial de cambios (la entrada más nueva va al principio).
export const VERSION = '0.8.0';
export const GAME_NAME = 'Escondecosas';

export const CHANGELOG = [
  {
    version: '0.8.0',
    date: '2026-12-16',
    title: 'Nuevo mapa: Granja',
    items: [
      'Granja casi toda al aire libre, con los cazadores empezando en el camino de la entrada.',
      'Casa de campo encalada de dos plantas (cocina, salón, dormitorio y cuarto de costura) con escalera hasta la azotea.',
      'Granero rojo con tejado a dos aguas: cuadras con vacas, tractor, sacos y un pajar en altillo lleno de balas de paja.',
      'Gallinero con corral, pocilga, corral de ovejas, huerto con espantapájaros y girasoles, maizal en el que uno se puede meter, estanque con juncos, silo, pozo y molino.',
      '19 objetos nuevos (gallina, vaca, cerdo, oveja, perro, bala y rollo de paja, saco, lechera, cesta de huevos, espantapájaros, abrevadero, farol, rueda de carro, tocón, leña, girasol, horca y caja de zanahorias) y canción propia con aire campestre.',
    ],
  },
  {
    version: '0.7.1',
    date: '2026-12-16',
    title: 'Echar y vetar jugadores en la sala',
    items: [
      'En la sala de espera, el anfitrión tiene dos botones junto a cada jugador: «Echar» (sale de la sala pero puede volver a entrar con el mismo código) y «Vetar» (se pulsa dos veces para confirmar; ya no puede volver a entrar en esa sala, ni desde otra pestaña).',
      'Al echado o vetado le sale un aviso explicando lo que ha pasado. El anfitrión puede pulsar «Quitar los vetos» para dejarles volver.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-12-16',
    title: 'Nuevo mapa: Barco de crucero',
    items: [
      'Barco de crucero amarrado en el muelle, con mar e islas alrededor. Los cazadores empiezan en el muelle (terminal de pasajeros, contenedores, grúa, coches y norays).',
      'Cubierta de abajo: sala de máquinas, vestíbulo, doce camarotes con ojos de buey, lavandería y bodega de carga con pasarela al muelle.',
      'Cubierta del medio: paseo exterior con botes salvavidas colgados, tienda de recuerdos, vestíbulo con piano, comedor con mesas redondas y bufé, teatro con escenario y telón, popa y proa con anclas y cuerdas.',
      'Cubierta de sol: piscina en la que uno se puede meter, tumbonas, sombrillas, bar con taburetes, chimenea y puente de mando con timón y radar.',
      'Cuatro escaleras y dos pasarelas para moverse entre cubiertas; las bordas tienen paredes invisibles para que nadie caiga al agua.',
      '22 objetos nuevos (salvavidas, tumbona, sombrilla, flotador, cóctel, taburete, timón, noray, ancla, maleta de ruedas, carro de equipaje, barril…) y canción propia con aire caribeño.',
    ],
  },
  {
    version: '0.6.1',
    date: '2026-12-08',
    title: 'Radar con zonas más amplias',
    items: [
      'Las zonas rojas del radar del último minuto son mucho más grandes (unos 7 m de radio en vez de 1,6 m) y el objeto puede estar en cualquier punto de la zona, no casi siempre en el centro. Ya no señalan directamente dónde está.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-06',
    title: 'Al acabar la ronda: ver dónde estaba cada uno',
    items: [
      'Cuando se acaba el tiempo o ya no quedan cazadores, todos pueden moverse por el mapa (los eliminados vuelven a aparecer).',
      'En el sitio donde estaba cada objeto sale una marca con su nombre que se ve a través de las paredes: amarilla si aguantó hasta el final y roja donde lo encontraron. Los que aguantaron también se ven resaltados aunque haya paredes en medio.',
      'En la tabla de puntos hay un botón «Ver dónde estaban» (o haz clic en el juego) para cerrarla y andar por el mapa. Esc vuelve a abrir la tabla.',
    ],
  },
  {
    version: '0.5.2',
    date: '2026-12-05',
    title: 'El marcador se actualiza cada 5 segundos',
    items: [
      'Los objetos siguen sumando puntos al momento con un cazador cerca, pero el marcador de la derecha (y la tabla del Tab durante la ronda) solo se actualiza cada 5 s. Sigue siendo una pista, pero ya no chiva paso a paso si te estás acercando.',
    ],
  },
  {
    version: '0.5.1',
    date: '2026-12-05',
    title: 'Marcador a la derecha y pistas para los cazadores',
    items: [
      'Durante la ronda se ven a la derecha los puntos de todos los jugadores.',
      'Los objetos suman puntos cuando tienen un cazador a menos de 8 m (más cuanto más cerca), pero solo si están en la misma planta y sin paredes de por medio. Al subir los puntos de alguien sale un ▲ verde, así el cazador sabe que hay alguien cerca.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-05',
    title: 'Nuevo mapa: Oficina',
    items: [
      'Nuevo mapa «Oficina»: una gran sala diáfana en forma de L con 16 islas de puestos (ordenadores, teclados, teléfonos, mamparas y espumillón de Navidad). Debajo de las mesas caben los objetos pequeños.',
      'Tiene recepción, archivo, rincón de fotocopiadoras, aseos, sala de reuniones, office con cocina y zona de descanso, una escalera a la azotea y otra de incendios por fuera, la calle delante y un aparcamiento en el hueco de la L.',
      '18 objetos nuevos para esconderse: teclado, teléfono, auriculares, termo, bolsa de comida, impresora, fotocopiadora, destructora, armario metálico, caja de archivo, archivador de anillas, arbolito de Navidad, microondas, ventilador, grapadora, pizarra blanca, portátil y bolsa nevera. Con su propia música.',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-12-05',
    title: 'Botón para volver a la sala',
    items: [
      'En la tabla de puntos del final de ronda hay un botón «Ir a la sala» para no tener que esperar la cuenta atrás.',
      'Si lo pulsa el anfitrión, todos vuelven a la sala al momento. Si lo pulsa un invitado, se vuelve en cuanto lo han pulsado todos (el botón dice cuántos están listos).',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-05',
    title: 'Nuevo mapa: Colegio',
    items: [
      'Nuevo mapa «Colegio»: dos plantas con aulas, comedor, biblioteca, laboratorio y sala de profesores, un gimnasio de doble altura que se ve desde la balconada de arriba, escalera en el vestíbulo, escalera de incendios por fuera, aparcamiento y patio con pista, arenero y columpios.',
      '24 objetos nuevos para esconderse: pupitres, taquillas, balones, colchonetas, plinto, microscopio, matraz, trofeo, esqueleto, carrito de libros y más. El colegio tiene su propia música.',
      'Silbar a mano (Q) ya no tiene espera: se puede repetir todo lo que quieras. Los puntos por silbar se siguen dando como mucho una vez cada 5 s.',
    ],
  },
  {
    version: '0.3.3',
    date: '2026-12-05',
    title: 'La partida no se para si el anfitrión cambia de pestaña',
    items: [
      'Arreglado: si el anfitrión cambiaba de pestaña o minimizaba el navegador, la partida se paraba para todos y los invitados acababan desconectados. Ahora sigue en segundo plano.',
      'Al silbar ya no salen notas musicales flotando: delataban demasiado dónde estaba el objeto. El silbido se sigue oyendo igual.',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-12-05',
    title: 'Pistola más fuerte y silbidos que atraviesan paredes',
    items: [
      'La pistola de agua quita más vida: 10 por chorro en vez de 6.',
      'Los silbidos se oyen más bajos y apagados si hay paredes o suelos de por medio: un objeto que silba en el piso de arriba ya no parece que esté delante, y en otra sala suena amortiguado. Así se nota mejor dónde está.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-12-05',
    title: 'Conexión entre ordenadores con repetidor TURN',
    items: [
      'Arreglado: desde otro ordenador a veces no se podía entrar en la sala («could not connect to peer after exchanging SDP»). Ahora, si la conexión directa falla, se usa un servidor TURN que hace de repetidor (uno público gratuito por defecto).',
      'Nuevo en Ajustes: «Conexión multijugador» para poner tu propio servidor TURN (direcciones, usuario y contraseña), por si el público está lleno o caído.',
      'Si la sala existe pero no se puede conectar, el aviso lo explica y dice qué hacer; el anfitrión también ve un aviso cuando alguien lo intenta sin éxito.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-05',
    title: 'Supermercado y Juguetería de noche',
    items: [
      'Nuevo mapa Supermercado: aparcamiento con coches, cajas registradoras, cinco pasillos de estanterías llenas de productos, frigoríficos, frutería, panadería, almacén con estanterías de palés de dos alturas, oficina en un altillo, muelle de carga y callejones para dar la vuelta.',
      'Nuevo mapa Juguetería de noche: está oscuro y se juega con linterna. Calle con farolas y letrero de neón, escaparates por los que se puede saltar, castillo de juegos, piscina de bolas, altillo alrededor de un hueco central con dos escaleras y trastienda con salida al callejón.',
      '84 objetos nuevos en los que transformarse: latas, cereales, garrafas, sandías, carritos, palés, máquina de bebidas… y ositos, robots, cohetes, dinosaurios, triciclos, tambores, peonzas y muchos más. Algunos juguetes brillan en la oscuridad.',
      'Música propia para cada mapa, generada con Web Audio: tranquila en la casa, de hilo musical en el súper y de caja de música en la juguetería.',
      'Texturas nuevas dibujadas por código: terrazo, chapa, hormigón, asfalto, acera, suelo de damero pastel y paredes con estrellitas.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-04',
    title: 'Multijugador con código de sala',
    items: [
      'Crear sala: te da un código de 5 letras (y un enlace para copiar). Tus amigos entran con «Unirse con código». De 2 a 12 jugadores, sin servidor propio: los navegadores se conectan entre sí.',
      'Sala de espera con la lista de jugadores y sus puntos, chat, y el anfitrión elige mapa y duración de la caza (3, 3:30 o 4 minutos).',
      'Rondas completas: escondite de 30 s con los cazadores a ciegas, caza, radar en el último minuto y tabla de la ronda al acabar. Luego se vuelve a la sala con los puntos acumulados.',
      'El anfitrión manda: decide impactos, puntos y fin de ronda. Los demás ven a los otros jugadores suavizados y su propio movimiento responde al instante (predicción con corrección).',
      'Si te eliminan o entras con la ronda empezada, miras la partida desde la cámara de otro jugador (clic para cambiar).',
      'Chat con T, frases rápidas con las teclas 1 a 9 y tabla de puntos con Tab.',
      'Si se va un invitado la partida sigue; puede volver a entrar con el mismo código y conserva sus puntos. Si se va el anfitrión, la sala se cierra con un aviso.',
    ],
  },
  {
    version: '0.1.2',
    date: '2026-12-04',
    title: 'Doble salto para los objetos',
    items: [
      'Los objetos pueden dar un segundo salto en el aire: suelta y vuelve a pulsar Espacio (o A en el mando). Se recarga al tocar el suelo.',
      'El doble salto suelta una nubecilla y un «fiu» que también oyen los cazadores cercanos.',
      'Las pulsaciones muy cortas de salto ya no se pierden aunque el juego vaya a pocos fotogramas.',
    ],
  },
  {
    version: '0.1.1',
    date: '2026-12-04',
    title: 'Mejora gráfica',
    items: [
      'Luz nueva: materiales con brillo suave (las baldosas y la madera reflejan), luz ambiente que viene del cielo y del suelo, y sombras algo inclinadas que se ven mejor.',
      'Rincones, juntas y bases de muebles más oscuros (oclusión ambiental calculada al cargar el mapa, sin coste al jugar).',
      'Contorno de dibujo animado, brillo suave en lámparas y cielo, más color y viñeta. Se puede quitar en Ajustes.',
      'Casa con más detalle: rodapiés, molduras, marcos de puertas y ventanas, contraventanas, jardineras con flores, fachada de dos colores, tejado más inclinado con chimenea, porche, parterres y setos.',
      'Jardín vivo: cielo con sol, nubes que se mueven, matas de césped y florecillas que se mecen con el viento, y prado con árboles y colinas más allá de la valla.',
      'Objetos con más detalle: bordes biselados, más segmentos en calidad alta, cojines, botones, paneles, mandos y bombillas que brillan.',
      'Cazadores que parpadean y se inclinan al correr; sombras de contacto bajo jugadores y objetos pequeños.',
      'Calidad alta con texturas a 512 px. Menos llamadas de dibujo: todo lo fijo da sombra desde una sola geometría.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-04',
    title: 'Fase 1: esqueleto jugable',
    items: [
      'Menú con nombre, color y sombrero guardados en el navegador.',
      'Mapa «Casa de la abuela»: salón, cocina, recibidor, lavadero, baño, dormitorio, cuarto de costura, desván, balcón y jardín, con 66 tipos de objetos.',
      'Modo práctica de un jugador: como objeto (transformarse con E, girar, bloquear la rotación con R, anclarse con F, silbar con Q) o como cazador (pistola de agua, lanzabolas de pintura y granada de pintura).',
      'Disparar a un objeto que no es un jugador quita vida al cazador.',
      'Física y reglas a 60 Hz con paso fijo en módulos puros, con tests para Node.',
      'Sonidos generados con Web Audio, sombras suaves y ajustes de calidad.',
    ],
  },
];
