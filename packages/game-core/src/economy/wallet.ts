import { CURRENCIES, DEFAULT_ECONOMY_CONFIG, type Amounts, type Currency, type EconomyConfig, type RewardSourceType } from "./config.js";

/**
 * Billetera, inventario y libro de transacciones de un perfil.
 *
 * Reglas:
 *  - Cada operación lleva un `txId` (clave de idempotencia). Repetirla devuelve el
 *    mismo recibo y no cambia nada: no hay reclamación doble.
 *  - Las operaciones son atómicas: se valida todo antes de cambiar el estado y, si
 *    algo falla, el estado queda intacto.
 *  - Funciones puras: el servidor (no el cliente) las ejecuta y persiste el resultado.
 */

export type Slot = "cabeza" | "pelo" | "torso" | "piernas" | "pies" | "accesorio" | "mascota" | "mueble";

export interface CatalogItem {
  id: string;
  name: string;
  slot: Slot;
  /** Precio transparente; ausente = no se vende (gratis inicial o desbloqueo). */
  price?: { currency: Currency; amount: number };
  /** Objeto cosmético gratuito que todo perfil recibe desde el inicio. */
  starter?: boolean;
  /** Muebles y materiales pueden acumularse; la ropa no. */
  stackable?: boolean;
  /** Nivel mínimo de jugador para comprarlo (progresión, nunca pago real). */
  minLevel?: number;
  /** Pieza provisional pendiente de arte final. */
  provisional?: boolean;
}

export type TxKind = "recompensa" | "compra" | "ajuste_admin";

export interface Receipt {
  txId: string;
  kind: TxKind;
  at: string;
  configVersion: string;
  /** Cambios efectivamente aplicados (positivos o negativos). */
  applied: Amounts;
  /** Lo que no se sumó por tope diario (informativo y transparente). */
  cappedOut?: Amounts;
  itemsGranted?: string[];
  source?: RewardSourceType;
  detail?: string;
  levelBefore: number;
  levelAfter: number;
}

export interface Wallet {
  schemaVersion: 1;
  profileId: string;
  /** Contador de versión para concurrencia optimista en el almacenamiento. */
  version: number;
  balances: Record<Currency, number>;
  xp: number;
  inventory: Record<string, number>;
  equipped: Partial<Record<Slot, string>>;
  ledger: Receipt[];
  /** Ganado por día local y fuente: "2026-12-18|minijuego:corrientes-del-cielo". */
  dailyEarned: Record<string, Amounts>;
}

export type TxResult =
  | { ok: true; wallet: Wallet; receipt: Receipt; duplicate: boolean }
  | { ok: false; wallet: Wallet; error: TxError };

export type TxError =
  | "saldo_insuficiente"
  | "articulo_inexistente"
  | "no_se_vende"
  | "ya_lo_tienes"
  | "nivel_insuficiente"
  | "no_lo_tienes"
  | "monto_invalido"
  | "participacion_no_valida";

// ---------------------------------------------------------------- niveles

export function xpToReachLevel(level: number, cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  let total = 0;
  for (let n = 1; n < level; n++) total += cfg.levelCurve.base + cfg.levelCurve.step * (n - 1);
  return total;
}

export function levelForXp(xp: number, cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  let level = 1;
  while (xpToReachLevel(level + 1, cfg) <= xp) level++;
  return level;
}

// ---------------------------------------------------------------- creación

export function createWallet(profileId: string, catalog: readonly CatalogItem[]): Wallet {
  const inventory: Record<string, number> = {};
  for (const it of catalog) if (it.starter) inventory[it.id] = 1;
  return {
    schemaVersion: 1,
    profileId,
    version: 0,
    balances: { monedas: 0, cristales: 0, materiales: 0 },
    xp: 0,
    inventory,
    equipped: {},
    ledger: [],
    dailyEarned: {},
  };
}

function findReceipt(w: Wallet, txId: string): Receipt | undefined {
  return w.ledger.find((r) => r.txId === txId);
}

export function localDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

// ---------------------------------------------------------------- recompensas

export type RewardRequest =
  | { type: "mision_academica"; missionId: string }
  | {
      type: "minijuego";
      gameId: string;
      /** Objetivos cumplidos / totales, validados por las reglas del juego. */
      objectivesMet: number;
      objectivesTotal: number;
      /** Partida terminada de forma válida (no abandonada, no inválida). */
      validParticipation: boolean;
    }
  | { type: "aporte_colectivo"; projectId: string }
  | { type: "logro"; achievementId: string };

export function rewardAmounts(req: RewardRequest, cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG): Amounts {
  switch (req.type) {
    case "mision_academica":
      return { ...cfg.rewards.mision_academica };
    case "aporte_colectivo":
      return { ...cfg.rewards.aporte_colectivo };
    case "logro":
      return { ...cfg.rewards.logro };
    case "minijuego": {
      const { coinsMin, coinsMax, xp } = cfg.rewards.minijuego;
      if (!req.validParticipation || req.objectivesTotal <= 0) return {};
      const frac = Math.max(0, Math.min(1, req.objectivesMet / req.objectivesTotal));
      return { monedas: coinsMin + Math.round((coinsMax - coinsMin) * frac), xp };
    }
  }
}

function capKey(req: RewardRequest): string {
  return req.type === "minijuego" ? `minijuego:${req.gameId}` : req.type;
}

/**
 * Acredita una recompensa una sola vez. `txId` debe derivarse de algo único e
 * inmutable (p. ej. `minijuego:<sessionId>` o `mision:<missionId>:<perfil>`).
 */
export function grantReward(
  wallet: Wallet,
  txId: string,
  req: RewardRequest,
  at: string,
  cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG,
): TxResult {
  const prev = findReceipt(wallet, txId);
  if (prev) return { ok: true, wallet, receipt: prev, duplicate: true };
  if (req.type === "minijuego" && !req.validParticipation) {
    return { ok: false, wallet, error: "participacion_no_valida" };
  }

  const base = rewardAmounts(req, cfg);
  const dayKey = `${localDay(at, cfg.timeZone)}|${capKey(req)}`;
  const earned = wallet.dailyEarned[dayKey] ?? {};
  const cap = cfg.dailyCaps[req.type] ?? {};
  const applied: Amounts = {};
  const cappedOut: Amounts = {};
  for (const k of [...CURRENCIES, "xp"] as const) {
    const want = base[k] ?? 0;
    if (want <= 0) continue;
    const limit = cap[k];
    const room = limit === undefined ? want : Math.max(0, limit - (earned[k] ?? 0));
    const give = Math.min(want, room);
    if (give > 0) applied[k] = give;
    if (give < want) cappedOut[k] = want - give;
  }

  const next = structuredClone(wallet);
  const levelBefore = levelForXp(next.xp, cfg);
  for (const c of CURRENCIES) next.balances[c] += applied[c] ?? 0;
  next.xp += applied.xp ?? 0;
  const newEarned: Amounts = { ...earned };
  for (const [k, v] of Object.entries(applied) as [keyof Amounts, number][]) newEarned[k] = (newEarned[k] ?? 0) + v;
  next.dailyEarned[dayKey] = newEarned;

  const receipt: Receipt = {
    txId,
    kind: "recompensa",
    at,
    configVersion: cfg.version,
    applied,
    source: req.type,
    detail: capKey(req),
    levelBefore,
    levelAfter: levelForXp(next.xp, cfg),
  };
  if (Object.keys(cappedOut).length > 0) receipt.cappedOut = cappedOut;
  next.ledger.push(receipt);
  next.version += 1;
  return { ok: true, wallet: next, receipt, duplicate: false };
}

// ---------------------------------------------------------------- tienda

export function purchase(
  wallet: Wallet,
  txId: string,
  itemId: string,
  catalog: readonly CatalogItem[],
  at: string,
  cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG,
): TxResult {
  const prev = findReceipt(wallet, txId);
  if (prev) return { ok: true, wallet, receipt: prev, duplicate: true };
  const item = catalog.find((c) => c.id === itemId);
  if (!item) return { ok: false, wallet, error: "articulo_inexistente" };
  if (!item.price) return { ok: false, wallet, error: "no_se_vende" };
  if (item.price.amount <= 0 || !Number.isInteger(item.price.amount)) return { ok: false, wallet, error: "monto_invalido" };
  if (!item.stackable && (wallet.inventory[item.id] ?? 0) > 0) return { ok: false, wallet, error: "ya_lo_tienes" };
  const level = levelForXp(wallet.xp, cfg);
  if (item.minLevel !== undefined && level < item.minLevel) return { ok: false, wallet, error: "nivel_insuficiente" };
  if (wallet.balances[item.price.currency] < item.price.amount) return { ok: false, wallet, error: "saldo_insuficiente" };

  const next = structuredClone(wallet);
  next.balances[item.price.currency] -= item.price.amount;
  next.inventory[item.id] = (next.inventory[item.id] ?? 0) + 1;
  const receipt: Receipt = {
    txId,
    kind: "compra",
    at,
    configVersion: cfg.version,
    applied: { [item.price.currency]: -item.price.amount },
    itemsGranted: [item.id],
    detail: item.id,
    levelBefore: level,
    levelAfter: level,
  };
  next.ledger.push(receipt);
  next.version += 1;
  return { ok: true, wallet: next, receipt, duplicate: false };
}

/** Equipar no es una transacción económica; solo exige tener el objeto. */
export function equip(
  wallet: Wallet,
  itemId: string,
  catalog: readonly CatalogItem[],
): { ok: true; wallet: Wallet } | { ok: false; wallet: Wallet; error: TxError } {
  const item = catalog.find((c) => c.id === itemId);
  if (!item) return { ok: false, wallet, error: "articulo_inexistente" };
  if ((wallet.inventory[itemId] ?? 0) <= 0) return { ok: false, wallet, error: "no_lo_tienes" };
  const next = structuredClone(wallet);
  next.equipped[item.slot] = itemId;
  next.version += 1;
  return { ok: true, wallet: next };
}

export function unequip(wallet: Wallet, slot: Slot): Wallet {
  if (!wallet.equipped[slot]) return wallet;
  const next = structuredClone(wallet);
  delete next.equipped[slot];
  next.version += 1;
  return next;
}

/** Ajuste administrativo auditado (corrección de soporte). Nunca deja saldos negativos. */
export function adminAdjust(
  wallet: Wallet,
  txId: string,
  delta: Amounts,
  reason: string,
  at: string,
  cfg: EconomyConfig = DEFAULT_ECONOMY_CONFIG,
): TxResult {
  const prev = findReceipt(wallet, txId);
  if (prev) return { ok: true, wallet, receipt: prev, duplicate: true };
  for (const c of CURRENCIES) if (wallet.balances[c] + (delta[c] ?? 0) < 0) return { ok: false, wallet, error: "saldo_insuficiente" };
  if (wallet.xp + (delta.xp ?? 0) < 0) return { ok: false, wallet, error: "monto_invalido" };
  const next = structuredClone(wallet);
  const levelBefore = levelForXp(next.xp, cfg);
  for (const c of CURRENCIES) next.balances[c] += delta[c] ?? 0;
  next.xp += delta.xp ?? 0;
  const receipt: Receipt = {
    txId,
    kind: "ajuste_admin",
    at,
    configVersion: cfg.version,
    applied: { ...delta },
    detail: reason,
    levelBefore,
    levelAfter: levelForXp(next.xp, cfg),
  };
  next.ledger.push(receipt);
  next.version += 1;
  return { ok: true, wallet: next, receipt, duplicate: false };
}
