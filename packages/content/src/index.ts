import { createRng, type AnswerSpec, type Difficulty, type ItemBank, type ItemMeta, type SkillDef, type Subject } from "@nexoria/game-core";
import itemsRaw from "./data/items.json" with { type: "json" };
import lessonsRaw from "./data/lessons.json" with { type: "json" };
import passagesRaw from "./data/passages.json" with { type: "json" };
import skillsRaw from "./data/skills.json" with { type: "json" };
import { ORIGINAL_PROVENANCE, type ContentItem, type MicroLesson, type Passage, type SkillContent } from "./schema.js";
import { MATH_TEMPLATES, generateFromTemplate } from "./templates/math.js";

export * from "./schema.js";
export * from "./templates/math.js";
export * from "./validate.js";

/** Ítems por dificultad generados por cada plantilla matemática (5 niveles × 3 = 15 por habilidad). */
export const TEMPLATE_ITEMS_PER_DIFFICULTY = 3;

interface RawChoiceItem {
  id: string;
  skillId: string;
  d: number;
  banks: string[];
  passageId?: string;
  stem: string;
  options: string[];
  correct: number;
  mis?: Record<string, string>;
  explanation: string;
  hints: string[];
}

/**
 * En los archivos fuente la opción correcta se escribe primero por legibilidad;
 * al cargar, las opciones se barajan de forma determinista (por ID) y se
 * recalculan el índice correcto y los errores conceptuales asociados.
 */
function expandChoiceItem(raw: RawChoiceItem, skill: SkillContent | undefined, passages: Map<string, Passage>): ContentItem {
  const order = createRng(`opciones:${raw.id}`).shuffle(raw.options.map((_, i) => i));
  const options = order.map((i) => raw.options[i]!);
  const misconceptions: Record<number, string> = {};
  for (const [oldIdx, id] of Object.entries(raw.mis ?? {})) misconceptions[order.indexOf(Number(oldIdx))] = id;
  const answer: AnswerSpec = { type: "opcion_multiple", options, correctIndex: order.indexOf(raw.correct), misconceptions };
  const passage = raw.passageId ? passages.get(raw.passageId) : undefined;
  const item: ContentItem = {
    id: raw.id,
    skillId: raw.skillId,
    gradeRange: skill?.gradeRange ?? [0, 0],
    difficulty: raw.d as Difficulty,
    banks: raw.banks as ItemBank[],
    stem: raw.stem,
    answer,
    explanation: raw.explanation,
    hints: raw.hints,
    provenance: ORIGINAL_PROVENANCE,
    version: 1,
    reviewStatus: "borrador",
    pilot: true,
    accessibility: { readAloud: true, ...(passage?.language === "en" ? { transcript: passage.text } : {}) },
    assets: [],
  };
  if (raw.passageId) item.passageId = raw.passageId;
  return item;
}

export interface ContentBundle {
  schemaVersion: number;
  skills: SkillContent[];
  lessons: MicroLesson[];
  passages: Passage[];
  items: ContentItem[];
}

let cached: ContentBundle | undefined;

export function loadContent(): ContentBundle {
  if (cached) return cached;
  const skills = skillsRaw as unknown as SkillContent[];
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const passages = (passagesRaw as Omit<Passage, "provenance" | "reviewStatus">[]).map(
    (p) => ({ ...p, provenance: ORIGINAL_PROVENANCE, reviewStatus: "borrador" }) as Passage,
  );
  const passageMap = new Map(passages.map((p) => [p.id, p]));
  const lessons = (lessonsRaw as Omit<MicroLesson, "provenance" | "reviewStatus">[]).map(
    (l) => ({ ...l, provenance: ORIGINAL_PROVENANCE, reviewStatus: "borrador" }) as MicroLesson,
  );
  const items = [
    ...(itemsRaw as RawChoiceItem[]).map((r) => expandChoiceItem(r, skillMap.get(r.skillId), passageMap)),
    ...MATH_TEMPLATES.flatMap((t) => generateFromTemplate(t, TEMPLATE_ITEMS_PER_DIFFICULTY)),
  ];
  cached = { schemaVersion: 1, skills, lessons, passages, items };
  return cached;
}

/** Vista que necesita el motor adaptativo. */
export function skillDefs(bundle: ContentBundle = loadContent()): SkillDef[] {
  return bundle.skills.map(({ id, subject, axis, name, gradeRange, prerequisites }) => ({ id, subject, axis, name, gradeRange, prerequisites }));
}

export function itemMetas(bundle: ContentBundle = loadContent()): ItemMeta[] {
  return bundle.items.map((i) => {
    const meta: ItemMeta = { id: i.id, skillId: i.skillId, difficulty: i.difficulty, banks: i.banks };
    if (i.variantGroup) meta.variantGroup = i.variantGroup;
    return meta;
  });
}

export interface CoverageRow {
  subject: Subject;
  skillId: string;
  lesson: boolean;
  items: number;
  diagnostic: number;
  practice: number;
  byDifficulty: Record<Difficulty, number>;
  reviewed: number;
  pending: number;
  /** Ítems que faltan para la meta de la demo. */
  gapToTarget: number;
}

/** Informe de cobertura real por asignatura y habilidad (sin relleno). */
export function coverageReport(target = 12, bundle: ContentBundle = loadContent()): CoverageRow[] {
  return bundle.skills.map((s) => {
    const its = bundle.items.filter((i) => i.skillId === s.id);
    const byDifficulty = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<Difficulty, number>;
    for (const i of its) byDifficulty[i.difficulty]++;
    const reviewed = its.filter((i) => i.reviewStatus !== "borrador").length;
    return {
      subject: s.subject,
      skillId: s.id,
      lesson: bundle.lessons.some((l) => l.skillId === s.id),
      items: its.length,
      diagnostic: its.filter((i) => i.banks.includes("diagnostico")).length,
      practice: its.filter((i) => i.banks.includes("practica")).length,
      byDifficulty,
      reviewed,
      pending: its.length - reviewed,
      gapToTarget: Math.max(0, target - its.length),
    };
  });
}
