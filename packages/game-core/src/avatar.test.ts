import { describe, expect, it } from "vitest";
import { AVATAR_OPTIONS, DEFAULT_AVATAR, generateAlias, randomAvatar, sanitizeAvatar } from "./avatar.js";
import { createRng } from "./rng.js";

describe("avatar", () => {
  it("corrige valores desconocidos y conserva los válidos", () => {
    const a = sanitizeAvatar({ hairStyle: "trenzas", top: "inexistente", hack: "x" });
    expect(a.hairStyle).toBe("trenzas");
    expect(a.top).toBe(DEFAULT_AVATAR.top);
    expect(Object.keys(a)).not.toContain("hack");
    expect(sanitizeAvatar(null)).toEqual(DEFAULT_AVATAR);
  });
  it("el aleatorio siempre es válido y el alias no tiene datos reales", () => {
    const rng = createRng("a");
    for (let i = 0; i < 50; i++) {
      const a = randomAvatar(rng.next);
      expect(sanitizeAvatar(a)).toEqual(a);
    }
    expect(generateAlias(rng.next)).toMatch(/^\p{L}+ \p{L}+ \d{2}$/u);
  });
  it("las opciones tienen IDs únicos por categoría", () => {
    for (const list of Object.values(AVATAR_OPTIONS)) expect(new Set(list.map((o) => o.id)).size).toBe(list.length);
  });
});
