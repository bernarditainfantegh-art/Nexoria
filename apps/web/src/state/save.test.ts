import { DEFAULT_AVATAR } from "@nexoria/game-core";
import { describe, expect, it } from "vitest";
import { localSaveStore, newSave, parseSave } from "./save";

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("partida local", () => {
  it("guarda y recupera avatar y billetera tras recargar", () => {
    const store = localSaveStore(memoryStorage());
    const s = newSave("Brisa Faro 12", { ...DEFAULT_AVATAR, hairStyle: "trenzas" });
    s.avatarCreated = true;
    store.save(s);
    const back = store.load()!;
    expect(back.avatar.hairStyle).toBe("trenzas");
    expect(back.avatarCreated).toBe(true);
    expect(back.wallet.inventory["mochila-coral"]).toBe(1);
  });
  it("datos corruptos o manipulados no rompen la carga", () => {
    expect(parseSave("{no es json")).toBeUndefined();
    expect(parseSave(JSON.stringify({ schemaVersion: 9 }))).toBeUndefined();
    const s = newSave("x", DEFAULT_AVATAR);
    const tampered = parseSave(JSON.stringify({ ...s, avatar: { hairStyle: "<script>" }, settings: { textScale: 99 } }))!;
    expect(tampered.avatar.hairStyle).toBe(DEFAULT_AVATAR.hairStyle);
    expect(tampered.settings.textScale).toBe(1);
  });
  it("una partida antigua sin aprendizaje recibe un estado nuevo", () => {
    const s = newSave("x", DEFAULT_AVATAR) as Partial<ReturnType<typeof newSave>>;
    delete s.learner;
    delete s.missions;
    const back = parseSave(JSON.stringify(s))!;
    expect(back.learner.skills).toEqual({});
    expect(back.missions).toBe(0);
  });
});
