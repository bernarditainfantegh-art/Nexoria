import { grantReward, SUBJECTS, type AvatarConfig, type LearnerState, type Response, type Subject, type Wallet } from "@nexoria/game-core";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { answerChallenge, CHALLENGES_PER_MISSION, nextChallenge, SUBJECT_LABELS, type Challenge } from "../learning/mission";

const SalaView = lazy(() => import("../three/SalaView"));

/** Mínimo de desafíos respondidos (no saltados) para ganar la recompensa. */
export const MIN_ANSWERED_FOR_REWARD = 3;

const SUBJECT_INFO: Record<Subject, { icon: string; blurb: string }> = {
  lenguaje: { icon: "📖", blurb: "Lectura e historias" },
  matematica: { icon: "🔢", blurb: "Números y problemas" },
  ingles: { icon: "🌍", blurb: "Words and stories" },
  ciencias: { icon: "🔬", blurb: "Seres vivos y materia" },
};

type View =
  | { kind: "sala" }
  | { kind: "materias" }
  | { kind: "desafio"; subject: Subject; missionId: string; index: number; answered: number; correct: number; ch: Challenge }
  | { kind: "sin_contenido"; subject: Subject }
  | { kind: "fin"; subject: Subject; answered: number; correct: number; reward: "nueva" | "ya_recibida" | "insuficiente"; gained?: string }
  | { kind: "sala3d" };

interface Feedback {
  tone: "bien" | "casi" | "revisar" | "explicacion";
  text: string;
  canRetry: boolean;
}

export function LibraryScreen({
  avatar,
  learner,
  wallet,
  missions,
  reducedMotion,
  onUpdate,
  onExit,
}: {
  avatar: AvatarConfig;
  learner: LearnerState;
  wallet: Wallet;
  missions: number;
  reducedMotion: boolean;
  onUpdate: (patch: { learner?: LearnerState; wallet?: Wallet; missions?: number }) => void;
  onExit: () => void;
}) {
  const [view, setView] = useState<View>({ kind: "sala" });
  const [hints, setHints] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  /** Acción de "Siguiente/Seguir" con el estado de aprendizaje ya registrado. */
  const pendingNext = useRef<(() => void) | null>(null);

  useEffect(() => heading.current?.focus(), [view.kind, view.kind === "desafio" ? view.index : 0]);

  const resetQuestion = () => {
    setHints(0);
    setRetrying(false);
    setFeedback(null);
    setChoice(null);
    setText("");
  };

  const load = (subject: Subject, missionId: string, index: number, answered: number, correct: number, l: LearnerState) => {
    const now = new Date().toISOString();
    const r = nextChallenge(l, subject, `${missionId}:${index}`, now);
    if (r.learner !== l) onUpdate({ learner: r.learner });
    resetQuestion();
    if (!r.challenge) {
      setView(index === 0 ? { kind: "sin_contenido", subject } : finish(subject, missionId, answered, correct));
      return;
    }
    setView({ kind: "desafio", subject, missionId, index, answered, correct, ch: r.challenge });
  };

  const start = (subject: Subject) => {
    const n = missions + 1;
    onUpdate({ missions: n });
    load(subject, `biblioteca-${n}`, 0, 0, 0, learner);
  };

  const finish = (subject: Subject, missionId: string, answered: number, correct: number): View => {
    if (answered < MIN_ANSWERED_FOR_REWARD) return { kind: "fin", subject, answered, correct, reward: "insuficiente" };
    // txId único por misión: aunque se repita la acción, se paga una sola vez.
    const res = grantReward(wallet, `biblioteca:${missionId}`, { type: "mision_academica", missionId }, new Date().toISOString());
    if (res.ok && !res.duplicate) onUpdate({ wallet: res.wallet });
    const a = res.ok ? res.receipt.applied : {};
    const parts = [
      a.monedas ? `${a.monedas} monedas` : "",
      a.cristales ? `${a.cristales} cristales de conocimiento` : "",
      a.xp ? `${a.xp} de experiencia` : "",
    ].filter(Boolean);
    const gained = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}` : parts[0];
    return {
      kind: "fin",
      subject,
      answered,
      correct,
      reward: res.ok && !res.duplicate ? "nueva" : "ya_recibida",
      ...(gained ? { gained } : {}),
    };
  };

  const advance = (v: Extract<View, { kind: "desafio" }>, answeredDelta: number, correctDelta: number, l: LearnerState) => {
    const answered = v.answered + answeredDelta;
    const correct = v.correct + correctDelta;
    if (v.index + 1 >= CHALLENGES_PER_MISSION) {
      resetQuestion();
      setView(finish(v.subject, v.missionId, answered, correct));
    } else {
      load(v.subject, v.missionId, v.index + 1, answered, correct, l);
    }
  };

  // ------------------------------------------------------------- vistas
  if (view.kind === "sala3d") {
    return (
      <Suspense fallback={<div className="screen loading"><p>Abriendo la sala…</p></div>}>
        <SalaView avatar={avatar} reducedMotion={reducedMotion} onBack={() => setView({ kind: "sala" })} />
      </Suspense>
    );
  }

  const bg = (
    <div className="library-bg" aria-hidden={view.kind !== "sala"}>
      <img src={`${import.meta.env.BASE_URL}images/biblioteca-interior.jpg`} alt="" />
      {view.kind === "sala" && (
        <button className="open-book" onClick={() => setView({ kind: "materias" })}>
          <span className="open-book-glow" aria-hidden="true" />
          Abrir libro
        </button>
      )}
    </div>
  );

  let panel: React.JSX.Element | null = null;

  if (view.kind === "materias") {
    panel = (
      <section className="library-panel" aria-labelledby="lib-h">
        <h2 id="lib-h" ref={heading} tabIndex={-1} className="panel-title">¿Qué quieres explorar hoy?</h2>
        <p className="panel-sub">Cada materia avanza a tu propio ritmo. Son {CHALLENGES_PER_MISSION} desafíos y puedes pedir pistas cuando quieras.</p>
        <div className="subject-grid">
          {SUBJECTS.map((s) => (
            <button key={s} className={`subject-card subject-${s}`} onClick={() => start(s)}>
              <span className="subject-icon" aria-hidden="true">{SUBJECT_INFO[s].icon}</span>
              <span className="subject-name">{SUBJECT_LABELS[s]}</span>
              <span className="subject-blurb">{SUBJECT_INFO[s].blurb}</span>
            </button>
          ))}
        </div>
        <button className="btn-ghost dark" onClick={() => setView({ kind: "sala" })}>Cerrar el libro</button>
      </section>
    );
  }

  if (view.kind === "sin_contenido") {
    panel = (
      <section className="library-panel" aria-labelledby="lib-h">
        <h2 id="lib-h" ref={heading} tabIndex={-1} className="panel-title">Pronto habrá más páginas</h2>
        <p className="panel-sub">Por ahora no quedan desafíos nuevos de {SUBJECT_LABELS[view.subject]} para ti. Prueba otra materia.</p>
        <button className="btn-primary" onClick={() => setView({ kind: "materias" })}>Elegir otra materia</button>
      </section>
    );
  }

  if (view.kind === "fin") {
    panel = (
      <section className="library-panel" aria-labelledby="lib-h">
        <h2 id="lib-h" ref={heading} tabIndex={-1} className="panel-title">¡Misión de {SUBJECT_LABELS[view.subject]} completada!</h2>
        <p className="panel-sub">Respondiste {view.answered} de {CHALLENGES_PER_MISSION} desafíos. Cada intento le enseña al libro qué te conviene practicar.</p>
        {view.reward === "nueva" && (
          <p className="reward-line" role="status">
            {view.gained ? `Ganaste ${view.gained}.` : "Por hoy ya alcanzaste el máximo de recompensas de la biblioteca, pero tu práctica sí cuenta."}
          </p>
        )}
        {view.reward === "ya_recibida" && <p className="reward-line" role="status">La recompensa de esta misión ya estaba entregada.</p>}
        {view.reward === "insuficiente" && (
          <p className="reward-line soft" role="status">Responde al menos {MIN_ANSWERED_FOR_REWARD} desafíos en una misión para ganar la recompensa.</p>
        )}
        <div className="panel-actions">
          <button className="btn-primary" onClick={() => setView({ kind: "materias" })}>Otra misión</button>
          <button className="btn-ghost dark" onClick={() => setView({ kind: "sala" })}>Volver a la sala</button>
        </div>
      </section>
    );
  }

  if (view.kind === "desafio") {
    const { ch } = view;
    const a = ch.item.answer;
    const locked = feedback !== null;
    const hintList = ch.item.hints.length > 0 ? ch.item.hints : ch.lessonTip ? [ch.lessonTip] : [];

    const submit = (response: Response) => {
      const res = answerChallenge(learner, view.subject, ch, response, hints, retrying, new Date().toISOString(), view.missionId);
      if (res.verdict === "no_calificable") {
        setFeedback({ tone: "revisar", text: "No pudimos leer esa respuesta. Revisa cómo la escribiste (por ejemplo 3,5 o 3/4).", canRetry: true });
        return;
      }
      onUpdate({ learner: res.learner });
      if (res.verdict === "omision") {
        advance(view, 0, 0, res.learner);
        return;
      }
      if (res.verdict === "correcto") {
        setFeedback({ tone: "bien", text: `¡Bien! ${res.explanation}`, canRetry: false });
        pendingNext.current = () => advance(view, 1, 1, res.learner);
        return;
      }
      if (!retrying) {
        const tip = hintList[hints] ?? hintList[0];
        setFeedback({ tone: "casi", text: tip ? `Todavía no. Una pista: ${tip}` : "Todavía no. Léelo otra vez con calma.", canRetry: true });
        pendingNext.current = () => advance(view, 1, 0, res.learner);
        return;
      }
      setFeedback({ tone: "explicacion", text: res.explanation, canRetry: false });
      pendingNext.current = () => advance(view, 1, 0, res.learner);
    };

    const onSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (a.type === "opcion_multiple") {
        if (choice === null) return;
        submit({ type: "opcion_multiple", index: choice });
      } else if (a.type === "numerica" || a.type === "texto_corto") {
        if (!text.trim()) return;
        submit({ type: a.type, text });
      }
    };

    panel = (
      <section className="library-panel challenge" aria-labelledby="lib-h">
        <div className="challenge-top">
          <span className="chip">{SUBJECT_LABELS[view.subject]} · {ch.skillName}</span>
          <span className="chip soft">
            Desafío {view.index + 1} de {CHALLENGES_PER_MISSION}
            {ch.mode === "ubicacion" ? " · para conocerte" : ch.mode === "repaso" ? " · repaso" : ""}
          </span>
        </div>
        {ch.passage && (
          <details className="passage" open>
            <summary>{ch.passage.title}</summary>
            <p>{ch.passage.text}</p>
          </details>
        )}
        <h2 id="lib-h" ref={heading} tabIndex={-1} className="challenge-stem">{ch.item.stem}</h2>
        <form onSubmit={onSubmit}>
          {a.type === "opcion_multiple" && (
            <div className="options" role="radiogroup" aria-labelledby="lib-h">
              {a.options.map((o, i) => (
                <label key={i} className={`option${choice === i ? " selected" : ""}`}>
                  <input type="radio" name="op" checked={choice === i} disabled={locked} onChange={() => setChoice(i)} />
                  <span>{o}</span>
                </label>
              ))}
            </div>
          )}
          {(a.type === "numerica" || a.type === "texto_corto") && (
            <label className="answer-input">
              <span>Tu respuesta{a.type === "numerica" && a.unit ? ` (${a.unit})` : ""}</span>
              <input
                inputMode={a.type === "numerica" ? "decimal" : "text"}
                autoComplete="off"
                value={text}
                disabled={locked}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          )}
          {hints > 0 && hintList.length > 0 && (
            <ul className="hints">
              {hintList.slice(0, hints).map((h, i) => <li key={i}>💡 {h}</li>)}
            </ul>
          )}
          {feedback && (
            <div className={`feedback ${feedback.tone}`} role="status">
              {feedback.text}
            </div>
          )}
          <div className="panel-actions">
            {!feedback && (
              <>
                <button type="submit" className="btn-primary" disabled={a.type === "opcion_multiple" ? choice === null : !text.trim()}>
                  Responder
                </button>
                {hints < hintList.length && (
                  <button type="button" className="btn-ghost dark" onClick={() => setHints(hints + 1)}>Pedir una pista</button>
                )}
                <button type="button" className="btn-link" onClick={() => submit({ type: "omision" })}>Saltar por ahora</button>
              </>
            )}
            {feedback?.tone === "revisar" && (
              <button type="button" className="btn-primary" onClick={() => setFeedback(null)}>Corregir</button>
            )}
            {feedback?.tone === "casi" && (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setRetrying(true);
                    setFeedback(null);
                    setChoice(null);
                    setText("");
                  }}
                >
                  Intentar de nuevo
                </button>
                <button type="button" className="btn-ghost dark" onClick={() => pendingNext.current?.()}>Seguir</button>
              </>
            )}
            {(feedback?.tone === "bien" || feedback?.tone === "explicacion") && (
              <button type="button" className="btn-primary" onClick={() => pendingNext.current?.()}>
                {view.index + 1 >= CHALLENGES_PER_MISSION ? "Terminar" : "Siguiente"}
              </button>
            )}
          </div>
        </form>
        <p className="pilot-note">Contenido piloto en revisión.</p>
      </section>
    );
  }

  return (
    <div className="screen library">
      {bg}
      <header className="library-top">
        <button className="btn-ghost" onClick={onExit}>← Volver a la plaza</button>
        <h1 className="library-title">Biblioteca de Nexoria</h1>
        {view.kind === "sala" ? (
          <button className="btn-ghost" onClick={() => setView({ kind: "sala3d" })}>Sala 3D (experimental)</button>
        ) : (
          <span />
        )}
      </header>
      {panel && <div className="library-overlay">{panel}</div>}
    </div>
  );
}
