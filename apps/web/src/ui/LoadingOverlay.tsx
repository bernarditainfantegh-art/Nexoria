import { useProgress } from "@react-three/drei";

/** Progreso real de carga de modelos y texturas (no un temporizador). */
export function LoadingOverlay({ label }: { label: string }) {
  const { progress, active } = useProgress();
  if (!active && progress >= 100) return null;
  return (
    <div className="loading-overlay" role="status">
      <p>{label} {Math.round(progress)} %</p>
      <span className="loading-bar"><span style={{ width: `${progress}%` }} /></span>
    </div>
  );
}
