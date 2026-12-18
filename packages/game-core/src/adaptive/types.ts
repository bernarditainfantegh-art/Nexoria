/**
 * Tipos del motor educativo adaptativo (sección 7 de la especificación).
 *
 * Distinciones clave que el motor nunca mezcla:
 *  - `level`  : dificultad (1–5) en la que el jugador está trabajando una habilidad.
 *  - `mastery`: qué tan seguro es su dominio de esa habilidad.
 *  - curso    : solo orienta el punto de partida; nunca limita el nivel.
 */

export type Subject = "lenguaje" | "matematica" | "ingles" | "ciencias";
export const SUBJECTS: readonly Subject[] = ["lenguaje", "matematica", "ingles", "ciencias"];

/** Curso escolar chileno como número: 1–8 = básica, 9–12 = I a IV medio. */
export type Grade = number;

export type Difficulty = 1 | 2 | 3 | 4 | 5;
export const MIN_DIFFICULTY: Difficulty = 1;
export const MAX_DIFFICULTY: Difficulty = 5;

export type MasteryState = "sin_evidencia" | "iniciacion" | "practica" | "competente" | "consolidado";
export const MASTERY_ORDER: readonly MasteryState[] = [
  "sin_evidencia",
  "iniciacion",
  "practica",
  "competente",
  "consolidado",
];

export type Confidence = "baja" | "media" | "alta";

/** Banco del que proviene un ítem. Diagnóstico y práctica se mantienen separados. */
export type ItemBank = "diagnostico" | "practica" | "repaso";

/**
 * Resultado de un intento.
 * Solo `acierto_autonomo`, `acierto_con_ayuda` y `error` son evidencia válida.
 * Omisiones, desconexiones y respuestas no calificables nunca cuentan como error.
 */
export type Outcome =
  | "acierto_autonomo"
  | "acierto_con_ayuda"
  | "error"
  | "omision"
  | "desconexion"
  | "no_calificable";

export const VALID_OUTCOMES: ReadonlySet<Outcome> = new Set(["acierto_autonomo", "acierto_con_ayuda", "error"]);

export interface SkillDef {
  id: string;
  subject: Subject;
  axis: string;
  name: string;
  /** Rango de cursos orientativo [desde, hasta]. */
  gradeRange: [Grade, Grade];
  prerequisites: string[];
}

/** Metadatos de un ítem que el motor necesita para seleccionarlo. */
export interface ItemMeta {
  id: string;
  skillId: string;
  difficulty: Difficulty;
  banks: ItemBank[];
  /** Ítems con el mismo enunciado base comparten grupo y no se repiten seguidos. */
  variantGroup?: string;
}

export interface Attempt {
  itemId: string;
  skillId: string;
  difficulty: Difficulty;
  outcome: Outcome;
  hintsUsed: number;
  /** Error conceptual detectado (si la opción elegida lo tiene asociado). */
  misconceptionId?: string;
  /** Fecha ISO en UTC. */
  at: string;
  sessionId: string;
  /** Si el intento ocurrió durante la ubicación inicial o como repaso programado. */
  context: "ubicacion" | "practica" | "repaso" | "mision";
}

export interface ReviewSchedule {
  /** Índice en la lista de intervalos (0 = primer repaso). */
  stage: number;
  /** Fecha ISO UTC desde la que el repaso está disponible. */
  dueAt: string;
}

export interface SkillState {
  skillId: string;
  level: Difficulty;
  mastery: MasteryState;
  confidence: Confidence;
  /** Historial acotado de intentos válidos (los más recientes al final). */
  history: Attempt[];
  /** Total de intentos no válidos (omisiones, desconexiones…), solo informativo. */
  invalidCount: number;
  /** Índice en `history` desde el que se cuentan intentos del nivel actual. */
  levelSince: number;
  /** Se cumplió el criterio 8/10 y falta la comprobación posterior sin ayudas. */
  pendingConsolidationCheck: boolean;
  /** Sesión en la que se cumplió el criterio (la comprobación debe ser posterior). */
  criterionSessionId?: string;
  /** Señal de posible brecha: se sugiere enseñar con ejemplo y practicar prerrequisito. */
  gapFlag: boolean;
  review?: ReviewSchedule;
  /** Ajuste manual de un adulto; se guarda sin borrar la evidencia. */
  adultOverride?: { level: Difficulty; at: string; note?: string };
}

export type PlacementStatus = "pendiente" | "en_curso" | "provisional";

export interface PlacementSkillProgress {
  skillId: string;
  probeLevel: Difficulty;
  /** Resultados por nivel: aciertos autónomos y errores. */
  byLevel: Partial<Record<Difficulty, { ok: number; fail: number }>>;
  consecutiveFails: number;
  asked: number;
  done: boolean;
}

export interface PlacementState {
  subject: Subject;
  status: PlacementStatus;
  asked: number;
  skills: Record<string, PlacementSkillProgress>;
  /** Prerrequisitos agregados para explorar por dificultad repetida. */
  exploredPrerequisites: string[];
}

export interface LearnerState {
  schemaVersion: 1;
  profileId: string;
  declaredGrade: Grade;
  skills: Record<string, SkillState>;
  placement: Partial<Record<Subject, PlacementState>>;
  /** IDs de ítems vistos recientemente (para no repetir de inmediato). */
  recentItems: string[];
  recentVariantGroups: string[];
}
