import type { AnswerSpec, Difficulty, Grade, ItemBank, SkillDef, Subject } from "@nexoria/game-core";

/**
 * Esquema de la base de conocimientos (sección 7.2).
 * asignatura → eje → habilidad → prerrequisitos → objetivo curricular → dificultad →
 * lección → ítems de práctica/diagnóstico/repaso.
 */

export const CONTENT_SCHEMA_VERSION = 1;

export type ReviewStatus =
  /** Generado o redactado con ayuda de IA: borrador hasta revisión humana. */
  | "borrador"
  | "revisado"
  | "publicado";

export interface CurriculumRef {
  /**
   * No se inventan códigos OA: mientras no se verifiquen contra
   * https://www.curriculumnacional.cl/ el estado es "pendiente_verificacion".
   */
  status: "pendiente_verificacion" | "verificado";
  oa: { code: string; grade: Grade; subjectName: string; basesVersion: string; url: string }[];
}

export interface Provenance {
  author: string;
  license: string;
  /** Permite uso comercial (requisito para todo el contenido incorporado). */
  commercialUse: boolean;
  notes?: string;
}

export interface SkillContent extends SkillDef {
  description: string;
  curriculum: CurriculumRef;
}

export interface MicroLesson {
  skillId: string;
  title: string;
  keyIdea: string;
  /** Dos o más ejemplos explicados. */
  examples: { problem: string; solution: string }[];
  commonErrors: { id: string; description: string; tip: string }[];
  /** Ayudas escalonadas genéricas de la habilidad (de más general a más concreta). */
  scaffolds: string[];
  provenance: Provenance;
  reviewStatus: ReviewStatus;
}

export interface Passage {
  id: string;
  title: string;
  genre: "narrativo" | "informativo" | "cientifico" | "cotidiano";
  language: "es-CL" | "en";
  text: string;
  provenance: Provenance;
  reviewStatus: ReviewStatus;
}

export interface ContentItem {
  id: string;
  skillId: string;
  gradeRange: [Grade, Grade];
  difficulty: Difficulty;
  banks: ItemBank[];
  stem: string;
  passageId?: string;
  answer: AnswerSpec;
  explanation: string;
  hints: string[];
  variantGroup?: string;
  /** Semilla usada si el ítem proviene de una plantilla determinista. */
  seed?: string;
  templateId?: string;
  provenance: Provenance;
  version: number;
  reviewStatus: ReviewStatus;
  /** Material de demostración no validado pedagógicamente. */
  pilot: boolean;
  accessibility: { readAloud: boolean; needsAudio?: boolean; transcript?: string; altText?: string };
  assets: string[];
}

export interface Glossary {
  term: string;
  subject: Subject;
  definition: string;
}

export const ORIGINAL_PROVENANCE: Provenance = {
  author: "Equipo NEXORIA (redactado con asistencia de Claude)",
  license: "Propietaria NEXORIA",
  commercialUse: true,
  notes: "Contenido original. Pendiente de revisión humana antes de publicarse.",
};
