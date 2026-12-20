import { DEFAULT_AVATAR, generateAlias, type AvatarConfig } from "@nexoria/game-core";
import { useEffect, useMemo, useState } from "react";
import { localSaveStore, newSave, type SaveData, type Settings } from "./state/save";
import { AvatarCreator } from "./ui/AvatarCreator";
import { TitleScreen } from "./ui/TitleScreen";
import { LibraryScreen } from "./ui/LibraryScreen";
import { hasWebGL } from "./ui/webgl";
import { WorldScreen } from "./ui/WorldScreen";
import { LIBRARY_EXIT } from "./world/layout";

type Screen = "inicio" | "avatar" | "mundo" | "biblioteca";

export function App() {
  const store = useMemo(() => localSaveStore(window.localStorage), []);
  const prefersReduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [save, setSave] = useState<SaveData | undefined>(() => store.load());
  // Solo en desarrollo: #dev=biblioteca o #dev=plaza-biblioteca abren esas vistas directo (capturas y pruebas).
  const devParams = import.meta.env.DEV ? new URLSearchParams(window.location.hash.slice(1)) : null;
  const devJump = devParams?.get("dev") ?? null;
  const devStart =
    devParams?.has("x") && devParams.has("z")
      ? { x: Number(devParams.get("x")), z: Number(devParams.get("z")), facing: Number(devParams.get("f") ?? 0) }
      : undefined;
  const [screen, setScreen] = useState<Screen>(() =>
    devJump === "biblioteca" ? "biblioteca" : devJump === "plaza-biblioteca" || devJump === "plaza" ? "mundo" : "inicio",
  );
  const webgl = useMemo(hasWebGL, []);
  /** Al salir de la biblioteca se vuelve al camino, fuera de la zona de entrada. */
  const [fromLibrary, setFromLibrary] = useState(devJump === "plaza-biblioteca");

  const settings: Settings = save?.settings ?? { reducedMotion: prefersReduced, textScale: 1, quality: "alta" };
  useEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(settings.textScale));
  }, [settings.textScale]);

  const persist = (next: SaveData) => {
    setSave(next);
    store.save(next);
  };
  /** Actualización parcial basada en el último estado (varias en el mismo instante no se pisan). */
  const patch = (p: Partial<SaveData>) =>
    setSave((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...p };
      store.save(next);
      return next;
    });

  if (!webgl) {
    return (
      <div className="screen fallback">
        <h1 className="logo small">NEXORIA</h1>
        <p>Este navegador o equipo no permite gráficos 3D (WebGL). Prueba con un navegador actualizado o activa la aceleración por hardware.</p>
        <p>Pronto habrá una versión con menús 2D para estos equipos.</p>
      </div>
    );
  }

  if (screen === "avatar" || (screen === "mundo" && !save?.avatarCreated)) {
    const draft = save ?? newSave(generateAlias(Math.random), DEFAULT_AVATAR, prefersReduced);
    return (
      <AvatarCreator
        initial={draft.avatar}
        alias={draft.alias}
        firstTime={!draft.avatarCreated}
        reducedMotion={settings.reducedMotion}
        onSave={(avatar: AvatarConfig, alias: string) => {
          persist({ ...draft, avatar, alias, avatarCreated: true });
          setScreen("mundo");
        }}
        onBack={() => setScreen(save?.avatarCreated ? "mundo" : "inicio")}
      />
    );
  }

  if (screen === "biblioteca" && save) {
    return (
      <LibraryScreen
        avatar={save.avatar}
        learner={save.learner}
        wallet={save.wallet}
        missions={save.missions}
        reducedMotion={save.settings.reducedMotion}
        onUpdate={patch}
        onExit={() => {
          setFromLibrary(true);
          setScreen("mundo");
        }}
      />
    );
  }

  if (screen === "mundo" && save) {
    return (
      <WorldScreen
        start={fromLibrary ? LIBRARY_EXIT : devStart}
        onEnterLibrary={() => setScreen("biblioteca")}
        avatar={save.avatar}
        alias={save.alias}
        wallet={save.wallet}
        settings={save.settings}
        onEditAvatar={() => setScreen("avatar")}
        onSettings={(s) => persist({ ...save, settings: s })}
        onExit={() => {
          setFromLibrary(false);
          setScreen("inicio");
        }}
      />
    );
  }

  return (
    <TitleScreen
      onPlay={() => setScreen(save?.avatarCreated ? "mundo" : "avatar")}
      {...(save ? { avatar: save.avatar } : {})}
      reducedMotion={settings.reducedMotion}
      hasSave={!!save?.avatarCreated}
    />
  );
}
