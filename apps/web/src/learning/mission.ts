import {
  createRng,
  evaluateResponse,
  nextPlacementStep,
  rankSkills,
  recordAttempt,
  recordPlacementAnswer,
  rememberItem,
  selectItem,
  startPlacement,
  toOutcome,
  type Attempt,
  type ItemBank,
  type LearnerState,
  type Outcome,
  type Response,
  type Subject,
} from "@nexoria/game-core";
import { itemMetas, loadContent, skillDefs, type ContentItem } from "@nexoria/content";

/**
 * Misión de la Biblioteca: una ronda de desafíos de una asignatura elegida por
 * el jugador, servidos por el motor adaptativo con la base incorporada.
 * - Si la ubicación inicial de la materia no está hecha, los primeros desafíos la completan.
 * - Luego se practica la habilidad que el motor prioriza, al nivel individual.
 * - Pista disponible; un reintento tras error cuenta como acierto con ayuda.
 */

export const CHALLENGES_PER_MISSION = 5;

const bundle = loadContent();
const SKILLS = skillDefs(bundle);
const SKILL_MAP = new Map(SKILLS.map((s) => [s.id, s]));
const METAS = itemMetas(bundle);
const ITEMS = new Map(bundle.items.map((i) => [i.id, i]));
const PASSAGES = new Map(bundle.passages.map((p) => [p.id, p]));
const LESSONS = new Map(bundle.lessons.map((l) => [l.skillId, l]));

export const SUBJECT_LABELS: Record<Subject, string> = {
  lenguaje: "Lenguaje",
  matematica: "Matemática",
  ingles: "Inglés",
  ciencias: "Ciencias",
};

export interface Challenge {
  item: ContentItem;
  mode: "ubicacion" | "practica" | "repaso";
  skillName: string;
  passage?: { title: string; text: string };
  lessonTip?: string;
}

export function passageFor(item: ContentItem) {
  return item.passageId ? PASSAGES.get(item.passageId) : undefined;
}

/** Elige el próximo desafío. Devuelve `undefined` si no queda contenido (se informa, no se inventa). */
export function nextChallenge(learner: LearnerState, subject: Subject, seed: string, now: string): { learner: LearnerState; challenge?: Challenge } {
  const rng = createRng(seed);
  let state = learner;
  const pl = state.placement[subject];
  if (!pl || pl.status !== "provisional") {
    state = startPlacement(state, subject, SKILLS);
    const step = nextPlacementStep(state, subject, METAS, rng);
    if (!step.done) return { learner: state, challenge: build(step.item.id, "ubicacion") };
  }
  const ranked = rankSkills(state, SKILLS, now, { subject });
  for (const s of ranked) {
    const banks: ItemBank[] = s.bank === "repaso" ? ["repaso", "practica"] : ["practica", "repaso"];
    for (const bank of banks) {
      const meta = selectItem(state, s.skillId, s.level, bank, METAS, rng);
      if (meta) return { learner: state, challenge: build(meta.id, s.reason === "repaso" ? "repaso" : "practica") };
    }
  }
  return { learner: state };
}

function build(itemId: string, mode: Challenge["mode"]): Challenge {
  const item = ITEMS.get(itemId)!;
  const passage = passageFor(item);
  const lesson = LESSONS.get(item.skillId);
  return {
    item,
    mode,
    skillName: SKILL_MAP.get(item.skillId)?.name ?? item.skillId,
    ...(passage ? { passage: { title: passage.title, text: passage.text } } : {}),
    ...(lesson ? { lessonTip: lesson.keyIdea } : {}),
  };
}

export interface AnswerResult {
  learner: LearnerState;
  verdict: "correcto" | "incorrecto" | "no_calificable" | "omision";
  outcome: Outcome;
  explanation: string;
}

/**
 * Registra una respuesta. `afterError` indica un reintento después de ver la
 * explicación: un acierto entonces cuenta como "con ayuda", nunca como autónomo.
 */
export function answerChallenge(
  learner: LearnerState,
  subject: Subject,
  ch: Challenge,
  response: Response,
  hintsUsed: number,
  afterError: boolean,
  at: string,
  sessionId: string,
): AnswerResult {
  const ev = evaluateResponse(ch.item.answer, response);
  const outcome = toOutcome(ev, hintsUsed + (afterError ? 1 : 0));
  const attempt: Attempt = {
    itemId: ch.item.id,
    skillId: ch.item.skillId,
    difficulty: ch.item.difficulty,
    outcome,
    hintsUsed,
    at,
    sessionId,
    context: ch.mode === "ubicacion" ? "ubicacion" : ch.mode === "repaso" ? "repaso" : "mision",
    ...(ev.misconceptionId ? { misconceptionId: ev.misconceptionId } : {}),
  };
  let next: LearnerState;
  if (ev.verdict === "no_calificable") {
    // Formato ilegible: no se registra como error; se pide revisar la respuesta.
    next = learner;
  } else if (ch.mode === "ubicacion" && !afterError) {
    next = recordPlacementAnswer(learner, subject, attempt, SKILLS, undefined, ch.item.variantGroup).state;
  } else {
    next = recordAttempt(learner, attempt, SKILL_MAP).state;
    rememberItem(next, ch.item.id, ch.item.variantGroup);
  }
  return { learner: next, verdict: ev.verdict, outcome, explanation: ch.item.explanation };
}

/** Resumen positivo y privado de la materia (sin comparar con otros). */
export function subjectProgress(learner: LearnerState, subject: Subject) {
  const skills = SKILLS.filter((s) => s.subject === subject).map((s) => {
    const st = learner.skills[s.id];
    return { id: s.id, name: s.name, level: st?.level, mastery: st?.mastery ?? "sin_evidencia", evidence: st?.history.length ?? 0 };
  });
  return { placement: learner.placement[subject]?.status ?? "pendiente", skills };
}
