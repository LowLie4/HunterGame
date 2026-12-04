// Versión del juego e historial de cambios (la entrada más nueva va al principio).
export const VERSION = '0.1.0';
export const GAME_NAME = 'Escondecosas';

export const CHANGELOG = [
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
