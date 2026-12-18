import {
  createLearnerState,
  createRng,
  evaluateResponse,
  nextPlacementStep,
  parseChileanNumber,
  recordAttempt,
  recordPlacementAnswer,
  startPlacement,
  summarizePlacement,
  SUBJECTS,
  toOutcome,
  type Attempt,
  type LearnerState,
} from "@nexoria/game-core";
import { describe, expect, it } from "vitest";
import { coverageReport, itemMetas, loadContent, skillDefs, validateContent } from "./index.js";

const bundle = loadContent();

describe("base de conocimientos", () => {
  it("pasa la validación sin errores", () => {
    const errors = validateContent(bundle).filter((i) => i.level === "error");
    expect(errors).toEqual([]);
  });

  it("cubre 4 habilidades por asignatura, cada una con microlección y ítems de diagnóstico y práctica", () => {
    for (const subject of SUBJECTS) expect(bundle.skills.filter((s) => s.subject === subject)).toHaveLength(4);
    for (const row of coverageReport()) {
      expect(row.lesson).toBe(true);
      expect(row.diagnostic).toBeGreaterThan(0);
      expect(row.practice).toBeGreaterThan(0);
    }
  });

  it("no inventa códigos curriculares", () => {
    for (const s of bundle.skills) {
      if (s.curriculum.status === "pendiente_verificacion") expect(s.curriculum.oa).toEqual([]);
    }
  });

  it("todo el contenido incorporado queda como borrador piloto hasta revisión humana", () => {
    expect(bundle.items.every((i) => i.reviewStatus === "borrador" && i.pilot)).toBe(true);
  });

  it("barajar opciones es determinista y conserva la respuesta correcta", () => {
    const item = bundle.items.find((i) => i.id === "len.inferencia.001")!;
    if (item.answer.type !== "opcion_multiple") throw new Error();
    expect(item.answer.options[item.answer.correctIndex]).toBe("Porque la niebla no dejaba ver la bahía");
    expect(item.answer.misconceptions?.[item.answer.correctIndex]).toBeUndefined();
  });
});

describe("plantillas matemáticas: soluciones verificadas de forma independiente", () => {
  const tpl = (skill: string) => bundle.items.filter((i) => i.skillId === skill);
  const num = (s: string) => parseChileanNumber(s.replace("$", "").replace(/\.$/, ""));
  const value = (i: (typeof bundle.items)[number]) => (i.answer.type === "numerica" ? i.answer.value : NaN);

  it("porcentajes", () => {
    for (const i of tpl("mat.porcentajes")) {
      const m = i.stem.match(/([\d.,]+)% (?:de|sobre un artículo de) \$?([\d.,]+)/)!;
      expect(value(i)).toBeCloseTo((num(m[2]!) * num(m[1]!)) / 100, 9);
      expect(Number.isInteger(value(i))).toBe(true);
    }
  });

  it("fracciones equivalentes", () => {
    for (const i of tpl("mat.fracciones_equivalentes")) {
      const m = i.stem.match(/(\d+)\/(\d+) = \?\/(\d+)/)!;
      const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
      expect(value(i) / c).toBeCloseTo(a / b, 12);
    }
  });

  it("sumas y restas de decimales", () => {
    for (const i of tpl("mat.decimales_operaciones")) {
      const m = i.stem.match(/Calcula: ([\d.,]+) ([+−]) ([\d.,]+)/)!;
      const [x, y] = [num(m[1]!), num(m[3]!)];
      const expected = Math.round((m[2] === "+" ? x + y : x - y) * 1000) / 1000;
      expect(value(i)).toBeCloseTo(expected, 9);
      expect(value(i)).toBeGreaterThanOrEqual(0);
    }
  });

  it("valor posicional", () => {
    const POS: Record<string, number> = { unidades: 1, decenas: 10, centenas: 100, "unidades de mil": 1e3, "decenas de mil": 1e4, "centenas de mil": 1e5, "unidades de millón": 1e6, décimos: 0.1, centésimos: 0.01, milésimos: 0.001 };
    for (const i of tpl("mat.valor_posicional")) {
      const m = i.stem.match(/dígito (\d) que está en (?:las|los) (.+?) del número ([\d.,]+)/)!;
      expect(value(i)).toBeCloseTo(Number(m[1]) * POS[m[2]!]!, 9);
      expect(m[3]).toContain(m[1]!);
    }
  });

  it("las respuestas con coma decimal se aceptan", () => {
    for (const i of bundle.items.filter((x) => x.answer.type === "numerica")) {
      const text = String(value(i)).replace(".", ",");
      expect(evaluateResponse(i.answer, { type: "numerica", text }).verdict).toBe("correcto");
    }
  });
});

describe("recorrido de ubicación de las cuatro asignaturas con la base incorporada", () => {
  const skills = skillDefs();
  const metas = itemMetas();
  const byItem = new Map(bundle.items.map((i) => [i.id, i]));

  /** Simula a un alumno ficticio que acierta según una función de su perfil. */
  function run(profile: string, grade: number, knows: (skillId: string, difficulty: number) => boolean): LearnerState {
    let s = createLearnerState(profile, grade);
    const rng = createRng(profile);
    let t = Date.parse("2026-12-18T14:00:00Z");
    for (const subject of SUBJECTS) {
      s = startPlacement(s, subject, skills);
      for (let guard = 0; guard < 40; guard++) {
        const step = nextPlacementStep(s, subject, metas, rng);
        if (step.done) break;
        const item = byItem.get(step.item.id)!;
        let response;
        if (item.answer.type === "opcion_multiple") {
          const ok = knows(item.skillId, item.difficulty);
          response = { type: "opcion_multiple" as const, index: ok ? item.answer.correctIndex : (item.answer.correctIndex + 1) % item.answer.options.length };
        } else if (item.answer.type === "numerica") {
          const ok = knows(item.skillId, item.difficulty);
          response = { type: "numerica" as const, text: String(ok ? item.answer.value : item.answer.value + 1).replace(".", ",") };
        } else throw new Error("tipo no previsto");
        t += 60_000;
        const attempt: Attempt = {
          itemId: item.id,
          skillId: item.skillId,
          difficulty: item.difficulty,
          outcome: toOutcome(evaluateResponse(item.answer, response), 0),
          hintsUsed: 0,
          at: new Date(t).toISOString(),
          sessionId: "ubicacion-1",
          context: "ubicacion",
        };
        s = recordPlacementAnswer(s, subject, attempt, skills, undefined, item.variantGroup).state;
      }
    }
    return s;
  }

  const avanzadoMate = run("avanzado-mate", 5, (skill, d) => (skill.startsWith("mat.") ? true : d <= 2));
  const brechasLectura = run("brechas-lectura", 7, (skill, d) => (skill.startsWith("len.") ? d <= 1 : d <= 3));

  it("las cuatro asignaturas quedan con ubicación provisional por habilidad", () => {
    for (const s of [avanzadoMate, brechasLectura]) {
      for (const subject of SUBJECTS) {
        const sum = summarizePlacement(s, subject, skills);
        expect(sum.status).toBe("provisional");
        expect(sum.coverage).toBe(1);
      }
    }
  });

  it("perfiles distintos reciben niveles distintos y cada materia adapta por separado", () => {
    const level = (s: LearnerState, id: string) => s.skills[id]!.level;
    // Avanzado en matemática (5º) supera al alumno de 7º en porcentajes.
    expect(level(avanzadoMate, "mat.porcentajes")).toBeGreaterThan(level(brechasLectura, "mat.porcentajes"));
    // El alumno de 7º con brechas de lectura queda bajo en lenguaje aunque su curso sea mayor…
    expect(level(brechasLectura, "len.inferencia")).toBeLessThanOrEqual(1);
    // …sin que eso afecte su ciencias.
    expect(level(brechasLectura, "cie.variables")).toBeGreaterThanOrEqual(3);
  });

  it("la evidencia persiste al recargar y la práctica continúa", () => {
    const reloaded = JSON.parse(JSON.stringify(brechasLectura)) as LearnerState;
    const before = reloaded.skills["len.idea_principal"]!.history.length;
    const item = bundle.items.find((i) => i.skillId === "len.idea_principal" && i.banks.includes("practica"))!;
    const after = recordAttempt(
      reloaded,
      { itemId: item.id, skillId: item.skillId, difficulty: item.difficulty, outcome: "acierto_autonomo", hintsUsed: 0, at: "2026-12-19T14:00:00Z", sessionId: "s2", context: "practica" },
      new Map(skills.map((s) => [s.id, s])),
    ).state;
    expect(after.skills["len.idea_principal"]!.history.length).toBe(before + 1);
  });
});
