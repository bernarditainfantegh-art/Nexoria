/**
 * Configuración de la economía (sección 8). Valores iniciales de ejemplo, ajustables.
 * En producción vive en el servidor; cada cambio sube `version` y queda registrado
 * en los recibos que se emitan con ella.
 */

export type Currency = "monedas" | "cristales" | "materiales";
export const CURRENCIES: readonly Currency[] = ["monedas", "cristales", "materiales"];

/** Monedas para objetos, cristales para desbloqueos, materiales para construcción. XP va aparte. */
export type Amounts = Partial<Record<Currency | "xp", number>>;

export type RewardSourceType = "mision_academica" | "minijuego" | "aporte_colectivo" | "logro";

export interface EconomyConfig {
  version: string;
  /** Zona horaria para topes diarios (persistencia siempre en UTC). */
  timeZone: string;
  rewards: {
    mision_academica: Amounts;
    /** Monedas entre min y max según objetivos cumplidos con participación válida. */
    minijuego: { coinsMin: number; coinsMax: number; xp: number };
    aporte_colectivo: Amounts;
    logro: Amounts;
  };
  /**
   * Topes diarios por fuente (y por juego en minijuegos). Superado el tope la
   * acción sigue disponible y se registra, pero no suma más: así repetir acciones
   * triviales no es rentable. No hay castigo ni pérdida.
   */
  dailyCaps: Partial<Record<RewardSourceType, Amounts>>;
  /** Curva de XP: XP para pasar del nivel n al n+1 = base + step·(n−1). */
  levelCurve: { base: number; step: number };
}

export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = {
  version: "2026-12-18.1",
  timeZone: "America/Santiago",
  rewards: {
    mision_academica: { monedas: 20, cristales: 10, xp: 25 },
    minijuego: { coinsMin: 10, coinsMax: 30, xp: 15 },
    aporte_colectivo: { materiales: 15, xp: 10 },
    logro: { cristales: 5, xp: 20 },
  },
  dailyCaps: {
    minijuego: { monedas: 150, xp: 120 },
    mision_academica: { monedas: 200, cristales: 100 },
    aporte_colectivo: { materiales: 150 },
  },
  levelCurve: { base: 100, step: 50 },
};
