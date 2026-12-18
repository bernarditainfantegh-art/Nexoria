import type { MasteryState } from "./types.js";

/**
 * Reglas adaptativas configurables (sección 7.4).
 * Son propuestas de diseño sujetas a pilotaje pedagógico, no garantías científicas.
 */
export interface AdaptiveConfig {
  version: string;
  promotion: {
    /** Respuestas válidas a ítems distintos del nivel actual necesarias para subir. */
    minDistinctValid: number;
    /** De ellas, cuántas deben ser aciertos autónomos. */
    minAutonomousCorrect: number;
    /** Dominio mínimo que deben tener los prerrequisitos con evidencia para subir. */
    prerequisiteMinMastery: MasteryState;
  };
  gap: {
    /** Ventana de intentos recientes del nivel actual que se revisa. */
    window: number;
    /** Errores conceptuales distintos que levantan la señal de brecha (mantener nivel). */
    distinctErrorsToFlag: number;
    /** Errores conceptuales distintos que bajan un escalón. */
    distinctErrorsToStepDown: number;
  };
  consolidation: {
    window: number;
    minAutonomousCorrect: number;
    minSessions: number;
  };
  /** Días entre repasos tras práctica exitosa. */
  reviewIntervalsDays: number[];
  /** Máximo de repasos pendientes que se ofrecen al regresar (recuperación suave). */
  maxReviewsOnReturn: number;
  /** Tamaño del historial de intentos válidos que se guarda por habilidad. */
  historyLimit: number;
  /** Cuántos ítems recientes no se repiten. */
  recentItemsLimit: number;
  placement: {
    minItemsPerSubject: number;
    maxItemsPerSubject: number;
    /** Ampliación cuando falta evidencia. */
    extendedMaxItemsPerSubject: number;
    /** Intentos mínimos por habilidad antes de darla por ubicada. */
    minAttemptsPerSkill: number;
    /** Errores seguidos en el mismo nivel que hacen bajar un escalón. */
    consecutiveFailsToStepDown: number;
  };
  /** Pistas que se toleran para considerar un acierto como autónomo. */
  maxHintsForAutonomous: number;
}

export const DEFAULT_ADAPTIVE_CONFIG: AdaptiveConfig = {
  version: "2026-12-18.1",
  promotion: {
    minDistinctValid: 5,
    minAutonomousCorrect: 4,
    prerequisiteMinMastery: "practica",
  },
  gap: {
    window: 6,
    distinctErrorsToFlag: 2,
    distinctErrorsToStepDown: 3,
  },
  consolidation: {
    window: 10,
    minAutonomousCorrect: 8,
    minSessions: 2,
  },
  reviewIntervalsDays: [1, 3, 7, 14],
  maxReviewsOnReturn: 3,
  historyLimit: 40,
  recentItemsLimit: 20,
  placement: {
    minItemsPerSubject: 8,
    maxItemsPerSubject: 12,
    extendedMaxItemsPerSubject: 16,
    minAttemptsPerSkill: 2,
    consecutiveFailsToStepDown: 2,
  },
  maxHintsForAutonomous: 0,
};
