import { describe, expect, it } from "vitest";
import { createRng } from "../rng.js";
import { evaluateResponse, parseChileanNumber, toOutcome } from "./evaluate.js";
import { applyAdultOverride, createLearnerState, recordAttempt } from "./mastery.js";
import { nextPlacementStep, recordPlacementAnswer, startPlacement, summarizePlacement } from "./placement.js";
import { dueReviews, selectItem, suggestMissions } from "./selector.js";
import type { Attempt, Difficulty, ItemMeta, LearnerState, Outcome, SkillDef } from "./types.js";

const SKILLS: SkillDef[] = [
  { id: "mat.fracciones.base", subject: "matematica", axis: "numeros", name: "Fracciones como parte", gradeRange: [3, 5], prerequisites: [] },
  { id: "mat.fracciones.equiv", subject: "matematica", axis: "numeros", name: "Fracciones equivalentes", gradeRange: [4, 7], prerequisites: ["mat.fracciones.base"] },
  { id: "len.idea_principal", subject: "lenguaje", axis: "lectura", name: "Idea principal", gradeRange: [4, 8], prerequisites: [] },
  { id: "len.inferencia", subject: "lenguaje", axis: "lectura", name: "Inferir", gradeRange: [5, 8], prerequisites: ["len.idea_principal"] },
];
const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

/** 6 ítems por nivel y banco para cada habilidad. */
const ITEMS: ItemMeta[] = SKILLS.flatMap((s) =>
  ([1, 2, 3, 4, 5] as Difficulty[]).flatMap((d) =>
    Array.from({ length: 6 }, (_, i) => ({
      id: `${s.id}.d${d}.${i}`,
      skillId: s.id,
      difficulty: d,
      banks: i < 3 ? (["diagnostico"] as const).slice() : (["practica", "repaso"] as const).slice(),
    })),
  ),
);

let clock = Date.parse("2026-12-01T15:00:00Z");
function attempt(skillId: string, difficulty: Difficulty, outcome: Outcome, opts: Partial<Attempt> = {}): Attempt {
  clock += 60_000;
  return {
    itemId: `${skillId}.d${difficulty}.${Math.floor(Math.random() * 1e9)}`,
    skillId,
    difficulty,
    outcome,
    hintsUsed: outcome === "acierto_con_ayuda" ? 1 : 0,
    at: new Date(clock).toISOString(),
    sessionId: "s1",
    context: "practica",
    ...opts,
  };
}

function apply(state: LearnerState, ...attempts: Attempt[]): LearnerState {
  return attempts.reduce((s, a) => recordAttempt(s, a, BY_ID).state, state);
}

describe("evaluación de respuestas", () => {
  it("interpreta números con coma decimal chilena", () => {
    expect(parseChileanNumber("3,5")).toBe(3.5);
    expect(parseChileanNumber("1.000")).toBe(1000);
    expect(parseChileanNumber("1.234,75")).toBe(1234.75);
    expect(parseChileanNumber("2.5")).toBe(2.5);
    expect(parseChileanNumber("-0,25")).toBe(-0.25);
    expect(Number.isNaN(parseChileanNumber("tres"))).toBe(true);
    expect(Number.isNaN(parseChileanNumber("1,2,3"))).toBe(true);
  });

  it("distingue acierto autónomo, con ayuda, error y no calificable", () => {
    const spec = { type: "numerica" as const, value: 0.5, misconceptions: { "2": "fraccion_invertida" } };
    expect(toOutcome(evaluateResponse(spec, { type: "numerica", text: "0,5" }), 0)).toBe("acierto_autonomo");
    expect(toOutcome(evaluateResponse(spec, { type: "numerica", text: "0,5" }), 2)).toBe("acierto_con_ayuda");
    expect(evaluateResponse(spec, { type: "numerica", text: "2" })).toEqual({ verdict: "incorrecto", misconceptionId: "fraccion_invertida" });
    expect(toOutcome(evaluateResponse(spec, { type: "numerica", text: "hola" }), 0)).toBe("no_calificable");
    expect(toOutcome(evaluateResponse({ type: "abierta", rubric: "x" }, { type: "abierta", text: "algo" }), 0)).toBe("no_calificable");
    expect(toOutcome(evaluateResponse(spec, { type: "omision" }), 0)).toBe("omision");
  });
});

describe("motor adaptativo por habilidad", () => {
  it("no sube de nivel con un único resultado y sube con 5 válidas / 4 autónomas", () => {
    let s = createLearnerState("p1", 5);
    const skill = "len.idea_principal";
    s = apply(s, attempt(skill, 3, "acierto_autonomo"));
    const lvl0 = s.skills[skill]!.level;
    expect(lvl0).toBe(2); // 5º en rango 4–8
    s = apply(
      s,
      attempt(skill, lvl0, "acierto_autonomo"),
      attempt(skill, lvl0, "acierto_autonomo"),
      attempt(skill, lvl0, "acierto_autonomo"),
    );
    expect(s.skills[skill]!.level).toBe(lvl0);
    s = apply(s, attempt(skill, lvl0, "error"), attempt(skill, lvl0, "acierto_autonomo"));
    expect(s.skills[skill]!.level).toBe(lvl0 + 1);
  });

  it("las ayudas no cuentan como aciertos autónomos", () => {
    let s = createLearnerState("p1", 6);
    const skill = "len.idea_principal";
    const lvl = 3 as Difficulty;
    s = applyAdultOverride(s, BY_ID.get(skill)!, lvl, new Date(clock).toISOString());
    for (let i = 0; i < 8; i++) s = apply(s, attempt(skill, lvl, "acierto_con_ayuda"));
    expect(s.skills[skill]!.level).toBe(lvl);
    expect(s.skills[skill]!.mastery).toBe("iniciacion");
  });

  it("omisiones, desconexiones y no calificables no son errores", () => {
    let s = createLearnerState("p1", 6);
    const skill = "len.idea_principal";
    s = apply(s, attempt(skill, 3, "omision"), attempt(skill, 3, "desconexion"), attempt(skill, 3, "no_calificable"));
    const st = s.skills[skill]!;
    expect(st.history).toHaveLength(0);
    expect(st.invalidCount).toBe(3);
    expect(st.mastery).toBe("sin_evidencia");
  });

  it("dos errores conceptuales distintos levantan brecha; tres bajan un escalón y sugieren prerrequisito", () => {
    let s = createLearnerState("p1", 7);
    const skill = "mat.fracciones.equiv";
    s = applyAdultOverride(s, BY_ID.get(skill)!, 4, new Date(clock).toISOString());
    s = apply(s, attempt(skill, 4, "error", { misconceptionId: "a" }));
    s = apply(s, attempt(skill, 4, "error", { misconceptionId: "a" }));
    expect(s.skills[skill]!.gapFlag).toBe(false); // mismo error repetido no basta
    s = apply(s, attempt(skill, 4, "error", { misconceptionId: "b" }));
    expect(s.skills[skill]!.gapFlag).toBe(true);
    const r = recordAttempt(s, attempt(skill, 4, "error", { misconceptionId: "c" }), BY_ID);
    expect(r.state.skills[skill]!.level).toBe(3);
    expect(r.events).toContainEqual(expect.objectContaining({ type: "level_down", suggestPrerequisites: ["mat.fracciones.base"] }));
  });

  it("los errores en una materia no afectan otra", () => {
    let s = createLearnerState("p1", 6);
    s = apply(s, ...Array.from({ length: 6 }, (_, i) => attempt("mat.fracciones.base", 5, "error", { misconceptionId: `m${i}` })));
    expect(s.skills["len.idea_principal"]).toBeUndefined();
    s = apply(s, attempt("len.idea_principal", 3, "acierto_autonomo"));
    expect(s.skills["len.idea_principal"]!.mastery).toBe("iniciacion");
    expect(s.skills["len.idea_principal"]!.gapFlag).toBe(false);
  });

  it("los prerrequisitos sin evidencia bloquean el salto a nivel 4", () => {
    let s = createLearnerState("p1", 7);
    const skill = "mat.fracciones.equiv";
    s = applyAdultOverride(s, BY_ID.get(skill)!, 3, new Date(clock).toISOString());
    const r = [1, 2, 3, 4, 5].reduce<{ state: LearnerState; events: unknown[] }>(
      (acc) => {
        const x = recordAttempt(acc.state, attempt(skill, 3, "acierto_autonomo"), BY_ID);
        return { state: x.state, events: [...acc.events, ...x.events] };
      },
      { state: s, events: [] },
    );
    expect(r.state.skills[skill]!.level).toBe(3);
    expect(r.events).toContainEqual(expect.objectContaining({ type: "prerequisite_check_needed" }));
    // Con el prerrequisito practicado, sí sube.
    let t = apply(r.state, ...Array.from({ length: 4 }, () => attempt("mat.fracciones.base", 3, "acierto_autonomo")));
    t = apply(t, attempt(skill, 3, "acierto_autonomo"));
    expect(t.skills[skill]!.level).toBe(4);
  });

  it("consolida con 8/10 autónomos en 2+ sesiones y una comprobación posterior", () => {
    let s = createLearnerState("p1", 6);
    const skill = "len.idea_principal";
    for (let i = 0; i < 10; i++) {
      s = apply(s, attempt(skill, s.skills[skill]?.level ?? 3, i < 8 ? "acierto_autonomo" : "error", { sessionId: i < 5 ? "s1" : "s2" }));
    }
    expect(s.skills[skill]!.mastery).toBe("competente");
    s = apply(s, attempt(skill, s.skills[skill]!.level, "acierto_autonomo", { sessionId: "s2" }));
    expect(s.skills[skill]!.mastery).toBe("competente"); // misma sesión: aún no
    s = apply(s, attempt(skill, s.skills[skill]!.level, "acierto_autonomo", { sessionId: "s3" }));
    expect(s.skills[skill]!.mastery).toBe("consolidado");
    expect(s.skills[skill]!.confidence).toBe("alta");
  });

  it("programa repasos 1-3-7-14 días y reabre práctica si reaparece dificultad", () => {
    let s = createLearnerState("p1", 6);
    const skill = "len.idea_principal";
    for (let i = 0; i < 4; i++) s = apply(s, attempt(skill, 2, "acierto_autonomo"));
    const r0 = s.skills[skill]!.review!;
    expect(r0.stage).toBe(0);
    const due = new Date(new Date(r0.dueAt).getTime() + 1000).toISOString();
    expect(dueReviews(s, due).map((x) => x.skillId)).toEqual([skill]);
    expect(dueReviews(s, new Date(clock).toISOString())).toHaveLength(0);

    s = apply(s, attempt(skill, 2, "acierto_autonomo", { context: "repaso", at: due, sessionId: "s2" }));
    expect(s.skills[skill]!.review!.stage).toBe(1);
    const gapDays = (Date.parse(s.skills[skill]!.review!.dueAt) - Date.parse(due)) / 86_400_000;
    expect(gapDays).toBe(3);

    s.skills[skill]!.mastery = "consolidado";
    s = apply(s, attempt(skill, 2, "error", { context: "repaso", sessionId: "s3" }));
    expect(s.skills[skill]!.mastery).toBe("practica");
    expect(s.skills[skill]!.review!.stage).toBe(0);
  });

  it("el estado sobrevive a serializar y recargar", () => {
    let s = createLearnerState("p1", 6);
    s = apply(s, attempt("len.idea_principal", 3, "acierto_autonomo"));
    const reloaded = JSON.parse(JSON.stringify(s)) as LearnerState;
    expect(reloaded).toEqual(s);
    const after = apply(reloaded, attempt("len.idea_principal", 3, "acierto_autonomo"));
    expect(after.skills["len.idea_principal"]!.history).toHaveLength(2);
  });
});

describe("selección de ítems y misiones", () => {
  it("no repite inmediatamente el mismo ítem", () => {
    let s = createLearnerState("p1", 6);
    const rng = createRng("seed");
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const it = selectItem(s, "len.idea_principal", 3, "practica", ITEMS, rng)!;
      expect(seen.has(it.id)).toBe(false);
      seen.add(it.id);
      s = apply(s, { ...attempt("len.idea_principal", 3, "acierto_autonomo"), itemId: it.id });
    }
  });

  it("devuelve undefined cuando falta contenido (hueco visible, no inventado)", () => {
    const s = createLearnerState("p1", 6);
    expect(selectItem(s, "ing.inexistente", 3, "practica", ITEMS, createRng(1))).toBeUndefined();
  });

  it("sugiere misiones variadas entre materias", () => {
    const s = createLearnerState("p1", 6);
    const m = suggestMissions(s, SKILLS, new Date(clock).toISOString(), 3);
    expect(m).toHaveLength(3);
    expect(new Set(m.map((x) => x.subject)).size).toBeGreaterThan(1);
  });
});

describe("ubicación inicial", () => {
  function runPlacement(grade: number, answer: (skillId: string, d: Difficulty) => Outcome): LearnerState {
    let s = startPlacement(createLearnerState(`p-${grade}`, grade), "matematica", SKILLS);
    const rng = createRng(`placement-${grade}`);
    for (let guard = 0; guard < 50; guard++) {
      const step = nextPlacementStep(s, "matematica", ITEMS, rng);
      if (step.done) break;
      const a = attempt(step.skillId, step.item.difficulty, answer(step.skillId, step.item.difficulty), {
        itemId: step.item.id,
        context: "ubicacion",
      });
      s = recordPlacementAnswer(s, "matematica", a, SKILLS).state;
    }
    return s;
  }

  it("alumnos ficticios con resultados distintos quedan ubicados distinto", () => {
    const avanzado = runPlacement(5, () => "acierto_autonomo");
    const conBrechas = runPlacement(5, (_s, d) => (d <= 1 ? "acierto_autonomo" : "error"));
    const sa = summarizePlacement(avanzado, "matematica", SKILLS);
    const sb = summarizePlacement(conBrechas, "matematica", SKILLS);
    expect(sa.status).toBe("provisional");
    expect(sb.status).toBe("provisional");
    const la = sa.skills.find((x) => x.skillId === "mat.fracciones.equiv")!.level;
    const lb = sb.skills.find((x) => x.skillId === "mat.fracciones.equiv")!.level;
    expect(la).toBeGreaterThan(lb);
    // El bloque respeta el máximo configurado.
    expect(avanzado.placement.matematica!.asked).toBeLessThanOrEqual(16);
  });

  it("se puede guardar y continuar; materias no iniciadas quedan pendientes", () => {
    let s = startPlacement(createLearnerState("p1", 6), "matematica", SKILLS);
    const rng = createRng("x");
    const step = nextPlacementStep(s, "matematica", ITEMS, rng);
    if (step.done) throw new Error("debería haber pregunta");
    s = recordPlacementAnswer(s, "matematica", attempt(step.skillId, step.item.difficulty, "acierto_autonomo", { itemId: step.item.id }), SKILLS).state;
    const reloaded = JSON.parse(JSON.stringify(s)) as LearnerState;
    expect(reloaded.placement.matematica!.status).toBe("en_curso");
    expect(startPlacement(reloaded, "matematica", SKILLS).placement.matematica!.asked).toBe(1);
    const len = summarizePlacement(reloaded, "lenguaje", SKILLS);
    expect(len.status).toBe("pendiente");
    expect(len.skills.every((x) => x.status === "sin_evidencia")).toBe(true);
  });
});
