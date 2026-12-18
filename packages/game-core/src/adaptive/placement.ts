import { DEFAULT_ADAPTIVE_CONFIG, type AdaptiveConfig } from "./config.js";
import { createSkillState, recordAttempt, rememberItem, startLevelForGrade, type LearningEvent } from "./mastery.js";
import { selectItem } from "./selector.js";
import type { Rng } from "../rng.js";
import type {
  Attempt,
  Confidence,
  Difficulty,
  ItemMeta,
  LearnerState,
  PlacementSkillProgress,
  PlacementState,
  SkillDef,
  Subject,
} from "./types.js";

/**
 * Ubicación inicial gamificada por asignatura (sección 7.3).
 * - Bloques cortos (8–12 ítems configurables), sin cronómetro, con guardar y continuar.
 * - Escalera por habilidad: acierto autónomo → probar más arriba; dificultad repetida → bajar o
 *   explorar prerrequisito.
 * - El resultado es SIEMPRE provisional y por habilidad, con cobertura y confianza.
 */

function newProgress(def: SkillDef, grade: number): PlacementSkillProgress {
  return { skillId: def.id, probeLevel: startLevelForGrade(def, grade), byLevel: {}, consecutiveFails: 0, asked: 0, done: false };
}

export function startPlacement(learner: LearnerState, subject: Subject, skills: readonly SkillDef[]): LearnerState {
  const next = structuredClone(learner);
  if (next.placement[subject]) return next; // ya iniciada: continuar
  const subjectSkills = skills.filter((s) => s.subject === subject);
  const progress: Record<string, PlacementSkillProgress> = {};
  for (const def of subjectSkills) progress[def.id] = newProgress(def, next.declaredGrade);
  next.placement[subject] = { subject, status: "en_curso", asked: 0, skills: progress, exploredPrerequisites: [] };
  return next;
}

export function placedLevel(p: PlacementSkillProgress): Difficulty {
  let best: Difficulty = 1;
  for (let l = 1 as Difficulty; l <= 5; l = (l + 1) as Difficulty) {
    const r = p.byLevel[l];
    if (r && r.ok >= 1 && r.fail <= r.ok) best = l;
  }
  return best;
}

function skillFinished(p: PlacementSkillProgress, cfg: AdaptiveConfig): boolean {
  if (p.asked < cfg.placement.minAttemptsPerSkill) return false;
  if (p.asked >= 4) return true;
  const top = p.byLevel[5];
  if (top && top.ok >= 1) return true;
  const bottom = p.byLevel[1];
  if (bottom && bottom.fail >= cfg.placement.consecutiveFailsToStepDown) return true;
  // Frontera encontrada: acierto en L y dificultad en L+1.
  for (let l = 1; l < 5; l++) {
    const here = p.byLevel[l as Difficulty];
    const above = p.byLevel[(l + 1) as Difficulty];
    if (here && here.ok >= 1 && above && above.fail >= 1) return true;
  }
  return false;
}

export type PlacementStep =
  | { done: false; skillId: string; item: ItemMeta }
  | { done: true; reason: "completada" | "sin_contenido" };

/** Próxima pregunta de ubicación, o fin del bloque. */
export function nextPlacementStep(
  learner: LearnerState,
  subject: Subject,
  items: readonly ItemMeta[],
  rng: Rng,
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): PlacementStep {
  const pl = learner.placement[subject];
  if (!pl) throw new Error(`Ubicación de ${subject} no iniciada`);
  if (pl.status === "provisional") return { done: true, reason: "completada" };

  const open = Object.values(pl.skills).filter((p) => !p.done);
  const limit = blockLimit(pl, cfg);
  if (open.length === 0 || pl.asked >= limit) return { done: true, reason: "completada" };

  const ordered = [...open].sort((a, b) => a.asked - b.asked || a.skillId.localeCompare(b.skillId));
  for (const p of ordered) {
    const item = selectItem(learner, p.skillId, p.probeLevel, "diagnostico", items, rng);
    if (item) return { done: false, skillId: p.skillId, item };
  }
  return { done: true, reason: "sin_contenido" };
}

function blockLimit(pl: PlacementState, cfg: AdaptiveConfig): number {
  const thin = Object.values(pl.skills).some((p) => p.asked < cfg.placement.minAttemptsPerSkill);
  return thin ? cfg.placement.extendedMaxItemsPerSubject : cfg.placement.maxItemsPerSubject;
}

/**
 * Registra una respuesta de ubicación: actualiza la escalera y además guarda la
 * evidencia en el estado normal de la habilidad (contexto "ubicacion").
 */
export function recordPlacementAnswer(
  learner: LearnerState,
  subject: Subject,
  attempt: Attempt,
  skills: readonly SkillDef[],
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
  variantGroup?: string,
): { state: LearnerState; events: LearningEvent[] } {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const recorded = recordAttempt(learner, { ...attempt, context: "ubicacion" }, byId, cfg);
  const next = recorded.state;
  rememberItem(next, attempt.itemId, variantGroup, cfg);
  const pl = next.placement[subject];
  if (!pl) throw new Error(`Ubicación de ${subject} no iniciada`);
  const p = pl.skills[attempt.skillId];
  if (!p) throw new Error(`La habilidad ${attempt.skillId} no está en la ubicación de ${subject}`);

  pl.asked += 1;
  p.asked += 1;
  // Se registra por la dificultad del ítem realmente presentado (puede diferir del
  // nivel de sondeo cuando no hay ítems de ese nivel).
  const lvl = attempt.difficulty;
  const r = (p.byLevel[lvl] ??= { ok: 0, fail: 0 });

  if (attempt.outcome === "acierto_autonomo") {
    r.ok += 1;
    p.consecutiveFails = 0;
    if (lvl < 5) p.probeLevel = (lvl + 1) as Difficulty;
  } else if (attempt.outcome === "error") {
    r.fail += 1;
    p.consecutiveFails += 1;
    if (p.consecutiveFails >= cfg.placement.consecutiveFailsToStepDown) {
      p.consecutiveFails = 0;
      if (lvl > 1) {
        p.probeLevel = (lvl - 1) as Difficulty;
      } else {
        explorePrerequisites(next, pl, byId.get(attempt.skillId), byId);
      }
    }
  }
  // Acierto con ayuda u otros resultados: se mantiene el nivel de sondeo.

  if (skillFinished(p, cfg)) p.done = true;

  if (p.done) applyPlacedLevel(next, p);

  const open = Object.values(pl.skills).some((x) => !x.done);
  if (!open || pl.asked >= blockLimit(pl, cfg)) {
    pl.status = "provisional";
    // Al cerrar el bloque, cada habilidad con evidencia toma su ubicación provisional.
    for (const x of Object.values(pl.skills)) if (x.asked > 0) applyPlacedLevel(next, x);
  }
  return { state: next, events: recorded.events };
}

/** El nivel de trabajo pasa a ser el ubicado, sin borrar evidencia. */
function applyPlacedLevel(learner: LearnerState, p: PlacementSkillProgress): void {
  const ss = learner.skills[p.skillId];
  if (!ss || Object.keys(p.byLevel).length === 0) return;
  const lvl = placedLevel(p);
  if (ss.level !== lvl) {
    ss.level = lvl;
    ss.levelSince = ss.history.length;
  }
}

function explorePrerequisites(
  learner: LearnerState,
  pl: PlacementState,
  def: SkillDef | undefined,
  byId: ReadonlyMap<string, SkillDef>,
): void {
  if (!def) return;
  for (const pid of def.prerequisites) {
    const pdef = byId.get(pid);
    if (!pdef || pl.skills[pid] || pdef.subject !== pl.subject) continue;
    pl.skills[pid] = newProgress(pdef, learner.declaredGrade);
    pl.exploredPrerequisites.push(pid);
    learner.skills[pid] ??= createSkillState(pdef, learner.declaredGrade);
  }
}

export interface PlacementSkillSummary {
  skillId: string;
  level: Difficulty;
  confidence: Confidence;
  evidence: number;
  /** "sin_evidencia" si no hubo respuestas válidas: no se finge un resultado. */
  status: "provisional" | "sin_evidencia";
}

export interface PlacementSummary {
  subject: Subject;
  status: PlacementState["status"] | "pendiente";
  /** Fracción de habilidades de la materia con evidencia válida. */
  coverage: number;
  skills: PlacementSkillSummary[];
}

export function summarizePlacement(learner: LearnerState, subject: Subject, skills: readonly SkillDef[]): PlacementSummary {
  const pl = learner.placement[subject];
  const subjectSkills = skills.filter((s) => s.subject === subject);
  const list: PlacementSkillSummary[] = subjectSkills.map((def) => {
    const ss = learner.skills[def.id];
    const evidence = ss?.history.filter((a) => a.context === "ubicacion").length ?? 0;
    return {
      skillId: def.id,
      level: ss?.level ?? startLevelForGrade(def, learner.declaredGrade),
      confidence: ss?.confidence ?? "baja",
      evidence,
      status: evidence > 0 ? "provisional" : "sin_evidencia",
    };
  });
  const covered = list.filter((s) => s.evidence > 0).length;
  return {
    subject,
    status: pl ? pl.status : "pendiente",
    coverage: subjectSkills.length === 0 ? 0 : covered / subjectSkills.length,
    skills: list,
  };
}
