import { DEFAULT_ADAPTIVE_CONFIG, type AdaptiveConfig } from "./config.js";
import {
  MASTERY_ORDER,
  VALID_OUTCOMES,
  type Attempt,
  type Confidence,
  type Difficulty,
  type Grade,
  type LearnerState,
  type MasteryState,
  type SkillDef,
  type SkillState,
} from "./types.js";

export type LearningEvent =
  | { type: "level_up"; skillId: string; from: Difficulty; to: Difficulty }
  | { type: "level_down"; skillId: string; from: Difficulty; to: Difficulty; suggestPrerequisites: string[] }
  | { type: "gap_flagged"; skillId: string; suggestPrerequisites: string[] }
  | { type: "prerequisite_check_needed"; skillId: string; prerequisites: string[] }
  | { type: "mastery_changed"; skillId: string; from: MasteryState; to: MasteryState }
  | { type: "review_scheduled"; skillId: string; dueAt: string; stage: number }
  | { type: "review_reopened"; skillId: string }
  | { type: "ignored_invalid"; skillId: string; outcome: Attempt["outcome"] };

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();
}

export function masteryAtLeast(m: MasteryState, min: MasteryState): boolean {
  return MASTERY_ORDER.indexOf(m) >= MASTERY_ORDER.indexOf(min);
}

export function clampDifficulty(n: number): Difficulty {
  return Math.max(1, Math.min(5, Math.round(n))) as Difficulty;
}

/**
 * Nivel de partida orientado por el curso declarado.
 * Solo orienta: la evidencia lo ajusta libremente hacia arriba o abajo.
 */
export function startLevelForGrade(skill: SkillDef, grade: Grade): Difficulty {
  const [lo, hi] = skill.gradeRange;
  if (hi <= lo) return 3;
  const t = (grade - lo) / (hi - lo);
  return clampDifficulty(1 + t * 4);
}

export function createLearnerState(profileId: string, declaredGrade: Grade): LearnerState {
  return {
    schemaVersion: 1,
    profileId,
    declaredGrade,
    skills: {},
    placement: {},
    recentItems: [],
    recentVariantGroups: [],
  };
}

export function createSkillState(skill: SkillDef, grade: Grade): SkillState {
  return {
    skillId: skill.id,
    level: startLevelForGrade(skill, grade),
    mastery: "sin_evidencia",
    confidence: "baja",
    history: [],
    invalidCount: 0,
    levelSince: 0,
    pendingConsolidationCheck: false,
    gapFlag: false,
  };
}

export function isAutonomous(a: Attempt): boolean {
  return a.outcome === "acierto_autonomo";
}

export function computeConfidence(history: readonly Attempt[]): Confidence {
  const distinctItems = new Set(history.map((a) => a.itemId)).size;
  const sessions = new Set(history.map((a) => a.sessionId)).size;
  if (history.length < 4 || distinctItems < 3) return "baja";
  if (history.length < 10 || sessions < 2) return "media";
  return "alta";
}

/** Errores conceptuales distintos: se agrupan por error conceptual o, si no hay, por ítem. */
function distinctErrors(attempts: readonly Attempt[]): number {
  return new Set(attempts.filter((a) => a.outcome === "error").map((a) => a.misconceptionId ?? `item:${a.itemId}`))
    .size;
}

function meetsConsolidationCriterion(history: readonly Attempt[], cfg: AdaptiveConfig): boolean {
  const { window, minAutonomousCorrect, minSessions } = cfg.consolidation;
  if (history.length < window) return false;
  const last = history.slice(-window);
  const autonomousDistinct = new Set(last.filter(isAutonomous).map((a) => a.itemId)).size;
  const sessions = new Set(last.map((a) => a.sessionId)).size;
  return autonomousDistinct >= minAutonomousCorrect && sessions >= minSessions;
}

function autonomousRate(attempts: readonly Attempt[]): number {
  if (attempts.length === 0) return 0;
  return attempts.filter(isAutonomous).length / attempts.length;
}

export interface RecordResult {
  state: LearnerState;
  events: LearningEvent[];
}

/**
 * Registra un intento y actualiza nivel, dominio, confianza y repaso de UNA habilidad.
 * Función pura: devuelve un estado nuevo. Nunca toca otras habilidades ni otras materias,
 * y nunca retira monedas, objetos, XP ni acceso social (eso vive en la economía).
 */
export function recordAttempt(
  learner: LearnerState,
  attempt: Attempt,
  skills: ReadonlyMap<string, SkillDef>,
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): RecordResult {
  const def = skills.get(attempt.skillId);
  if (!def) throw new Error(`Habilidad desconocida: ${attempt.skillId}`);

  const next: LearnerState = structuredClone(learner);
  const events: LearningEvent[] = [];
  const ss: SkillState = next.skills[def.id] ?? createSkillState(def, next.declaredGrade);
  next.skills[def.id] = ss;

  rememberItem(next, attempt.itemId, undefined, cfg);

  if (!VALID_OUTCOMES.has(attempt.outcome)) {
    ss.invalidCount += 1;
    events.push({ type: "ignored_invalid", skillId: def.id, outcome: attempt.outcome });
    return { state: next, events };
  }

  ss.history.push(attempt);
  if (ss.history.length > cfg.historyLimit) {
    const drop = ss.history.length - cfg.historyLimit;
    ss.history.splice(0, drop);
    ss.levelSince = Math.max(0, ss.levelSince - drop);
  }

  const prevMastery = ss.mastery;

  // 1) Repaso programado.
  if (attempt.context === "repaso" && ss.review) {
    if (isAutonomous(attempt)) {
      const stage = Math.min(ss.review.stage + 1, cfg.reviewIntervalsDays.length - 1);
      const days = cfg.reviewIntervalsDays[stage] ?? 14;
      ss.review = { stage, dueAt: addDays(attempt.at, days) };
      events.push({ type: "review_scheduled", skillId: def.id, dueAt: ss.review.dueAt, stage });
    } else if (attempt.outcome === "error") {
      ss.review = { stage: 0, dueAt: addDays(attempt.at, cfg.reviewIntervalsDays[0] ?? 1) };
      if (masteryAtLeast(ss.mastery, "competente")) {
        ss.mastery = "practica";
        ss.pendingConsolidationCheck = false;
        events.push({ type: "review_reopened", skillId: def.id });
      }
    } else {
      // Acierto con ayuda: se mantiene la etapa y se vuelve a ofrecer con el mismo intervalo.
      const days = cfg.reviewIntervalsDays[ss.review.stage] ?? 1;
      ss.review = { stage: ss.review.stage, dueAt: addDays(attempt.at, days) };
    }
  }

  // 2) Ajuste de nivel con los intentos del nivel actual (evita rebotes con un único resultado).
  const atLevel = ss.history.slice(ss.levelSince).filter((a) => a.difficulty === ss.level);
  const windowed = atLevel.slice(-cfg.gap.window);
  const errs = distinctErrors(windowed);

  if (errs >= cfg.gap.distinctErrorsToStepDown && ss.level > 1) {
    const from = ss.level;
    ss.level = (ss.level - 1) as Difficulty;
    ss.levelSince = ss.history.length;
    ss.gapFlag = true;
    events.push({ type: "level_down", skillId: def.id, from, to: ss.level, suggestPrerequisites: def.prerequisites });
  } else if (errs >= cfg.gap.distinctErrorsToFlag) {
    if (!ss.gapFlag) events.push({ type: "gap_flagged", skillId: def.id, suggestPrerequisites: def.prerequisites });
    ss.gapFlag = true;
  } else {
    const lastThree = atLevel.slice(-3);
    if (ss.gapFlag && lastThree.length === 3 && lastThree.every(isAutonomous)) ss.gapFlag = false;

    const distinctValid = new Set(atLevel.map((a) => a.itemId)).size;
    const autonomousDistinct = new Set(atLevel.filter(isAutonomous).map((a) => a.itemId)).size;
    if (
      ss.level < 5 &&
      distinctValid >= cfg.promotion.minDistinctValid &&
      autonomousDistinct >= cfg.promotion.minAutonomousCorrect
    ) {
      const blocking = blockingPrerequisites(next, def, (ss.level + 1) as Difficulty, cfg);
      if (blocking.length === 0) {
        const from = ss.level;
        ss.level = (ss.level + 1) as Difficulty;
        ss.levelSince = ss.history.length;
        ss.gapFlag = false;
        events.push({ type: "level_up", skillId: def.id, from, to: ss.level });
      } else {
        events.push({ type: "prerequisite_check_needed", skillId: def.id, prerequisites: blocking });
      }
    }
  }

  // 3) Dominio.
  if (ss.mastery === "consolidado") {
    const last5 = ss.history.slice(-5);
    if (attempt.outcome === "error" && last5.filter((a) => a.outcome === "error").length >= 2) {
      ss.mastery = "practica";
      events.push({ type: "review_reopened", skillId: def.id });
    }
  } else if (ss.pendingConsolidationCheck && ss.mastery === "competente") {
    if (isAutonomous(attempt) && attempt.sessionId !== ss.criterionSessionId) {
      ss.mastery = "consolidado";
      ss.pendingConsolidationCheck = false;
    } else if (autonomousRate(ss.history.slice(-cfg.consolidation.window)) < 0.6) {
      ss.mastery = "practica";
      ss.pendingConsolidationCheck = false;
    }
  } else if (ss.mastery !== "competente" && meetsConsolidationCriterion(ss.history, cfg)) {
    ss.mastery = "competente";
    ss.pendingConsolidationCheck = true;
    ss.criterionSessionId = attempt.sessionId;
  } else if (ss.mastery !== "competente") {
    const rate = autonomousRate(ss.history.slice(-cfg.consolidation.window));
    ss.mastery = ss.history.length < 3 || rate < 0.5 ? "iniciacion" : "practica";
  }
  if (ss.mastery !== prevMastery) {
    events.push({ type: "mastery_changed", skillId: def.id, from: prevMastery, to: ss.mastery });
  }

  // 4) Primer repaso tras práctica exitosa.
  if (!ss.review && isAutonomous(attempt) && masteryAtLeast(ss.mastery, "practica")) {
    const days = cfg.reviewIntervalsDays[0] ?? 1;
    ss.review = { stage: 0, dueAt: addDays(attempt.at, days) };
    events.push({ type: "review_scheduled", skillId: def.id, dueAt: ss.review.dueAt, stage: 0 });
  }

  ss.confidence = computeConfidence(ss.history);
  return { state: next, events };
}

/**
 * Prerrequisitos que impiden subir al nivel `target`.
 * - Con evidencia: deben alcanzar el dominio mínimo configurado.
 * - Sin evidencia: no bloquean niveles 1–3, pero sí 4–5 (hay que comprobarlos antes).
 */
export function blockingPrerequisites(
  learner: LearnerState,
  def: SkillDef,
  target: Difficulty,
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): string[] {
  return def.prerequisites.filter((pid) => {
    const ps = learner.skills[pid];
    if (!ps || ps.history.length === 0) return target >= 4;
    return !masteryAtLeast(ps.mastery, cfg.promotion.prerequisiteMinMastery);
  });
}

export function rememberItem(
  learner: LearnerState,
  itemId: string,
  variantGroup: string | undefined,
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): void {
  learner.recentItems = [...learner.recentItems.filter((i) => i !== itemId), itemId].slice(-cfg.recentItemsLimit);
  if (variantGroup) {
    learner.recentVariantGroups = [...learner.recentVariantGroups.filter((g) => g !== variantGroup), variantGroup].slice(
      -Math.ceil(cfg.recentItemsLimit / 2),
    );
  }
}

/** Ajuste de un adulto: cambia el nivel de trabajo sin borrar la evidencia. */
export function applyAdultOverride(
  learner: LearnerState,
  skill: SkillDef,
  level: Difficulty,
  at: string,
  note?: string,
): LearnerState {
  const next = structuredClone(learner);
  const ss = next.skills[skill.id] ?? createSkillState(skill, next.declaredGrade);
  ss.level = level;
  ss.levelSince = ss.history.length;
  ss.adultOverride = note === undefined ? { level, at } : { level, at, note };
  next.skills[skill.id] = ss;
  return next;
}
