import {
  createLearnerState,
  createWallet,
  sanitizeAvatar,
  type AvatarConfig,
  type CatalogItem,
  type LearnerState,
  type Wallet,
} from "@nexoria/game-core";

/**
 * Partida LOCAL de demostración (sección 12): se guarda en este navegador y no
 * es una cuenta. La interfaz `SaveStore` se reemplazará por el servidor (Hito 2).
 */

export const SAVE_KEY = "nexoria.demo.v1";

export interface Settings {
  reducedMotion: boolean;
  textScale: 1 | 1.15 | 1.3;
  quality: "alta" | "reducida";
}

export interface SaveData {
  schemaVersion: 1;
  alias: string;
  avatar: AvatarConfig;
  /** Se completa al guardar el avatar por primera vez. */
  avatarCreated: boolean;
  wallet: Wallet;
  settings: Settings;
  /** Estado del motor adaptativo (niveles individuales por habilidad). */
  learner: LearnerState;
  /** Misiones de biblioteca iniciadas: da el id único de cada recompensa. */
  missions: number;
}

/** Curso declarado por defecto en la demo; la ubicación inicial ajusta el nivel real. */
export const DEMO_GRADE = 6;

function validLearner(l: unknown): l is LearnerState {
  if (!l || typeof l !== "object") return false;
  const o = l as Partial<LearnerState>;
  return typeof o.skills === "object" && o.skills !== null && typeof o.placement === "object" && o.placement !== null;
}

export interface SaveStore {
  load(): SaveData | undefined;
  save(data: SaveData): void;
  clear(): void;
}

/** Cosméticos gratuitos desde el inicio (corresponden a prendas del avatar). */
export const STARTER_CATALOG: CatalogItem[] = [
  { id: "chaqueta-exploradora", name: "Chaqueta exploradora", slot: "torso", starter: true, provisional: true },
  { id: "polera-ola", name: "Polera Ola", slot: "torso", starter: true, provisional: true },
  { id: "cargo-arena", name: "Pantalón cargo arena", slot: "piernas", starter: true, provisional: true },
  { id: "botas-trekking", name: "Botas de trekking", slot: "pies", starter: true, provisional: true },
  { id: "mochila-coral", name: "Mochila coral", slot: "accesorio", starter: true, provisional: true },
];

export const DEFAULT_SETTINGS: Settings = { reducedMotion: false, textScale: 1, quality: "alta" };

export function newSave(alias: string, avatar: AvatarConfig, prefersReducedMotion = false): SaveData {
  return {
    schemaVersion: 1,
    alias,
    avatar,
    avatarCreated: false,
    wallet: createWallet("local", STARTER_CATALOG),
    settings: { ...DEFAULT_SETTINGS, reducedMotion: prefersReducedMotion },
    learner: createLearnerState("local", DEMO_GRADE),
    missions: 0,
  };
}

/** Valida lo leído: datos corruptos o manipulados no rompen el juego. */
export function parseSave(raw: string | null): SaveData | undefined {
  if (!raw) return undefined;
  try {
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (d.schemaVersion !== 1 || typeof d.alias !== "string" || !d.wallet) return undefined;
    const s = d.settings ?? DEFAULT_SETTINGS;
    return {
      schemaVersion: 1,
      alias: d.alias.slice(0, 24),
      avatar: sanitizeAvatar(d.avatar),
      avatarCreated: !!d.avatarCreated,
      wallet: d.wallet,
      settings: {
        reducedMotion: !!s.reducedMotion,
        textScale: ([1, 1.15, 1.3] as const).includes(s.textScale) ? s.textScale : 1,
        quality: s.quality === "reducida" ? "reducida" : "alta",
      },
      // Partidas anteriores a la biblioteca: se crea el estado de aprendizaje.
      learner: validLearner(d.learner) ? d.learner : createLearnerState("local", DEMO_GRADE),
      missions: Number.isInteger(d.missions) && (d.missions as number) >= 0 ? (d.missions as number) : 0,
    };
  } catch {
    return undefined;
  }
}

export function localSaveStore(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): SaveStore {
  return {
    load: () => parseSave(storage.getItem(SAVE_KEY)),
    save: (data) => storage.setItem(SAVE_KEY, JSON.stringify(data)),
    clear: () => storage.removeItem(SAVE_KEY),
  };
}
