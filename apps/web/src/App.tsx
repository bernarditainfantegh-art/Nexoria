import { DEFAULT_AVATAR, generateAlias, type AvatarConfig } from "@nexoria/game-core";
import { useEffect, useMemo, useState } from "react";
import { localSaveStore, newSave, type SaveData, type Settings } from "./state/save";
import { AvatarCreator } from "./ui/AvatarCreator";
import { TitleScreen } from "./ui/TitleScreen";
import { hasWebGL } from "./ui/webgl";
import { WorldScreen } from "./ui/WorldScreen";

type Screen = "inicio" | "avatar" | "mundo";

export function App() {
  const store = useMemo(() => localSaveStore(window.localStorage), []);
  const prefersReduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [save, setSave] = useState<SaveData | undefined>(() => store.load());
  const [screen, setScreen] = useState<Screen>("inicio");
  const webgl = useMemo(hasWebGL, []);

  const settings: Settings = save?.settings ?? { reducedMotion: prefersReduced, textScale: 1, quality: "alta" };
  useEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(settings.textScale));
  }, [settings.textScale]);

  const persist = (next: SaveData) => {
    setSave(next);
    store.save(next);
  };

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

  if (screen === "mundo" && save) {
    return (
      <WorldScreen
        avatar={save.avatar}
        alias={save.alias}
        wallet={save.wallet}
        settings={save.settings}
        onEditAvatar={() => setScreen("avatar")}
        onSettings={(s) => persist({ ...save, settings: s })}
        onExit={() => setScreen("inicio")}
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
