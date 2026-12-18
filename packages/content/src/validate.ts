import { evaluateResponse, type Response } from "@nexoria/game-core";
import type { ContentItem, MicroLesson, Passage, SkillContent } from "./schema.js";

export interface ValidationIssue {
  level: "error" | "aviso";
  where: string;
  message: string;
}

/**
 * Pruebas de consistencia de la base de conocimientos. Se ejecuta en CI y antes
 * de cualquier importación a la base de datos: el contenido con errores no se publica.
 */
export function validateContent(input: {
  skills: SkillContent[];
  lessons: MicroLesson[];
  passages: Passage[];
  items: ContentItem[];
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "aviso", where, message });

  const skillIds = new Set<string>();
  for (const s of input.skills) {
    if (skillIds.has(s.id)) err(s.id, "ID de habilidad duplicado");
    skillIds.add(s.id);
    if (s.gradeRange[0] > s.gradeRange[1]) err(s.id, "rango de cursos invertido");
    if (s.curriculum.status === "verificado" && s.curriculum.oa.length === 0) err(s.id, "marcada como verificada sin códigos OA");
    for (const oa of s.curriculum.oa) if (!oa.url.startsWith("https://www.curriculumnacional.cl/")) err(s.id, `OA ${oa.code} sin URL oficial`);
  }
  for (const s of input.skills) {
    for (const p of s.prerequisites) if (!skillIds.has(p)) err(s.id, `prerrequisito inexistente: ${p}`);
  }
  // Ciclos de prerrequisitos.
  const byId = new Map(input.skills.map((s) => [s.id, s]));
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (id: string): void => {
    if (done.has(id)) return;
    if (visiting.has(id)) {
      err(id, "ciclo de prerrequisitos");
      return;
    }
    visiting.add(id);
    for (const p of byId.get(id)?.prerequisites ?? []) visit(p);
    visiting.delete(id);
    done.add(id);
  };
  for (const s of input.skills) visit(s.id);

  for (const s of input.skills) {
    const lesson = input.lessons.filter((l) => l.skillId === s.id);
    if (lesson.length === 0) err(s.id, "sin microlección");
    for (const l of lesson) {
      if (l.examples.length < 2) err(s.id, "la microlección necesita 2 o más ejemplos explicados");
      if (l.commonErrors.length === 0) warn(s.id, "microlección sin errores frecuentes");
      if (l.scaffolds.length === 0) err(s.id, "microlección sin ayudas escalonadas");
    }
  }

  const passageIds = new Set(input.passages.map((p) => p.id));
  const itemIds = new Set<string>();
  const stems = new Map<string, string>();
  for (const it of input.items) {
    const w = it.id;
    if (itemIds.has(it.id)) err(w, "ID de ítem duplicado");
    itemIds.add(it.id);
    if (!skillIds.has(it.skillId)) err(w, `habilidad inexistente: ${it.skillId}`);
    if (!Number.isInteger(it.difficulty) || it.difficulty < 1 || it.difficulty > 5) err(w, "dificultad fuera de 1–5");
    if (it.banks.length === 0) err(w, "sin banco asignado");
    if (it.banks.includes("diagnostico") && it.banks.includes("practica")) err(w, "un ítem no puede estar en diagnóstico y práctica a la vez");
    if (!it.stem.trim()) err(w, "enunciado vacío");
    if (!it.explanation.trim()) err(w, "sin explicación");
    if (it.hints.length === 0) warn(w, "sin pistas");
    if (it.passageId && !passageIds.has(it.passageId)) err(w, `texto inexistente: ${it.passageId}`);
    if (!it.provenance.commercialUse) err(w, "licencia sin uso comercial");
    if (it.reviewStatus === "publicado" && it.pilot) err(w, "un ítem piloto no puede estar publicado");

    const stemKey = `${it.passageId ?? ""}|${it.stem.trim().toLocaleLowerCase("es-CL")}`;
    const dup = stems.get(stemKey);
    if (dup) err(w, `enunciado duplicado de ${dup}`);
    stems.set(stemKey, w);

    const a = it.answer;
    switch (a.type) {
      case "opcion_multiple": {
        if (a.options.length < 2) err(w, "menos de 2 opciones");
        if (a.correctIndex < 0 || a.correctIndex >= a.options.length) err(w, "índice correcto fuera de rango");
        const norm = a.options.map((o) => o.trim().toLocaleLowerCase("es-CL"));
        if (new Set(norm).size !== norm.length) err(w, "opciones repetidas");
        for (const k of Object.keys(a.misconceptions ?? {})) {
          const idx = Number(k);
          if (idx === a.correctIndex) err(w, "la opción correcta tiene un error conceptual asociado");
          if (idx < 0 || idx >= a.options.length) err(w, "error conceptual en opción inexistente");
        }
        if (evaluateResponse(a, { type: "opcion_multiple", index: a.correctIndex }).verdict !== "correcto") err(w, "la solución no se evalúa como correcta");
        break;
      }
      case "numerica": {
        if (!Number.isFinite(a.value)) err(w, "valor numérico inválido");
        const text = String(a.value).replace(".", ",");
        const r: Response = { type: "numerica", text };
        if (evaluateResponse(a, r).verdict !== "correcto") err(w, `la solución ${text} no se evalúa como correcta`);
        for (const k of Object.keys(a.misconceptions ?? {})) if (Math.abs(Number(k) - a.value) < 1e-9) err(w, "error conceptual igual a la solución");
        break;
      }
      case "texto_corto":
        if (a.accepted.length === 0) err(w, "sin respuestas aceptadas");
        break;
      case "abierta":
        warn(w, "respuesta abierta: requiere revisión adulta y no cuenta como error automático");
        break;
      default:
        break;
    }
  }
  return issues;
}
