import { describe, expect, it } from "vitest";
import { DEFAULT_ECONOMY_CONFIG } from "./config.js";
import { InMemoryWalletStore, runWalletTransaction } from "./store.js";
import {
  adminAdjust,
  createWallet,
  equip,
  grantReward,
  levelForXp,
  purchase,
  rewardAmounts,
  xpToReachLevel,
  type CatalogItem,
  type Wallet,
} from "./wallet.js";

const CATALOG: CatalogItem[] = [
  { id: "polera-ola", name: "Polera Ola", slot: "torso", starter: true },
  { id: "gorro-coral", name: "Gorro Coral", slot: "cabeza", price: { currency: "monedas", amount: 40 } },
  { id: "capa-lavanda", name: "Capa Lavanda", slot: "accesorio", price: { currency: "cristales", amount: 20 }, minLevel: 3 },
  { id: "maceta", name: "Maceta", slot: "mueble", price: { currency: "monedas", amount: 5 }, stackable: true },
];
const AT = "2026-12-18T15:00:00Z";

function rich(): Wallet {
  return grantReward(createWallet("p1", CATALOG), "m1", { type: "mision_academica", missionId: "m1" }, AT).wallet;
}

describe("economía", () => {
  it("entrega cosméticos gratuitos desde el inicio", () => {
    const w = createWallet("p1", CATALOG);
    expect(w.inventory["polera-ola"]).toBe(1);
    expect(equip(w, "polera-ola", CATALOG).ok).toBe(true);
  });

  it("valores de ejemplo: misión 20 monedas y 10 cristales; minijuego 10–30", () => {
    expect(rewardAmounts({ type: "mision_academica", missionId: "x" })).toMatchObject({ monedas: 20, cristales: 10 });
    const mg = (met: number) =>
      rewardAmounts({ type: "minijuego", gameId: "g", objectivesMet: met, objectivesTotal: 3, validParticipation: true }).monedas;
    expect(mg(0)).toBe(10);
    expect(mg(3)).toBe(30);
    expect(rewardAmounts({ type: "aporte_colectivo", projectId: "puente" }).materiales).toBe(15);
  });

  it("acredita una recompensa una sola vez (idempotente)", () => {
    const w0 = createWallet("p1", CATALOG);
    const r1 = grantReward(w0, "minijuego:sesion-1", { type: "minijuego", gameId: "g", objectivesMet: 3, objectivesTotal: 3, validParticipation: true }, AT);
    if (!r1.ok) throw new Error();
    const r2 = grantReward(r1.wallet, "minijuego:sesion-1", { type: "minijuego", gameId: "g", objectivesMet: 3, objectivesTotal: 3, validParticipation: true }, AT);
    if (!r2.ok) throw new Error();
    expect(r2.duplicate).toBe(true);
    expect(r2.wallet.balances.monedas).toBe(30);
    expect(r2.wallet.ledger).toHaveLength(1);
  });

  it("una partida abandonada no paga (no es rentable abandonar y reiniciar)", () => {
    const r = grantReward(createWallet("p1", CATALOG), "x", { type: "minijuego", gameId: "g", objectivesMet: 3, objectivesTotal: 3, validParticipation: false }, AT);
    expect(r.ok).toBe(false);
  });

  it("aplica el tope diario por juego y lo informa en el recibo", () => {
    let w = createWallet("p1", CATALOG);
    for (let i = 0; i < 7; i++) {
      const r = grantReward(w, `s${i}`, { type: "minijuego", gameId: "g", objectivesMet: 3, objectivesTotal: 3, validParticipation: true }, AT);
      if (!r.ok) throw new Error();
      w = r.wallet;
    }
    expect(w.balances.monedas).toBe(150);
    expect(w.ledger.at(-1)!.cappedOut?.monedas).toBe(30);
    // Otro juego tiene su propio tope; al día siguiente (hora de Chile) se reinicia.
    const other = grantReward(w, "o1", { type: "minijuego", gameId: "h", objectivesMet: 1, objectivesTotal: 1, validParticipation: true }, AT);
    expect(other.ok && other.receipt.applied.monedas).toBe(30);
    const tomorrow = grantReward(w, "t1", { type: "minijuego", gameId: "g", objectivesMet: 1, objectivesTotal: 1, validParticipation: true }, "2026-12-19T12:00:00Z");
    expect(tomorrow.ok && tomorrow.receipt.applied.monedas).toBe(30);
  });

  it("compra con saldo suficiente y rechaza saldo insuficiente sin cambiar nada", () => {
    const w = rich(); // 20 monedas
    const fail = purchase(w, "c1", "gorro-coral", CATALOG, AT);
    expect(fail).toMatchObject({ ok: false, error: "saldo_insuficiente" });
    expect(fail.wallet).toBe(w);

    const w2 = grantReward(w, "m2", { type: "mision_academica", missionId: "m2" }, AT).wallet; // 40
    const ok = purchase(w2, "c2", "gorro-coral", CATALOG, AT);
    if (!ok.ok) throw new Error(ok.error);
    expect(ok.wallet.balances.monedas).toBe(0);
    expect(ok.wallet.inventory["gorro-coral"]).toBe(1);
    // Repetir la misma compra no cobra dos veces.
    const again = purchase(ok.wallet, "c2", "gorro-coral", CATALOG, AT);
    expect(again.ok && again.duplicate).toBe(true);
    expect(again.wallet.balances.monedas).toBe(0);
    // Una compra nueva del mismo objeto no apilable se rechaza.
    expect(purchase(again.wallet, "c3", "gorro-coral", CATALOG, AT)).toMatchObject({ ok: false, error: "ya_lo_tienes" });
    // Equipar y conservar tras recargar.
    const eq = equip(ok.wallet, "gorro-coral", CATALOG);
    if (!eq.ok) throw new Error();
    const reloaded = JSON.parse(JSON.stringify(eq.wallet)) as Wallet;
    expect(reloaded.equipped.cabeza).toBe("gorro-coral");
  });

  it("respeta el nivel mínimo y no permite equipar lo que no se tiene", () => {
    const w = grantReward(rich(), "m2", { type: "mision_academica", missionId: "m2" }, AT).wallet;
    expect(purchase(w, "c1", "capa-lavanda", CATALOG, AT)).toMatchObject({ ok: false, error: "nivel_insuficiente" });
    expect(equip(w, "capa-lavanda", CATALOG)).toMatchObject({ ok: false, error: "no_lo_tienes" });
  });

  it("curva de niveles: 100, 150, 200… XP por nivel", () => {
    expect(xpToReachLevel(2)).toBe(100);
    expect(xpToReachLevel(3)).toBe(250);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(249)).toBe(2);
    expect(levelForXp(250)).toBe(3);
  });

  it("los ajustes de administración nunca dejan saldo negativo", () => {
    expect(adminAdjust(createWallet("p1", CATALOG), "a1", { monedas: -1 }, "corrección", AT)).toMatchObject({ ok: false });
  });

  it("dos reclamos simultáneos del mismo premio acreditan una sola vez", async () => {
    const store = new InMemoryWalletStore();
    const req = { type: "mision_academica" as const, missionId: "m1" };
    const claim = () =>
      runWalletTransaction(store, "p1", () => createWallet("p1", CATALOG), (w) => {
        const r = grantReward(w, "mision:m1:p1", req, AT, DEFAULT_ECONOMY_CONFIG);
        if (!r.ok) throw new Error(r.error);
        return r;
      });
    const results = await Promise.all([claim(), claim(), claim()]);
    const final = await store.load("p1");
    expect(final!.balances.monedas).toBe(20);
    expect(final!.ledger).toHaveLength(1);
    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
  });
});
