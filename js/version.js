// Versión del juego e historial de cambios (la entrada más nueva va al principio).
export const VERSION = '0.1.2';
export const GAME_NAME = 'Escondecosas';

export const CHANGELOG = [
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
