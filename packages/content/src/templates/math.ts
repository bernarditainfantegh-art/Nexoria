import { createRng, formatChileanNumber, type Difficulty, type Rng } from "@nexoria/game-core";
import { ORIGINAL_PROVENANCE, type ContentItem } from "../schema.js";

/**
 * Plantillas deterministas de Matemática (sección 7.2): parámetros acotados por
 * dificultad, soluciones calculadas y errores frecuentes asociados a respuestas
 * concretas. Se usa aritmética entera para evitar errores de coma flotante.
 */

export interface MathTemplate {
  id: string;
  skillId: string;
  gradeRange: [number, number];
  generate(rng: Rng, difficulty: Difficulty): Omit<ContentItem, "id" | "skillId" | "gradeRange" | "difficulty" | "banks" | "provenance" | "version" | "reviewStatus" | "pilot" | "accessibility" | "assets" | "seed" | "templateId">;
}

const fmt = (n: number) => formatChileanNumber(n, 4);
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

function misconceptions(entries: [number, string][], correct: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [v, id] of entries) if (Math.abs(v - correct) > 1e-9 && !(String(round4(v)) in out)) out[String(round4(v))] = id;
  return out;
}

const PLACE_NAMES = ["unidades", "decenas", "centenas", "unidades de mil", "decenas de mil", "centenas de mil", "unidades de millón"];
const DECIMAL_NAMES = ["décimos", "centésimos", "milésimos"];

export const placeValue: MathTemplate = {
  id: "tpl.mat.valor_posicional.v1",
  skillId: "mat.valor_posicional",
  gradeRange: [3, 6],
  generate(rng, d) {
    // d1: 3 cifras · d2: 4–5 · d3: 6–7 · d4: decimales (décimos/centésimos) · d5: milésimos
    if (d <= 3) {
      const digits = d === 1 ? 3 : d === 2 ? rng.int(4, 5) : rng.int(6, 7);
      const ds = Array.from({ length: digits }, (_, i) => (i === 0 ? rng.int(1, 9) : rng.int(0, 9)));
      let pos = rng.int(1, digits - 1); // posición desde la derecha (0 = unidades); evita unidades triviales
      if (ds[digits - 1 - pos] === 0) ds[digits - 1 - pos] = rng.int(1, 9);
      const digit = ds[digits - 1 - pos]!;
      const n = Number(ds.join(""));
      const value = digit * 10 ** pos;
      return {
        stem: `¿Cuánto vale el dígito ${digit} que está en las ${PLACE_NAMES[pos]} del número ${fmt(n)}?`,
        answer: { type: "numerica", value, misconceptions: misconceptions([[digit, "valor_absoluto"], [digit * 10 ** (digits - 1 - pos), "posicion_corrida"]], value) },
        explanation: `El ${digit} está en las ${PLACE_NAMES[pos]}, que valen ${fmt(10 ** pos)}. ${digit} × ${fmt(10 ** pos)} = ${fmt(value)}.`,
        hints: ["Escribe el número en una tabla de posiciones.", `Las ${PLACE_NAMES[pos]} valen ${fmt(10 ** pos)} cada una.`],
        variantGroup: `valor_posicional:${d}:${pos}`,
      };
    }
    const decimals = d === 4 ? 2 : 3;
    const whole = rng.int(1, 99);
    const decs = Array.from({ length: decimals }, () => rng.int(1, 9));
    const pos = rng.int(0, decimals - 1); // 0 = décimos
    const digit = decs[pos]!;
    const scaled = Number(`${whole}${decs.join("")}`); // número × 10^decimals
    const value = round4(digit / 10 ** (pos + 1));
    return {
      stem: `¿Cuánto vale el dígito ${digit} que está en los ${DECIMAL_NAMES[pos]} del número ${fmt(scaled / 10 ** decimals)}?`,
      answer: { type: "numerica", value, misconceptions: misconceptions([[digit, "valor_absoluto"], [digit * 10 ** (pos + 1), "posicion_corrida"]], value) },
      explanation: `Los ${DECIMAL_NAMES[pos]} valen ${fmt(1 / 10 ** (pos + 1))}. ${digit} × ${fmt(1 / 10 ** (pos + 1))} = ${fmt(value)}.`,
      hints: ["Después de la coma vienen décimos, centésimos y milésimos.", `Un ${DECIMAL_NAMES[pos]!.slice(0, -1)} es ${fmt(1 / 10 ** (pos + 1))}.`],
      variantGroup: `valor_posicional:${d}:${pos}`,
    };
  },
};

export const equivalentFractions: MathTemplate = {
  id: "tpl.mat.fracciones_equivalentes.v1",
  skillId: "mat.fracciones_equivalentes",
  gradeRange: [4, 7],
  generate(rng, d) {
    const maxDen = [0, 5, 8, 10, 12, 15][d]!;
    const den = rng.int(2, maxDen);
    const num = rng.int(1, den - 1);
    const k = rng.int(2, d <= 2 ? 4 : 9);
    if (d >= 4) {
      // Simplificar: dado (num·k)/(den·k), encontrar el numerador con denominador `den`.
      const bigNum = num * k;
      const bigDen = den * k;
      return {
        stem: `Simplifica: ${bigNum}/${bigDen} = ?/${den}. Escribe el numerador.`,
        answer: { type: "numerica", value: num, misconceptions: misconceptions([[bigNum - (bigDen - den), "suma_en_vez_de_multiplicar"], [bigNum, "solo_denominador"]], num) },
        explanation: `${bigDen} ÷ ${k} = ${den}, así que dividimos también el numerador: ${bigNum} ÷ ${k} = ${num}.`,
        hints: [`¿Por qué número se dividió ${bigDen} para llegar a ${den}?`, `Divide ${bigNum} por ese mismo número.`],
        variantGroup: `fracciones:simplificar:${den}`,
      };
    }
    const value = num * k;
    return {
      stem: `Completa la fracción equivalente: ${num}/${den} = ?/${den * k}. Escribe el numerador.`,
      answer: { type: "numerica", value, misconceptions: misconceptions([[num + (den * k - den), "suma_en_vez_de_multiplicar"], [num, "solo_denominador"]], value) },
      explanation: `${den} × ${k} = ${den * k}, así que multiplicamos también el numerador: ${num} × ${k} = ${value}.`,
      hints: [`¿Por qué número se multiplicó ${den} para llegar a ${den * k}?`, `Multiplica ${num} por ese mismo número.`],
      variantGroup: `fracciones:amplificar:${den}`,
    };
  },
};

export const decimalOps: MathTemplate = {
  id: "tpl.mat.decimales_operaciones.v1",
  skillId: "mat.decimales_operaciones",
  gradeRange: [5, 7],
  generate(rng, d) {
    // Se trabaja en milésimos enteros para exactitud.
    const scaleA = d <= 2 ? 10 : 100; // decimales del primer número
    const scaleB = d <= 1 ? 10 : d <= 3 ? 100 : 1000;
    const a = rng.int(d <= 2 ? 1 : 10, d <= 2 ? 99 : 999) * (1000 / scaleA);
    const b = rng.int(1, d <= 2 ? 99 : 999) * (1000 / scaleB);
    const subtract = d >= 3 && rng.next() < 0.5;
    const [x, y] = subtract && b > a ? [b, a] : [a, b];
    const resultMil = subtract ? x - y : x + y;
    const value = resultMil / 1000;
    // Error típico: operar las partes decimales como enteros sin alinear.
    const asIntegers = (n: number, scale: number) => [Math.trunc(n / 1000), Math.round(((n % 1000) / 1000) * scale)] as const;
    const [xi, xf] = asIntegers(x, x === a ? scaleA : scaleB);
    const [yi, yf] = asIntegers(y, y === a ? scaleA : scaleB);
    const wrongFrac = subtract ? Math.abs(xf - yf) : xf + yf;
    const wrong = Number(`${subtract ? xi - yi : xi + yi}.${wrongFrac}`);
    const op = subtract ? "−" : "+";
    return {
      stem: `Calcula: ${fmt(x / 1000)} ${op} ${fmt(y / 1000)}`,
      answer: { type: "numerica", value, misconceptions: Number.isFinite(wrong) ? misconceptions([[wrong, "suma_como_enteros"]], value) : {} },
      explanation: `Alineamos las comas y completamos con ceros: ${(x / 1000).toFixed(3).replace(".", ",")} ${op} ${(y / 1000).toFixed(3).replace(".", ",")} = ${value.toFixed(3).replace(".", ",")}, es decir ${fmt(value)}.`,
      hints: ["Escribe los números uno bajo el otro con las comas alineadas.", "Completa con ceros para que tengan la misma cantidad de decimales."],
      variantGroup: `decimales:${subtract ? "resta" : "suma"}:${d}`,
    };
  },
};

const PERCENTS: Record<Difficulty, number[]> = {
  1: [50, 10],
  2: [25, 50, 10, 20],
  3: [5, 20, 25, 75],
  4: [15, 30, 40, 75],
  5: [12.5, 35, 45, 60],
};

export const percentOf: MathTemplate = {
  id: "tpl.mat.porcentajes.v1",
  skillId: "mat.porcentajes",
  gradeRange: [6, 9],
  generate(rng, d) {
    const p = rng.pick(PERCENTS[d]);
    // Cantidades que dan resultados enteros: múltiplos de 100/mcd(p·10, 1000)·…
    const step = p === 12.5 ? 8 : 100 / gcd(p, 100);
    const base = step * rng.int(1, d <= 2 ? 10 : 40);
    const money = rng.next() < 0.5;
    const amount = money ? base * (d <= 2 ? 100 : 50) : base;
    const value = (amount * p) / 100;
    const ctx = money ? `$${fmt(amount)}` : `${fmt(amount)}`;
    return {
      stem: money
        ? `En la tienda de Isla Central hay un descuento del ${fmt(p)}% sobre un artículo de ${ctx}. ¿Cuántos pesos se descuentan?`
        : `¿Cuánto es el ${fmt(p)}% de ${ctx}?`,
      answer: { type: "numerica", value, misconceptions: misconceptions([[round4(amount / p), "divide_por_porcentaje"], [p, "confunde_porcentaje_con_cantidad"]], value) },
      explanation: `${fmt(p)}% = ${fmt(p)}/100. ${fmt(amount)} × ${fmt(p)} ÷ 100 = ${fmt(value)}.`,
      hints: ["Calcula primero el 10% (divide por 10).", `Combina porcentajes conocidos para llegar al ${fmt(p)}%.`],
      variantGroup: `porcentajes:${p}`,
    };
  },
};

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export const MATH_TEMPLATES: MathTemplate[] = [placeValue, equivalentFractions, decimalOps, percentOf];

/**
 * Genera `perDifficulty` ítems distintos por dificultad para una plantilla.
 * Mismo resultado en cada ejecución (semillas fijas). Se descartan enunciados repetidos.
 */
export function generateFromTemplate(tpl: MathTemplate, perDifficulty: number): ContentItem[] {
  const items: ContentItem[] = [];
  const stems = new Set<string>();
  for (const d of [1, 2, 3, 4, 5] as Difficulty[]) {
    let made = 0;
    for (let attempt = 0; made < perDifficulty && attempt < perDifficulty * 20; attempt++) {
      const seed = `${tpl.id}:${d}:${attempt}`;
      const body = tpl.generate(createRng(seed), d);
      if (stems.has(body.stem)) continue;
      stems.add(body.stem);
      items.push({
        ...body,
        id: `${tpl.skillId}.t${d}.${String(made + 1).padStart(2, "0")}`,
        skillId: tpl.skillId,
        gradeRange: tpl.gradeRange,
        difficulty: d,
        // Primer ítem de cada nivel al banco diagnóstico; el resto a práctica y repaso.
        banks: made === 0 ? ["diagnostico"] : ["practica", "repaso"],
        seed,
        templateId: tpl.id,
        provenance: { ...ORIGINAL_PROVENANCE, notes: "Generado por plantilla determinista; solución calculada y probada." },
        version: 1,
        reviewStatus: "borrador",
        pilot: true,
        accessibility: { readAloud: true },
        assets: [],
      });
      made++;
    }
  }
  return items;
}
