/**
 * Datos de la plaza central, separados del motor de render (sección 4:
 * "mantén datos de mapas y contenido separados del motor").
 * Unidades en metros; y hacia arriba; el jugador aparece al sur (z positivo)
 * y camina hacia el gran árbol, al norte.
 */

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface RectObstacle {
  x: number;
  z: number;
  hx: number;
  hz: number;
}

export interface WalkArea {
  kind: "circle" | "rect";
  /** circle: centro y radio. rect: centro, medio ancho (hx) y medio largo (hz). */
  x: number;
  z: number;
  r?: number;
  hx?: number;
  hz?: number;
  /** Altura del suelo (o función de arco para puentes). */
  height: number;
  /** Altura extra en el centro para puentes arqueados. */
  arch?: number;
}

export const WATER_LEVEL = -1.4;

export const ISLANDS = {
  central: { x: 0, z: 0, r: 27 },
  spawn: { x: 0, z: 47, r: 8 },
};

export const BRIDGE = { x: 0, z: 35.5, hx: 2.4, hz: 9.5, height: 0, arch: 1.1 };

export const PLAZA = { x: 0, z: -2, r: 10.5 };
/** Gran Árbol (Arbol.glb, 13 u de alto). Mira hacia +Z, hacia el puente. */
export const TREE = { x: 0, z: -17.5, trunkR: 3.2, height: 13 };

/**
 * Biblioteca del Conocimiento (Biblioteca.glb, 9 u de alto, 9,9 × 9,2 de base).
 * Junto al sendero que va del puente a la plaza; mira hacia +Z.
 */
// Escala 1,3: la puerta queda más alta que los personajes (modelo original de 9 m → 11,7 m, bajo el Árbol de 13 m).
export const LIBRARY = { x: -11.5, z: 14.5, scale: 1.3, hx: 6.4, hz: 5.6, height: 11.7 };

/** Disparador delante de la escalera de la biblioteca. */
export const LIBRARY_TRIGGER = { x: LIBRARY.x, z: LIBRARY.z + LIBRARY.hz + 1.6, r: 2.2 };

/** Punto del sendero al que vuelve el jugador al salir (fuera del disparador). */
export const LIBRARY_EXIT = { x: -3.2, z: LIBRARY_TRIGGER.z + 1.5, facing: Math.PI / 2 };

/** Sendero empedrado del camino principal a la escalera. */
export const LIBRARY_PATH = { x: (LIBRARY.x + 2.3) / 2, z: LIBRARY_TRIGGER.z, hx: Math.abs(LIBRARY.x - 2.3) / 2, hz: 1.3 };

export const WALK_AREAS: WalkArea[] = [
  { kind: "circle", x: ISLANDS.central.x, z: ISLANDS.central.z, r: ISLANDS.central.r - 1.2, height: 0 },
  { kind: "circle", x: ISLANDS.spawn.x, z: ISLANDS.spawn.z, r: ISLANDS.spawn.r - 1.0, height: 0 },
  { kind: "rect", x: BRIDGE.x, z: BRIDGE.z, hx: BRIDGE.hx - 0.5, hz: BRIDGE.hz + 0.6, height: BRIDGE.height, arch: BRIDGE.arch },
];

/** Mesetas rocosas con casas; de sus bordes caen las cascadas. */
export const PLATEAUS = [
  { x: -18, z: -6, r: 7, h: 4.5 },
  { x: 18, z: -8, r: 6.5, h: 5 },
  { x: -11, z: -22, r: 5, h: 3.2 },
  { x: 12, z: -21, r: 5, h: 3.6 },
];

export const HOUSES = [
  { x: -18.5, z: -6.5, rot: 0.6, scale: 1.25, roof: "#e07a5f", wall: "#f3e3c3" },
  { x: -15.5, z: -3, rot: 0.9, scale: 0.85, roof: "#2a9d8f", wall: "#f6ead2" },
  { x: 18.2, z: -8.5, rot: -0.6, scale: 1.1, roof: "#2a9d8f", wall: "#f3e3c3" },
  { x: 12.2, z: -21.5, rot: -0.3, scale: 0.8, roof: "#e07a5f", wall: "#f6ead2" },
  { x: -11, z: -22.4, rot: 0.2, scale: 0.75, roof: "#9b7fd1", wall: "#f3e3c3" },
];

/** Faroles: decoración con colisión pequeña. */
export const LANTERNS: { x: number; z: number }[] = [
  ...[-1, 1].flatMap((side) => [28, 32, 36, 40, 44].map((z) => ({ x: side * 2.6, z }))),
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return { x: PLAZA.x + Math.cos(a) * (PLAZA.r + 0.6), z: PLAZA.z + Math.sin(a) * (PLAZA.r + 0.6) };
  }).filter((p) => !(p.z > PLAZA.z + 6 && Math.abs(p.x) < 4)),
];

/** Obstáculos circulares (tronco, mesetas, faroles, bancas…). */
export const OBSTACLES: Circle[] = [
  { x: TREE.x, z: TREE.z, r: TREE.trunkR + 0.4 },
  ...PLATEAUS.map((p) => ({ x: p.x, z: p.z, r: p.r + 0.3 })),
  ...LANTERNS.filter((l) => l.z < 26 || l.z > 45).map((l) => ({ x: l.x, z: l.z, r: 0.35 })),
];

export const RECT_OBSTACLES: RectObstacle[] = [
  // Cuerpo de la biblioteca (la escalera delantera queda libre para acercarse).
  { x: LIBRARY.x, z: LIBRARY.z - 0.4, hx: LIBRARY.hx - 0.2, hz: LIBRARY.hz - 0.4 },
];

export const SPAWN = { x: 0, z: 50, facing: Math.PI };

/** Islas flotantes decorativas. */
export const FLOATING_ISLANDS = [
  { x: -42, y: 22, z: -40, r: 5, house: true },
  { x: 38, y: 26, z: -46, r: 6, house: true },
  { x: -60, y: 16, z: 5, r: 4, house: false },
  { x: 58, y: 18, z: -5, r: 4.5, house: true },
  { x: 8, y: 32, z: -70, r: 5.5, house: true },
];
