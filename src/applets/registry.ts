import { FunctionCalcApplet } from './FunctionCalcApplet';
import { Geometry3DApplet } from './Geometry3DApplet';
import { AppletDefinition } from './types';

/**
 * Central Applet Registry.
 * Add new applets here without modifying core whiteboard code.
 */
export const APPLET_REGISTRY: AppletDefinition[] = [
  {
    id: 'geometry-3d',
    title: {
      cyrl: '3D Геометрија (Three.js)',
      latn: '3D Geometrija (Three.js)',
    },
    description: {
      cyrl: 'Интерактивни приказ просторних тела, мрежа и пресека у 3D простору.',
      latn: 'Interaktivni prikaz prostornih tela, mreža i preseka u 3D prostoru.',
    },
    category: 'geometry',
    badge: '3D',
    supportedModes: ['floating', 'split', 'embed'],
    component: Geometry3DApplet,
  },
  {
    id: 'functions-calc',
    title: {
      cyrl: 'Функције и калкулатор',
      latn: 'Funkcije i kalkulator',
    },
    description: {
      cyrl: 'Цртање графика функција, табеле вредности и школски калкулатор.',
      latn: 'Crtanje grafika funkcija, tabele vrednosti i školski kalkulator.',
    },
    category: 'math',
    badge: 'f(x)',
    supportedModes: ['floating', 'split', 'embed'],
    component: FunctionCalcApplet,
  },
];
