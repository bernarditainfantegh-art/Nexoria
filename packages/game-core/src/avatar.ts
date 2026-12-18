/**
 * Apariencia del avatar (sección 5). Opciones sin relación con el género,
 * sin calificaciones de cuerpo ni estándares de belleza. Se guarda solo la
 * selección; el renderer construye el modelo a partir de estos IDs.
 */

export interface AvatarOption {
  id: string;
  label: string;
}

export interface ColorOption extends AvatarOption {
  /** Color principal en hexadecimal. */
  hex: string;
  /** Segundo color opcional (mechas, detalles). */
  accent?: string;
}

export const AVATAR_OPTIONS = {
  faceShape: [
    { id: "redonda", label: "Redonda" },
    { id: "ovalada", label: "Ovalada" },
    { id: "corazon", label: "Corazón" },
  ],
  skinTone: [
    { id: "piel-1", label: "Tono 1", hex: "#f7d7c1" },
    { id: "piel-2", label: "Tono 2", hex: "#eec0a0" },
    { id: "piel-3", label: "Tono 3", hex: "#d9a07a" },
    { id: "piel-4", label: "Tono 4", hex: "#b97a52" },
    { id: "piel-5", label: "Tono 5", hex: "#8d5638" },
    { id: "piel-6", label: "Tono 6", hex: "#5e3724" },
  ],
  eyes: [
    { id: "redondos", label: "Redondos" },
    { id: "alegres", label: "Alegres" },
    { id: "almendrados", label: "Almendrados" },
  ],
  eyeColor: [
    { id: "ojos-cafe", label: "Café", hex: "#5a3a22" },
    { id: "ojos-avellana", label: "Avellana", hex: "#8a6a2e" },
    { id: "ojos-verde", label: "Verde", hex: "#3f7a4a" },
    { id: "ojos-azul", label: "Azul", hex: "#3a6ea5" },
    { id: "ojos-gris", label: "Gris", hex: "#6b7480" },
  ],
  hairStyle: [
    { id: "corto-despeinado", label: "Corto despeinado" },
    { id: "rizos", label: "Rizos" },
    { id: "melena", label: "Melena" },
    { id: "mono", label: "Moño" },
    { id: "ondas-largas", label: "Ondas largas" },
    { id: "trenzas", label: "Trenzas" },
    { id: "rapado-lados", label: "Rapado a los lados" },
  ],
  hairColor: [
    { id: "pelo-negro", label: "Negro", hex: "#1f1a1a" },
    { id: "pelo-negro-turquesa", label: "Negro con mechas turquesa", hex: "#1f1a1a", accent: "#21b3b0" },
    { id: "pelo-castano-oscuro", label: "Castaño oscuro", hex: "#4a2b1c" },
    { id: "pelo-castano", label: "Castaño", hex: "#7a4527" },
    { id: "pelo-rubio", label: "Rubio", hex: "#e2b862" },
    { id: "pelo-cobrizo", label: "Cobrizo", hex: "#c2531f" },
    { id: "pelo-rosa", label: "Rosa", hex: "#ef8fb5" },
    { id: "pelo-lavanda", label: "Lavanda", hex: "#a78bdc" },
  ],
  top: [
    { id: "chaqueta-exploradora", label: "Chaqueta exploradora" },
    { id: "blusa-lavanda", label: "Camisa de viaje lavanda" },
    { id: "poleron-coral", label: "Polerón coral" },
    { id: "polera-ola", label: "Polera Ola" },
  ],
  bottom: [
    { id: "cargo-arena", label: "Pantalón cargo arena" },
    { id: "jeans-turquesa", label: "Pantalón turquesa" },
    { id: "short-verde", label: "Short verde" },
  ],
  shoes: [
    { id: "botas-trekking", label: "Botas de trekking" },
    { id: "zapatillas-lavanda", label: "Zapatillas lavanda" },
    { id: "sandalias", label: "Sandalias" },
  ],
  extra: [
    { id: "mochila-coral", label: "Mochila coral" },
    { id: "brujula", label: "Brújula" },
    { id: "ninguno", label: "Sin accesorio" },
  ],
} as const satisfies Record<string, readonly (AvatarOption | ColorOption)[]>;

export type AvatarSlot = keyof typeof AVATAR_OPTIONS;
export type AvatarConfig = { [K in AvatarSlot]: (typeof AVATAR_OPTIONS)[K][number]["id"] };

export const DEFAULT_AVATAR: AvatarConfig = {
  faceShape: "redonda",
  skinTone: "piel-3",
  eyes: "alegres",
  eyeColor: "ojos-cafe",
  hairStyle: "corto-despeinado",
  hairColor: "pelo-negro-turquesa",
  top: "chaqueta-exploradora",
  bottom: "cargo-arena",
  shoes: "botas-trekking",
  extra: "mochila-coral",
};

/** Valida y corrige una configuración recibida (p. ej. desde almacenamiento o el cliente). */
export function sanitizeAvatar(input: unknown): AvatarConfig {
  const out = { ...DEFAULT_AVATAR } as Record<AvatarSlot, string>;
  if (input && typeof input === "object") {
    for (const slot of Object.keys(AVATAR_OPTIONS) as AvatarSlot[]) {
      const v = (input as Record<string, unknown>)[slot];
      if (typeof v === "string" && AVATAR_OPTIONS[slot].some((o) => o.id === v)) out[slot] = v;
    }
  }
  return out as AvatarConfig;
}

export function avatarOption<K extends AvatarSlot>(slot: K, id: string): (typeof AVATAR_OPTIONS)[K][number] {
  const list = AVATAR_OPTIONS[slot] as readonly AvatarOption[];
  return (list.find((o) => o.id === id) ?? list[0]) as (typeof AVATAR_OPTIONS)[K][number];
}

/** Configuración aleatoria determinista (botón "sorpréndeme"). */
export function randomAvatar(rand: () => number): AvatarConfig {
  const out = {} as Record<AvatarSlot, string>;
  for (const slot of Object.keys(AVATAR_OPTIONS) as AvatarSlot[]) {
    const list = AVATAR_OPTIONS[slot] as readonly AvatarOption[];
    out[slot] = list[Math.floor(rand() * list.length)]!.id;
  }
  return out as AvatarConfig;
}

const ALIAS_ADJ = ["Brisa", "Coral", "Lava", "Bruma", "Luna", "Ola", "Rayo", "Nube", "Pino", "Arena"];
const ALIAS_NOUN = ["Viajera", "Explorador", "Guardiana", "Cometa", "Faro", "Colibrí", "Brújula", "Mareas", "Semilla", "Estrella"];

/** Alias ficticio generado: nunca se pide el nombre real del menor. */
export function generateAlias(rand: () => number): string {
  const a = ALIAS_ADJ[Math.floor(rand() * ALIAS_ADJ.length)]!;
  const n = ALIAS_NOUN[Math.floor(rand() * ALIAS_NOUN.length)]!;
  return `${a} ${n} ${Math.floor(rand() * 90) + 10}`;
}
