"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import KanaCharts from "@/components/kana-chart";
import { type KanaMode } from "@/data/kana";
import {
  buildKanaPool,
  KANA_ROWS,
  type KanaRowId,
  type KanaSet,
} from "@/data/kana-sets";

type ExerciseKind =
  | "read"
  | "read-choice"
  | "write"
  | "kanji-meaning"
  | "kanji-reading"
  | "vocab-meaning"
  | "vocab-word";

type KanjiItem = {
  literal: string;
  on: string[];
  kun: string[];
  meanings: string[];
  jlptLevel: number | null;
};

type VocabItem = {
  id: string;
  head: string;
  reading: string;
  gloss: string;
  glosses: string[];
};

type Prompt =
  | {
      kind: "kana";
      id: string;
      prompt: string;
      answer: string;
      choices?: string[];
    }
  | {
      kind: "kanji";
      id: string;
      prompt: string;
      answer: string;
      choices?: string[];
    }
  | {
      kind: "vocab";
      id: string;
      prompt: string;
      answer: string;
      reading?: string;
      choices?: string[];
    };

const TIMED_SECONDS = 60;

const EXERCISES: { id: ExerciseKind; label: string; hint: string }[] = [
  { id: "read", label: "Read", hint: "See kana, type romaji." },
  {
    id: "read-choice",
    label: "Choose romaji",
    hint: "See kana, pick the romaji.",
  },
  {
    id: "write",
    label: "Write",
    hint: "See romaji, pick the kana.",
  },
  {
    id: "kanji-meaning",
    label: "Kanji meaning",
    hint: "See kanji, pick the English meaning.",
  },
  {
    id: "kanji-reading",
    label: "Kanji reading",
    hint: "See kanji, pick a reading.",
  },
  {
    id: "vocab-meaning",
    label: "Vocab meaning",
    hint: "See a word, pick the English gloss.",
  },
  {
    id: "vocab-word",
    label: "Vocab word",
    hint: "See English, pick the Japanese word.",
  },
];

function isKanaExercise(kind: ExerciseKind) {
  return kind === "read" || kind === "read-choice" || kind === "write";
}

function isChoiceExercise(kind: ExerciseKind) {
  return (
    kind === "read-choice" ||
    kind === "write" ||
    kind === "kanji-meaning" ||
    kind === "kanji-reading" ||
    kind === "vocab-meaning" ||
    kind === "vocab-word"
  );
}

function pickOne<T>(items: T[], avoid?: T, exclude?: Set<string>, idOf?: (x: T) => string): T | null {
  let pool = items;
  if (exclude && idOf) {
    pool = items.filter((item) => !exclude.has(idOf(item)));
  }
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  let next = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (avoid !== undefined && next === avoid && guard < 8) {
    next = pool[Math.floor(Math.random() * pool.length)];
    guard += 1;
  }
  return next;
}

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function buildChoicesFrom(values: string[], correct: string, count = 4) {
  const unique = [...new Set(values.filter(Boolean))];
  const others = unique.filter((v) => v !== correct);
  const picks = shuffle(others).slice(0, Math.max(0, count - 1));
  return shuffle([correct, ...picks]);
}

function labelFor(
  kind: ExerciseKind,
  modes: KanaMode[] | null,
  timed: boolean,
) {
  const ex = EXERCISES.find((e) => e.id === kind)?.label ?? kind;
  const script =
    modes && modes.length
      ? modes.length === 2
        ? "Hiragana + Katakana"
        : modes[0] === "hiragana"
          ? "Hiragana"
          : "Katakana"
      : null;
  return [ex, script, timed ? "Timed" : null].filter(Boolean).join(" · ");
}

type PracticeProps = {
  onSessionChange?: (active: boolean) => void;
};

export default function Practice({ onSessionChange }: PracticeProps) {
  const [kind, setKind] = useState<ExerciseKind>("read");
  const [selected, setSelected] = useState<Record<KanaMode, boolean>>({
    hiragana: false,
    katakana: false,
  });
  const [kanaSet, setKanaSet] = useState<KanaSet>("all");
  const [rows, setRows] = useState<Record<KanaRowId, boolean>>(() =>
    Object.fromEntries(KANA_ROWS.map((r) => [r.id, false])) as Record<
      KanaRowId,
      boolean
    >,
  );
  const [repeatCorrect, setRepeatCorrect] = useState(true);
  const [timed, setTimed] = useState(false);

  const [active, setActive] = useState(false);
  const [activeKind, setActiveKind] = useState<ExerciseKind>("read");
  const [activeModes, setActiveModes] = useState<KanaMode[]>([]);
  const [activeRepeat, setActiveRepeat] = useState(true);
  const [activeTimed, setActiveTimed] = useState(false);

  const [kanaPool, setKanaPool] = useState<Record<string, string>>({});
  const [kanjiPool, setKanjiPool] = useState<KanjiItem[]>([]);
  const [vocabPool, setVocabPool] = useState<VocabItem[]>([]);

  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<"idle" | "correct" | "wrong">(
    "idle",
  );
  const [solved, setSolved] = useState<Set<string>>(() => new Set());
  const [done, setDone] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TIMED_SECONDS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const selectedModes = (Object.keys(selected) as KanaMode[]).filter(
    (mode) => selected[mode],
  );
  const selectedRows = (Object.keys(rows) as KanaRowId[]).filter(
    (id) => rows[id],
  );

  const canStart = useMemo(() => {
    if (isKanaExercise(kind)) {
      if (selectedModes.length === 0) return false;
      if (kanaSet === "rows" && selectedRows.length === 0) return false;
      return true;
    }
    return true;
  }, [kind, selectedModes.length, kanaSet, selectedRows.length]);

  useEffect(() => {
    onSessionChange?.(active);
  }, [active, onSessionChange]);

  useEffect(() => {
    if (!active || !activeTimed || done) return;
    if (secondsLeft <= 0) {
      setDone(true);
      setFeedback("idle");
      return;
    }
    const t = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [active, activeTimed, secondsLeft, done]);

  useEffect(() => {
    if (
      active &&
      activeKind === "read" &&
      prompt &&
      !done &&
      feedback === "idle"
    ) {
      inputRef.current?.focus();
    }
  }, [active, activeKind, prompt, done, feedback]);

  function toggleMode(mode: KanaMode) {
    setSelected((prev) => ({ ...prev, [mode]: !prev[mode] }));
  }

  function toggleRow(id: KanaRowId) {
    setRows((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function makeKanaPrompt(
    pool: Record<string, string>,
    exercise: ExerciseKind,
    exclude: Set<string>,
    avoidId?: string,
  ): Prompt | null {
    const keys = Object.keys(pool);
    const next = pickOne(
      keys,
      avoidId,
      exclude,
      (k) => k,
    );
    if (!next) return null;
    const romaji = pool[next];
    if (exercise === "read") {
      return { kind: "kana", id: next, prompt: next, answer: romaji };
    }
    if (exercise === "read-choice") {
      return {
        kind: "kana",
        id: next,
        prompt: next,
        answer: romaji,
        choices: buildChoicesFrom(Object.values(pool), romaji),
      };
    }
    return {
      kind: "kana",
      id: next,
      prompt: romaji,
      answer: next,
      choices: buildChoicesFrom(keys, next),
    };
  }

  function makeKanjiPrompt(
    pool: KanjiItem[],
    exercise: ExerciseKind,
    exclude: Set<string>,
    avoidId?: string,
  ): Prompt | null {
    const next = pickOne(pool, undefined, exclude, (k) => k.literal);
    if (!next || next.literal === avoidId) {
      const again = pickOne(pool, undefined, exclude, (k) => k.literal);
      if (!again) return null;
      return makeKanjiPromptFromItem(again, pool, exercise);
    }
    return makeKanjiPromptFromItem(next, pool, exercise);
  }

  function makeKanjiPromptFromItem(
    item: KanjiItem,
    pool: KanjiItem[],
    exercise: ExerciseKind,
  ): Prompt | null {
    if (exercise === "kanji-meaning") {
      const answer = item.meanings[0];
      if (!answer) return null;
      const allMeanings = pool.flatMap((k) => k.meanings.slice(0, 1));
      return {
        kind: "kanji",
        id: item.literal,
        prompt: item.literal,
        answer,
        choices: buildChoicesFrom(allMeanings, answer),
      };
    }
    const reading = item.kun[0] ?? item.on[0];
    if (!reading) return null;
    const allReadings = pool.flatMap((k) => [
      ...(k.kun.slice(0, 1) || []),
      ...(k.on.slice(0, 1) || []),
    ]);
    return {
      kind: "kanji",
      id: item.literal,
      prompt: item.literal,
      answer: reading,
      choices: buildChoicesFrom(allReadings, reading),
    };
  }

  function makeVocabPrompt(
    pool: VocabItem[],
    exercise: ExerciseKind,
    exclude: Set<string>,
  ): Prompt | null {
    const next = pickOne(pool, undefined, exclude, (v) => v.id);
    if (!next) return null;
    if (exercise === "vocab-meaning") {
      return {
        kind: "vocab",
        id: next.id,
        prompt: next.head,
        reading: next.reading,
        answer: next.gloss,
        choices: buildChoicesFrom(
          pool.map((v) => v.gloss),
          next.gloss,
        ),
      };
    }
    return {
      kind: "vocab",
      id: next.id,
      prompt: next.gloss,
      answer: next.head,
      choices: buildChoicesFrom(
        pool.map((v) => v.head),
        next.head,
      ),
    };
  }

  function nextPrompt(
    exercise: ExerciseKind,
    pools: {
      kana: Record<string, string>;
      kanji: KanjiItem[];
      vocab: VocabItem[];
    },
    exclude: Set<string>,
    avoidId?: string,
  ) {
    if (isKanaExercise(exercise)) {
      return makeKanaPrompt(pools.kana, exercise, exclude, avoidId);
    }
    if (exercise === "kanji-meaning" || exercise === "kanji-reading") {
      return makeKanjiPrompt(pools.kanji, exercise, exclude, avoidId);
    }
    return makeVocabPrompt(pools.vocab, exercise, exclude);
  }

  async function start() {
    if (!canStart || loading) return;
    setLoading(true);
    setError(null);

    try {
      let nextKana: Record<string, string> = {};
      let nextKanji: KanjiItem[] = [];
      let nextVocab: VocabItem[] = [];

      if (isKanaExercise(kind)) {
        nextKana = buildKanaPool(selectedModes, kanaSet, selectedRows);
        if (Object.keys(nextKana).length === 0) {
          setError("No characters in this set.");
          setLoading(false);
          return;
        }
      }

      if (kind === "kanji-meaning" || kind === "kanji-reading") {
        const res = await fetch("/api/practice/kanji?limit=48");
        if (!res.ok) throw new Error("kanji");
        const data = (await res.json()) as { items: KanjiItem[] };
        nextKanji = data.items ?? [];
        if (nextKanji.length === 0) {
          setError("No kanji available. Import kanji first.");
          setLoading(false);
          return;
        }
      }

      if (kind === "vocab-meaning" || kind === "vocab-word") {
        const res = await fetch("/api/practice/vocab?limit=48");
        if (!res.ok) throw new Error("vocab");
        const data = (await res.json()) as { items: VocabItem[] };
        nextVocab = data.items ?? [];
        if (nextVocab.length === 0) {
          setError("No vocabulary available. Import JMDict first.");
          setLoading(false);
          return;
        }
      }

      const first = nextPrompt(
        kind,
        { kana: nextKana, kanji: nextKanji, vocab: nextVocab },
        new Set(),
      );
      if (!first) {
        setError("Could not build the first question.");
        setLoading(false);
        return;
      }

      setKanaPool(nextKana);
      setKanjiPool(nextKanji);
      setVocabPool(nextVocab);
      setActiveKind(kind);
      setActiveModes(selectedModes);
      setActiveRepeat(repeatCorrect);
      setActiveTimed(timed);
      setSecondsLeft(TIMED_SECONDS);
      setSolved(new Set());
      setCorrectCount(0);
      setTotalCount(0);
      setStreak(0);
      setBestStreak(0);
      setAnswer("");
      setFeedback("idle");
      setDone(false);
      setPrompt(first);
      setActive(true);
    } catch {
      setError("Could not start. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function goHome() {
    setActive(false);
    setPrompt(null);
    setAnswer("");
    setFeedback("idle");
    setSolved(new Set());
    setDone(false);
    setCorrectCount(0);
    setTotalCount(0);
    setStreak(0);
    setBestStreak(0);
    setError(null);
  }

  function advance(nextSolved: Set<string>) {
    const exclude = activeRepeat ? new Set<string>() : nextSolved;
    const next = nextPrompt(
      activeKind,
      { kana: kanaPool, kanji: kanjiPool, vocab: vocabPool },
      exclude,
      prompt?.id,
    );
    if (!next) {
      setDone(true);
      setFeedback("idle");
      setAnswer("");
      return;
    }
    setPrompt(next);
    setAnswer("");
    setFeedback("idle");
  }

  function finishAnswer(ok: boolean) {
    if (!prompt || feedback !== "idle" || done) return;
    setFeedback(ok ? "correct" : "wrong");
    setTotalCount((n) => n + 1);

    if (ok) {
      setCorrectCount((n) => n + 1);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }

    const nextSolved = new Set(solved);
    if (ok && !activeRepeat) {
      nextSolved.add(prompt.id);
      setSolved(nextSolved);
    }

    window.setTimeout(() => {
      if (activeTimed && secondsLeft <= 1) {
        setDone(true);
        setFeedback("idle");
        return;
      }
      advance(nextSolved);
    }, ok ? 450 : 900);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!prompt || activeKind !== "read") return;
    finishAnswer(normalize(answer) === normalize(prompt.answer));
  }

  function choose(choice: string) {
    if (!prompt) return;
    finishAnswer(choice === prompt.answer);
  }

  if (!active) {
    const hint = EXERCISES.find((e) => e.id === kind)?.hint ?? "";

    return (
      <div className="home">
        <div className="menu">
          <p className="brand">Kana Free</p>
          <h1 className="headline">Practice the sound of each character</h1>
          <p className="lede">
            Choose how you want to practice kana, kanji, or vocabulary.
          </p>

          <div className="option-block">
            <p className="option-label">Exercise</p>
            <div className="cta-row is-tight exercise-grid" role="group" aria-label="Exercise">
              {EXERCISES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  className={`choice ${kind === ex.id ? "is-selected" : ""}`}
                  aria-pressed={kind === ex.id}
                  onClick={() => setKind(ex.id)}
                >
                  {ex.label}
                </button>
              ))}
            </div>
            <p className="option-hint">{hint}</p>
          </div>

          {isKanaExercise(kind) ? (
            <>
              <div className="option-block">
                <p className="option-label">Script</p>
                <div className="cta-row is-tight" role="group" aria-label="Script">
                  <button
                    type="button"
                    className={`choice ${selected.hiragana ? "is-selected" : ""}`}
                    aria-pressed={selected.hiragana}
                    onClick={() => toggleMode("hiragana")}
                  >
                    Hiragana
                  </button>
                  <button
                    type="button"
                    className={`choice ${selected.katakana ? "is-selected" : ""}`}
                    aria-pressed={selected.katakana}
                    onClick={() => toggleMode("katakana")}
                  >
                    Katakana
                  </button>
                </div>
              </div>

              <div className="option-block">
                <p className="option-label">Set</p>
                <div className="cta-row is-tight" role="group" aria-label="Set">
                  {(
                    [
                      ["all", "All"],
                      ["basic", "Basic"],
                      ["dakuten", "Dakuten"],
                      ["yoon", "Yōon"],
                      ["rows", "Rows"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`choice ${kanaSet === id ? "is-selected" : ""}`}
                      aria-pressed={kanaSet === id}
                      onClick={() => setKanaSet(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {kanaSet === "rows" ? (
                <div className="option-block">
                  <p className="option-label">Rows</p>
                  <div className="cta-row is-tight" role="group" aria-label="Rows">
                    {KANA_ROWS.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        className={`choice ${rows[row.id] ? "is-selected" : ""}`}
                        aria-pressed={rows[row.id]}
                        onClick={() => toggleRow(row.id)}
                      >
                        {row.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          <div className="option-block">
            <p className="option-label">Timed</p>
            <div className="cta-row is-tight" role="group" aria-label="Timed">
              <button
                type="button"
                className={`choice ${timed ? "is-selected" : ""}`}
                aria-pressed={timed}
                onClick={() => setTimed(true)}
              >
                Yes
              </button>
              <button
                type="button"
                className={`choice ${!timed ? "is-selected" : ""}`}
                aria-pressed={!timed}
                onClick={() => setTimed(false)}
              >
                No
              </button>
            </div>
            {timed ? (
              <p className="option-hint">{TIMED_SECONDS}s · beat your streak.</p>
            ) : null}
          </div>

          <div className="option-block">
            <p className="option-label">Repeat</p>
            <div className="cta-row is-tight" role="group" aria-label="Repeat">
              <button
                type="button"
                className={`choice ${repeatCorrect ? "is-selected" : ""}`}
                aria-pressed={repeatCorrect}
                onClick={() => setRepeatCorrect(true)}
              >
                Yes
              </button>
              <button
                type="button"
                className={`choice ${!repeatCorrect ? "is-selected" : ""}`}
                aria-pressed={!repeatCorrect}
                onClick={() => setRepeatCorrect(false)}
              >
                No
              </button>
            </div>
          </div>

          {error ? <p className="option-hint">{error}</p> : null}

          <button
            type="button"
            className={`cta ${canStart && !loading ? "" : "is-disabled"}`}
            onClick={() => void start()}
            aria-disabled={!canStart || loading ? "true" : "false"}
          >
            {loading ? "Loading…" : "Start"}
          </button>
        </div>
        <KanaCharts />
      </div>
    );
  }

  if (done) {
    return (
      <div className="session">
        <header className="session-bar">
          <button type="button" className="back" onClick={goHome}>
            Back
          </button>
          <p className="mode-label">
            {labelFor(activeKind, isKanaExercise(activeKind) ? activeModes : null, activeTimed)}
          </p>
          <p className="score">
            {correctCount}/{totalCount}
          </p>
        </header>
        <p className="done-title">
          {activeTimed ? "Time’s up" : "Session complete"}
        </p>
        <p className="done-text">
          Score {correctCount}/{totalCount}
          {bestStreak > 0 ? ` · best streak ${bestStreak}` : ""}.
        </p>
        <button type="button" className="cta" onClick={goHome}>
          Back to start
        </button>
      </div>
    );
  }

  if (!prompt) return null;

  const remaining =
    activeRepeat || activeTimed
      ? null
      : (() => {
          if (isKanaExercise(activeKind)) {
            return Object.keys(kanaPool).length - solved.size;
          }
          if (
            activeKind === "kanji-meaning" ||
            activeKind === "kanji-reading"
          ) {
            return kanjiPool.length - solved.size;
          }
          return vocabPool.length - solved.size;
        })();

  const showTypeInput = activeKind === "read";
  const choices = prompt.choices ?? [];

  return (
    <div className="session">
      <header className="session-bar">
        <button type="button" className="back" onClick={goHome}>
          Back
        </button>
        <p className="mode-label">
          {labelFor(
            activeKind,
            isKanaExercise(activeKind) ? activeModes : null,
            activeTimed,
          )}
        </p>
        <p className="score">
          {activeTimed ? `${secondsLeft}s · ` : ""}
          {correctCount}/{totalCount}
          {streak > 0 ? ` · streak ${streak}` : ""}
          {remaining !== null ? ` · ${remaining}` : ""}
        </p>
      </header>

      <div
        key={prompt.id + prompt.prompt}
        className={`glyph ${prompt.kind === "vocab" && activeKind === "vocab-word" ? "is-romaji is-gloss" : ""} ${activeKind === "write" || activeKind === "vocab-word" ? "is-romaji" : ""} ${feedback === "correct" ? "is-correct" : ""} ${feedback === "wrong" ? "is-wrong" : ""}`}
      >
        {prompt.prompt}
      </div>

      {prompt.kind === "vocab" &&
      prompt.reading &&
      activeKind === "vocab-meaning" ? (
        <p className="write-prompt">{prompt.reading}</p>
      ) : null}

      {showTypeInput ? (
        <>
          <form className="answer-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="romaji">
              Romaji
            </label>
            <input
              id="romaji"
              ref={inputRef}
              className="answer-input"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="romaji"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={feedback !== "idle"}
            />
            <button
              type="submit"
              className="submit"
              disabled={feedback !== "idle"}
            >
              Check
            </button>
          </form>
          <p
            className={`hint ${feedback === "wrong" ? "is-visible" : ""}`}
            aria-live="polite"
          >
            {feedback === "wrong" ? prompt.answer : "\u00a0"}
          </p>
        </>
      ) : (
        <>
          <p className="write-prompt">Choose the answer</p>
          <div className="write-choices is-wide" role="group" aria-label="Choices">
            {choices.map((choice) => (
              <button
                key={choice}
                type="button"
                className={`write-choice ${
                  activeKind === "vocab-word" ||
                  activeKind === "write" ||
                  activeKind === "kanji-reading"
                    ? "is-jp"
                    : "is-text"
                } ${feedback !== "idle" && choice === prompt.answer ? "is-correct" : ""} ${feedback === "wrong" && choice !== prompt.answer ? "is-dim" : ""}`}
                disabled={feedback !== "idle"}
                onClick={() => choose(choice)}
              >
                {choice}
              </button>
            ))}
          </div>
          <p
            className={`hint ${feedback === "wrong" ? "is-visible" : ""}`}
            aria-live="polite"
          >
            {feedback === "wrong" ? prompt.answer : "\u00a0"}
          </p>
        </>
      )}
    </div>
  );
}
