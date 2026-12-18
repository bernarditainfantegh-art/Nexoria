import type { Outcome } from "./types.js";

/**
 * Especificación de respuesta de un ítem. Los tipos sin corrección fiable
 * (`abierta`) devuelven `no_calificable` y requieren revisión adulta.
 */
export type AnswerSpec =
  | {
      type: "opcion_multiple";
      options: string[];
      correctIndex: number;
      /** Error conceptual asociado a cada distractor (por índice). */
      misconceptions?: Record<number, string>;
    }
  | { type: "numerica"; value: number; tolerance?: number; unit?: string; misconceptions?: Record<string, string> }
  | { type: "texto_corto"; accepted: string[]; caseSensitive?: boolean; misconceptions?: Record<string, string> }
  | { type: "ordenar"; correctOrder: string[] }
  | { type: "clasificar"; categories: Record<string, string[]> }
  | { type: "abierta"; rubric: string };

export type Response =
  | { type: "opcion_multiple"; index: number }
  | { type: "numerica"; text: string }
  | { type: "texto_corto"; text: string }
  | { type: "ordenar"; order: string[] }
  | { type: "clasificar"; assignment: Record<string, string> }
  | { type: "abierta"; text: string }
  | { type: "omision" };

export interface Evaluation {
  /** correcto / incorrecto / no_calificable / omision */
  verdict: "correcto" | "incorrecto" | "no_calificable" | "omision";
  misconceptionId?: string;
}

/**
 * Interpreta un número escrito en formato chileno (coma decimal, punto de miles)
 * y tolera punto decimal cuando no hay ambigüedad. Devuelve NaN si no es un número.
 *   "3,5" → 3.5 · "1.000" → 1000 · "1.234,5" → 1234.5 · "2.5" → 2.5 · "-0,25" → -0.25
 */
export function parseChileanNumber(raw: string): number {
  const s = raw.trim().replace(/\s+/g, "");
  if (s === "") return Number.NaN;
  let normalized: string;
  if (s.includes(",")) {
    if (!/^[-+]?\d{1,3}(\.\d{3})*(,\d+)?$|^[-+]?\d+(,\d+)?$/.test(s)) return Number.NaN;
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, "");
  } else if (/^[-+]?\d+(\.\d+)?$/.test(s)) {
    normalized = s;
  } else {
    return Number.NaN;
  }
  return Number(normalized);
}

/** Formatea un número con coma decimal y punto de miles (es-CL). */
export function formatChileanNumber(n: number, maxDecimals = 4): string {
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: maxDecimals }).format(n);
}

function normalizeText(s: string, caseSensitive: boolean): string {
  const t = s.trim().replace(/\s+/g, " ");
  return caseSensitive ? t : t.toLocaleLowerCase("es-CL");
}

export function evaluateResponse(spec: AnswerSpec, response: Response): Evaluation {
  if (response.type === "omision") return { verdict: "omision" };
  if (spec.type === "abierta") return { verdict: "no_calificable" };
  if (response.type !== spec.type) return { verdict: "no_calificable" };

  switch (spec.type) {
    case "opcion_multiple": {
      const r = response as Extract<Response, { type: "opcion_multiple" }>;
      if (!Number.isInteger(r.index) || r.index < 0 || r.index >= spec.options.length) {
        return { verdict: "no_calificable" };
      }
      if (r.index === spec.correctIndex) return { verdict: "correcto" };
      const m = spec.misconceptions?.[r.index];
      return m ? { verdict: "incorrecto", misconceptionId: m } : { verdict: "incorrecto" };
    }
    case "numerica": {
      const r = response as Extract<Response, { type: "numerica" }>;
      const n = parseChileanNumber(r.text);
      if (Number.isNaN(n)) return { verdict: "no_calificable" };
      const tol = spec.tolerance ?? 1e-9;
      if (Math.abs(n - spec.value) <= tol) return { verdict: "correcto" };
      const key = Object.keys(spec.misconceptions ?? {}).find((k) => Math.abs(Number(k) - n) <= tol);
      const m = key === undefined ? undefined : spec.misconceptions?.[key];
      return m ? { verdict: "incorrecto", misconceptionId: m } : { verdict: "incorrecto" };
    }
    case "texto_corto": {
      const r = response as Extract<Response, { type: "texto_corto" }>;
      const cs = spec.caseSensitive ?? false;
      const given = normalizeText(r.text, cs);
      if (given === "") return { verdict: "omision" };
      if (spec.accepted.some((a) => normalizeText(a, cs) === given)) return { verdict: "correcto" };
      const entry = Object.entries(spec.misconceptions ?? {}).find(([k]) => normalizeText(k, cs) === given);
      return entry ? { verdict: "incorrecto", misconceptionId: entry[1] } : { verdict: "incorrecto" };
    }
    case "ordenar": {
      const r = response as Extract<Response, { type: "ordenar" }>;
      const ok =
        r.order.length === spec.correctOrder.length && r.order.every((v, i) => v === spec.correctOrder[i]);
      return { verdict: ok ? "correcto" : "incorrecto" };
    }
    case "clasificar": {
      const r = response as Extract<Response, { type: "clasificar" }>;
      const expected = new Map<string, string>();
      for (const [cat, members] of Object.entries(spec.categories)) for (const m of members) expected.set(m, cat);
      if (Object.keys(r.assignment).length !== expected.size) return { verdict: "no_calificable" };
      const ok = [...expected].every(([m, cat]) => r.assignment[m] === cat);
      return { verdict: ok ? "correcto" : "incorrecto" };
    }
  }
}

/**
 * Convierte la evaluación y el uso de pistas en un resultado para el motor.
 * La velocidad de respuesta no es parámetro: nunca penaliza ni determina capacidad.
 */
export function toOutcome(evaluation: Evaluation, hintsUsed: number, maxHintsForAutonomous = 0): Outcome {
  switch (evaluation.verdict) {
    case "correcto":
      return hintsUsed > maxHintsForAutonomous ? "acierto_con_ayuda" : "acierto_autonomo";
    case "incorrecto":
      return "error";
    case "omision":
      return "omision";
    case "no_calificable":
      return "no_calificable";
  }
}
