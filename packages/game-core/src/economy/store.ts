import type { Wallet } from "./wallet.js";

/**
 * Interfaz de almacenamiento reemplazable (memoria/localStorage en la demo,
 * PostgreSQL en producción). `save` usa concurrencia optimista: falla si la
 * versión guardada cambió desde la lectura, y la transacción se reintenta.
 */
export interface WalletStore {
  load(profileId: string): Promise<Wallet | undefined>;
  /** Guarda si la versión persistida es `expectedVersion`; si no, devuelve false. */
  save(wallet: Wallet, expectedVersion: number): Promise<boolean>;
}

export class InMemoryWalletStore implements WalletStore {
  private readonly data = new Map<string, string>();

  async load(profileId: string): Promise<Wallet | undefined> {
    const raw = this.data.get(profileId);
    return raw === undefined ? undefined : (JSON.parse(raw) as Wallet);
  }

  async save(wallet: Wallet, expectedVersion: number): Promise<boolean> {
    const raw = this.data.get(wallet.profileId);
    const current = raw === undefined ? undefined : (JSON.parse(raw) as Wallet);
    const currentVersion = current?.version ?? -1;
    if (currentVersion !== expectedVersion) return false;
    this.data.set(wallet.profileId, JSON.stringify(wallet));
    return true;
  }
}

export class ConcurrencyError extends Error {}

/**
 * Ejecuta una operación sobre la billetera de forma atómica: lee, aplica la
 * función pura y guarda con control de versión; si otro proceso escribió antes,
 * reintenta con el estado nuevo (donde la idempotencia evita duplicar premios).
 */
export async function runWalletTransaction<R extends { wallet: Wallet }>(
  store: WalletStore,
  profileId: string,
  create: () => Wallet,
  op: (w: Wallet) => R,
  maxRetries = 5,
): Promise<R> {
  for (let i = 0; i <= maxRetries; i++) {
    const loaded = await store.load(profileId);
    const current = loaded ?? create();
    const expected = loaded ? loaded.version : -1;
    const result = op(current);
    if (result.wallet === current && loaded) return result; // sin cambios (duplicado o rechazo)
    if (await store.save(result.wallet, expected)) return result;
  }
  throw new ConcurrencyError(`No se pudo guardar la billetera de ${profileId} tras ${maxRetries + 1} intentos`);
}
