import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { LIBRARY, TREE } from "../world/layout";

/**
 * Modelos originales de NEXORIA (Meshy, reimportados en Blender).
 * Sus texturas ya traen luz y sombra pintadas, así que se muestran sin
 * iluminación adicional (MeshBasicMaterial, sin tone mapping) para no
 * sobreiluminarlas. Proyectan sombra sobre el suelo.
 * Las caras laterales y traseras repiten la textura frontal: la cámara
 * se mantiene frontal (giro limitado) hasta tener UV y pintura completas.
 */

/**
 * Extensión de los modelos: `glb` por defecto. Para hospedajes que no sirven
 * .glb, `scripts/glb-a-json.mjs` genera glTF embebido con extensión .json y
 * se compila con VITE_MODEL_EXT=json (el cargador detecta el formato por contenido).
 */
const EXT = (import.meta.env.VITE_MODEL_EXT as string | undefined) ?? "glb";

export const MODEL_URLS = {
  arbol: `${import.meta.env.BASE_URL}models/Arbol.${EXT}`,
  biblioteca: `${import.meta.env.BASE_URL}models/Biblioteca.${EXT}`,
  sala: `${import.meta.env.BASE_URL}models/Sala.${EXT}`,
};

/** Clona la escena y convierte materiales con textura pintada en materiales sin luz. */
export function usePaintedModel(url: string, opts: { unlitTextured?: boolean; shadows?: boolean } = {}) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = opts.shadows ?? true;
      mesh.receiveShadow = false;
      const src = mesh.material as THREE.MeshStandardMaterial;
      if (opts.unlitTextured !== false && src.map) {
        mesh.material = new THREE.MeshBasicMaterial({ map: src.map, side: src.side, toneMapped: false });
      }
    });
    return root;
  }, [scene, opts.unlitTextured, opts.shadows]);
}

export function GreatTreeModel() {
  const tree = usePaintedModel(MODEL_URLS.arbol);
  return <primitive object={tree} position={[TREE.x, 0, TREE.z]} />;
}

export function LibraryModel() {
  const lib = usePaintedModel(MODEL_URLS.biblioteca);
  return <primitive object={lib} position={[LIBRARY.x, 0, LIBRARY.z]} scale={LIBRARY.scale} />;
}

useGLTF.preload(MODEL_URLS.arbol);
useGLTF.preload(MODEL_URLS.biblioteca);
