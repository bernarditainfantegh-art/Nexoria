import { DEFAULT_ADAPTIVE_CONFIG, type AdaptiveConfig } from "./config.js";
import { createSkillState, masteryAtLeast } from "./mastery.js";
import type { Rng } from "../rng.js";
import type { Difficulty, ItemBank, ItemMeta, LearnerState, SkillDef, SkillState, Subject } from "./types.js";

export type SuggestionReason = "repaso" | "prerrequisito" | "explorar" | "practicar" | "nuevo" | "extension";

export interface SkillSuggestion {
  skillId: string;
  subject: Subject;
  reason: SuggestionReason;
  level: Difficulty;
  bank: ItemBank;
  priority: number;
}

function stateOf(learner: LearnerState, def: SkillDef): SkillState {
  return learner.skills[def.id] ?? createSkillState(def, learner.declaredGrade);
}

/** Repasos vencidos, del más antiguo al más reciente, limitados para regresar con suavidad. */
export function dueReviews(
  learner: LearnerState,
  now: string,
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): SkillState[] {
  const t = new Date(now).getTime();
  return Object.values(learner.skills)
    .filter((s) => s.review && new Date(s.review.dueAt).getTime() <= t)
    .sort((a, b) => new Date(a.review!.dueAt).getTime() - new Date(b.review!.dueAt).getTime())
    .slice(0, cfg.maxReviewsOnReturn);
}

/**
 * Prioriza habilidades combinando repaso, prerrequisitos con brecha, incertidumbre
 * y práctica en curso. Devuelve una lista ordenada; la interfaz ofrece varias
 * misiones equivalentes para que el niño elija.
 */
export function rankSkills(
  learner: LearnerState,
  skills: readonly SkillDef[],
  now: string,
  opts: { subject?: Subject; goalSkillIds?: string[] } = {},
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): SkillSuggestion[] {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const due = new Set(dueReviews(learner, now, { ...cfg, maxReviewsOnReturn: Number.MAX_SAFE_INTEGER }).map((s) => s.skillId));
  const goals = new Set(opts.goalSkillIds ?? []);
  const out = new Map<string, SkillSuggestion>();

  const put = (s: SkillSuggestion) => {
    const prev = out.get(s.skillId);
    if (!prev || prev.priority < s.priority) out.set(s.skillId, s);
  };

  for (const def of skills) {
    if (opts.subject && def.subject !== opts.subject) continue;
    const ss = stateOf(learner, def);
    const goalBonus = goals.has(def.id) ? 10 : 0;

    if (due.has(def.id)) {
      put({ skillId: def.id, subject: def.subject, reason: "repaso", level: ss.level, bank: "repaso", priority: 80 + goalBonus });
    }

    if (ss.gapFlag) {
      for (const pid of def.prerequisites) {
        const pdef = byId.get(pid);
        if (!pdef) continue;
        const ps = stateOf(learner, pdef);
        if (!masteryAtLeast(ps.mastery, cfg.promotion.prerequisiteMinMastery)) {
          put({ skillId: pid, subject: pdef.subject, reason: "prerrequisito", level: ps.level, bank: "practica", priority: 70 + goalBonus });
        }
      }
    }

    if (ss.history.length === 0) {
      put({ skillId: def.id, subject: def.subject, reason: "nuevo", level: ss.level, bank: "practica", priority: 40 + goalBonus });
    } else if (ss.confidence === "baja") {
      put({ skillId: def.id, subject: def.subject, reason: "explorar", level: ss.level, bank: "practica", priority: 60 + goalBonus });
    } else if (!masteryAtLeast(ss.mastery, "competente")) {
      put({ skillId: def.id, subject: def.subject, reason: "practicar", level: ss.level, bank: "practica", priority: 55 + goalBonus });
    } else if (ss.level < 5) {
      put({ skillId: def.id, subject: def.subject, reason: "extension", level: ss.level, bank: "practica", priority: 30 + goalBonus });
    }
  }
  return [...out.values()].sort((a, b) => b.priority - a.priority || a.skillId.localeCompare(b.skillId));
}

/**
 * Propone `n` misiones mezclando motivos (repaso, refuerzo, nuevo) y materias,
 * para que cada itinerario combine habilidades nuevas, refuerzo y repaso.
 */
export function suggestMissions(
  learner: LearnerState,
  skills: readonly SkillDef[],
  now: string,
  n = 3,
  opts: { subject?: Subject; goalSkillIds?: string[] } = {},
  cfg: AdaptiveConfig = DEFAULT_ADAPTIVE_CONFIG,
): SkillSuggestion[] {
  const ranked = rankSkills(learner, skills, now, opts, cfg);
  const picked: SkillSuggestion[] = [];
  const usedReasons = new Set<SuggestionReason>();
  const usedSubjects = new Set<Subject>();
  // Primera pasada: diversidad de motivo y de materia.
  for (const s of ranked) {
    if (picked.length >= n) break;
    if (usedReasons.has(s.reason) && usedSubjects.has(s.subject)) continue;
    picked.push(s);
    usedReasons.add(s.reason);
    usedSubjects.add(s.subject);
  }
  for (const s of ranked) {
    if (picked.length >= n) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return picked;
}

/**
 * Elige un ítem de la habilidad, en el banco pedido y a la dificultad más cercana
 * al nivel, evitando ítems y grupos de variantes vistos recientemente.
 * Devuelve `undefined` si no hay ningún ítem disponible (hueco de contenido).
 */
export function selectItem(
  learner: LearnerState,
  skillId: string,
  level: Difficulty,
  bank: ItemBank,
  items: readonly ItemMeta[],
  rng: Rng,
): ItemMeta | undefined {
  const pool = items.filter((i) => i.skillId === skillId && i.banks.includes(bank));
  if (pool.length === 0) return undefined;
  const recent = new Set(learner.recentItems);
  const recentGroups = new Set(learner.recentVariantGroups);
  const fresh = pool.filter((i) => !recent.has(i.id) && !(i.variantGroup && recentGroups.has(i.variantGroup)));
  const candidates = fresh.length > 0 ? fresh : pool.filter((i) => !recent.has(i.id));
  const usable = candidates.length > 0 ? candidates : pool;
  const minDist = Math.min(...usable.map((i) => Math.abs(i.difficulty - level)));
  // Ante igual distancia se prefiere el nivel inferior: más vale consolidar que frustrar.
  const closest = usable.filter((i) => Math.abs(i.difficulty - level) === minDist);
  const lower = closest.filter((i) => i.difficulty <= level);
  return rng.pick(lower.length > 0 ? lower : closest);
}
