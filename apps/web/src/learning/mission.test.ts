import { createLearnerState, createWallet, grantReward, SUBJECTS, type LearnerState, type Response } from "@nexoria/game-core";
import { describe, expect, it } from "vitest";
import { answerChallenge, CHALLENGES_PER_MISSION, nextChallenge, type Challenge } from "./mission";

function correct(ch: Challenge): Response {
  const a = ch.item.answer;
  if (a.type === "opcion_multiple") return { type: "opcion_multiple", index: a.correctIndex };
  if (a.type === "numerica") return { type: "numerica", text: String(a.value).replace(".", ",") };
  throw new Error("tipo no previsto");
}
function wrong(ch: Challenge): Response {
  const a = ch.item.answer;
  if (a.type === "opcion_multiple") return { type: "opcion_multiple", index: (a.correctIndex + 1) % a.options.length };
  if (a.type === "numerica") return { type: "numerica", text: String(a.value + 1).replace(".", ",") };
  throw new Error("tipo no previsto");
}

describe("misión de la biblioteca", () => {
  it("cada materia entrega desafíos de su asignatura con el contenido incorporado", () => {
    for (const subject of SUBJECTS) {
      const r = nextChallenge(createLearnerState("p", 6), subject, "s", "2026-12-19T15:00:00Z");
      expect(r.challenge).toBeDefined();
      expect(r.challenge!.item.skillId.startsWith(subject.slice(0, 3))).toBe(true);
      expect(r.challenge!.mode).toBe("ubicacion");
    }
  });

  it("un reintento tras error cuenta como acierto con ayuda y la pista también", () => {
    let l: LearnerState = createLearnerState("p", 6);
    const r = nextChallenge(l, "matematica", "s", "2026-12-19T15:00:00Z");
    l = r.learner;
    const ch = r.challenge!;
    const first = answerChallenge(l, "matematica", ch, wrong(ch), 0, false, "2026-12-19T15:01:00Z", "m1");
    expect(first.outcome).toBe("error");
    const retry = answerChallenge(first.learner, "matematica", ch, correct(ch), 0, true, "2026-12-19T15:02:00Z", "m1");
    expect(retry.outcome).toBe("acierto_con_ayuda");
    const hinted = answerChallenge(l, "matematica", ch, correct(ch), 1, false, "2026-12-19T15:01:00Z", "m1");
    expect(hinted.outcome).toBe("acierto_con_ayuda");
  });

  it("una respuesta ilegible no se registra como error", () => {
    const r = nextChallenge(createLearnerState("p", 6), "matematica", "s", "2026-12-19T15:00:00Z");
    const ch = r.challenge!;
    const res = answerChallenge(r.learner, "matematica", ch, { type: "numerica", text: "hola" } as Response, 0, false, "2026-12-19T15:01:00Z", "m1");
    expect(res.verdict === "no_calificable" || ch.item.answer.type !== "numerica").toBe(true);
    if (ch.item.answer.type === "numerica") expect(res.learner).toBe(r.learner);
  });

  it("una misión completa paga una sola vez y el nivel es individual por materia", () => {
    let l: LearnerState = createLearnerState("p", 6);
    for (let i = 0; i < CHALLENGES_PER_MISSION; i++) {
      const r = nextChallenge(l, "ciencias", `m1:${i}`, "2026-12-19T15:00:00Z");
      const res = answerChallenge(r.learner, "ciencias", r.challenge!, correct(r.challenge!), 0, false, `2026-12-19T15:0${i}:00Z`, "m1");
      l = res.learner;
    }
    expect(Object.keys(l.skills).every((id) => id.startsWith("cie."))).toBe(true);
    const w0 = createWallet("p", []);
    const a = grantReward(w0, "biblioteca:m1", { type: "mision_academica", missionId: "m1" }, "2026-12-19T15:10:00Z");
    const b = grantReward(a.wallet, "biblioteca:m1", { type: "mision_academica", missionId: "m1" }, "2026-12-19T15:11:00Z");
    expect(b.ok && b.duplicate).toBe(true);
    expect(b.wallet.balances.monedas).toBe(20);
    expect(b.wallet.balances.cristales).toBe(10);
  });
});
