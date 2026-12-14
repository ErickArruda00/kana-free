"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";

type DictGloss = { lang: string; text: string; type: string | null };
type DictSense = {
  partOfSpeech: string[];
  misc: string[];
  glosses: DictGloss[];
};
type DictForm = { text: string; common: boolean; tags: string[] };
type DictResult = {
  id: string;
  writings: DictForm[];
  readings: DictForm[];
  senses: DictSense[];
};

type KanjiItem = {
  literal: string;
  strokeCount: number;
  jlptLevel: number | null;
  grade: number | null;
  frequency: number | null;
  on: string[];
  kun: string[];
  meanings: string[];
};

type KanjiPage = {
  q: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  results: KanjiItem[];
};

type Filter = "all" | "words" | "kanji";

type MixedItem =
  | { kind: "word"; key: string; word: DictResult }
  | { kind: "kanji"; key: string; kanji: KanjiItem };

const PAGE_SIZE = 48;
const DEBOUNCE_MS = 300;
const WORD_LIMIT = 24;

function wordHead(word: DictResult) {
  return (
    word.writings.find((w) => w.common)?.text ??
    word.writings[0]?.text ??
    word.readings[0]?.text ??
    "—"
  );
}

function wordReading(word: DictResult) {
  return (
    word.readings.find((r) => r.common)?.text ?? word.readings[0]?.text ?? ""
  );
}

function wordGlosses(word: DictResult) {
  return word.senses
    .flatMap((s) => s.glosses.map((g) => g.text))
    .slice(0, 4)
    .join("; ");
}

export default function Lookup() {
  const inputId = useId();
  const searchParams = useSearchParams();
  const initialQ = (searchParams.get("q") ?? "").trim();
  const initialFilter = (searchParams.get("filter") as Filter | null) ?? "all";
  const [query, setQuery] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(initialQ);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Filter>(
    initialFilter === "words" || initialFilter === "kanji" ? initialFilter : "all",
  );

  const [words, setWords] = useState<DictResult[]>([]);
  const [wordsStatus, setWordsStatus] = useState<
    "idle" | "loading" | "done" | "error"
  >("idle");

  const [kanji, setKanji] = useState<KanjiPage | null>(null);
  const [kanjiStatus, setKanjiStatus] = useState<
    "idle" | "loading" | "done" | "error"
  >("loading");

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQ(query.trim());
      setPage(1);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadKanji = useCallback(async (q: string, pageNum: number) => {
    setKanjiStatus("loading");
    try {
      const params = new URLSearchParams({
        page: String(pageNum),
        pageSize: String(PAGE_SIZE),
      });
      if (q) params.set("q", q);
      const res = await fetch(`/api/kanji?${params}`);
      if (!res.ok) throw new Error("failed");
      setKanji((await res.json()) as KanjiPage);
      setKanjiStatus("done");
    } catch {
      setKanji(null);
      setKanjiStatus("error");
    }
  }, []);

  const loadWords = useCallback(async (q: string) => {
    if (!q) {
      setWords([]);
      setWordsStatus("idle");
      return;
    }
    setWordsStatus("loading");
    try {
      const res = await fetch(
        `/api/dict/search?q=${encodeURIComponent(q)}&limit=${WORD_LIMIT}`,
      );
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { results: DictResult[] };
      setWords(data.results ?? []);
      setWordsStatus("done");
    } catch {
      setWords([]);
      setWordsStatus("error");
    }
  }, []);

  useEffect(() => {
    if (filter === "words") {
      setKanji(null);
      setKanjiStatus("idle");
      void loadWords(debouncedQ);
      return;
    }
    if (filter === "kanji") {
      setWords([]);
      setWordsStatus("idle");
      void loadKanji(debouncedQ, page);
      return;
    }
    void loadKanji(debouncedQ, page);
    void loadWords(debouncedQ);
  }, [debouncedQ, page, filter, loadKanji, loadWords]);

  const mixed = useMemo(() => {
    const items: MixedItem[] = [];
    const showWords = filter === "all" || filter === "words";
    const showKanji = filter === "all" || filter === "kanji";

    if (showWords) {
      for (const word of words) {
        items.push({ kind: "word", key: `w-${word.id}`, word });
      }
    }
    if (showKanji) {
      for (const k of kanji?.results ?? []) {
        items.push({ kind: "kanji", key: `k-${k.literal}`, kanji: k });
      }
    }

    if (filter !== "all") return items;

    // Interleave: word, kanji, word, kanji… while both remain.
    const wordsOnly = items.filter((i) => i.kind === "word");
    const kanjiOnly = items.filter((i) => i.kind === "kanji");
    const woven: MixedItem[] = [];
    const max = Math.max(wordsOnly.length, kanjiOnly.length);
    for (let i = 0; i < max; i++) {
      if (wordsOnly[i]) woven.push(wordsOnly[i]);
      if (kanjiOnly[i]) woven.push(kanjiOnly[i]);
    }
    return woven;
  }, [filter, words, kanji]);

  const totalPages = kanji?.totalPages ?? 1;
  const showPager = filter !== "words";
  const canPrev = page > 1;
  const canNext = page < totalPages;
  const searching = Boolean(debouncedQ);
  const loading =
    (filter !== "kanji" && wordsStatus === "loading") ||
    (filter !== "words" && kanjiStatus === "loading");
  const errored =
    (filter !== "kanji" && wordsStatus === "error") ||
    (filter !== "words" && kanjiStatus === "error");
  const empty =
    !loading &&
    mixed.length === 0 &&
    (filter === "kanji"
      ? kanjiStatus === "done"
      : filter === "words"
        ? wordsStatus === "done" || (!searching && wordsStatus === "idle")
        : (wordsStatus === "done" || wordsStatus === "idle") &&
          kanjiStatus === "done");

  function setFilterAndReset(next: Filter) {
    setFilter(next);
    setPage(1);
  }

  return (
    <div className="lookup-page">
      <header className="lookup-header">
        <Link href="/" className="back">
          Back
        </Link>
        <div className="lookup-heading">
          <p className="brand">Dictionary</p>
          <h1 className="headline lookup-title">Words and kanji</h1>
        </div>
      </header>

      <div className="lookup-toolbar">
        <label className="dict-label" htmlFor={inputId}>
          Search
        </label>
        <div className="dict-field">
          <input
            id={inputId}
            className="dict-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kanji, kana, or English…"
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          {loading ? (
            <span className="dict-status" aria-live="polite">
              Searching…
            </span>
          ) : null}
        </div>
      </div>

      <div className="lookup-filters" role="group" aria-label="Result type">
        {(
          [
            ["all", "All"],
            ["words", "Words"],
            ["kanji", "Kanji"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`lookup-filter ${filter === value ? "is-selected" : ""}`}
            aria-pressed={filter === value}
            onClick={() => setFilterAndReset(value)}
          >
            {label}
          </button>
        ))}
        <p className="lookup-section-meta" aria-live="polite">
          {loading
            ? "…"
            : filter === "kanji" && kanji
              ? `${kanji.total.toLocaleString()} kanji`
              : filter === "words"
                ? searching
                  ? `${words.length} words`
                  : "Type to search"
                : `${mixed.length} shown`}
        </p>
      </div>

      {errored ? (
        <p className="dict-empty">Could not search. Try again.</p>
      ) : null}
      {empty ? (
        <p className="dict-empty">
          {filter === "words" && !searching
            ? "Type to search words."
            : "No matches."}
        </p>
      ) : null}

      <div
        className={
          filter === "kanji" ? "kanji-grid" : "lookup-mixed"
        }
        role="list"
      >
        {mixed.map((item) => {
          if (item.kind === "word") {
            const head = wordHead(item.word);
            const reading = wordReading(item.word);
            const pos = item.word.senses[0]?.partOfSpeech?.slice(0, 3) ?? [];
            return (
              <article key={item.key} className="lookup-card is-word" role="listitem">
                <span className="lookup-kind">Word</span>
                <div className="dict-item-head">
                  <span className="dict-jp">{head}</span>
                  {reading && reading !== head ? (
                    <span className="dict-reading">{reading}</span>
                  ) : null}
                  {pos.length ? (
                    <span className="dict-pos">{pos.join(" · ")}</span>
                  ) : null}
                </div>
                <p className="dict-gloss">{wordGlosses(item.word)}</p>
              </article>
            );
          }

          const k = item.kanji;
          if (filter === "kanji") {
            return (
              <article key={item.key} className="kanji-card" role="listitem">
                <p className="kanji-glyph">{k.literal}</p>
                <p className="kanji-readings">
                  {[...k.on.slice(0, 2), ...k.kun.slice(0, 2)].join(" · ") ||
                    "—"}
                </p>
                <p className="kanji-meanings">
                  {k.meanings.slice(0, 2).join("; ") || "—"}
                </p>
                <p className="kanji-tags">
                  {k.jlptLevel != null ? `N${k.jlptLevel}` : null}
                  {k.jlptLevel != null && k.strokeCount ? " · " : null}
                  {k.strokeCount ? `${k.strokeCount} strokes` : null}
                </p>
              </article>
            );
          }

          return (
            <article key={item.key} className="lookup-card is-kanji" role="listitem">
              <span className="lookup-kind">Kanji</span>
              <div className="dict-item-head">
                <span className="dict-jp">{k.literal}</span>
                <span className="dict-reading">
                  {[...k.on.slice(0, 2), ...k.kun.slice(0, 2)].join(" · ")}
                </span>
                {k.jlptLevel != null ? (
                  <span className="dict-pos">N{k.jlptLevel}</span>
                ) : null}
              </div>
              <p className="dict-gloss">
                {k.meanings.slice(0, 3).join("; ") || "—"}
                {k.strokeCount ? ` · ${k.strokeCount} strokes` : ""}
              </p>
            </article>
          );
        })}
      </div>

      {showPager ? (
        <nav className="kanji-pager" aria-label="Pagination">
          <button
            type="button"
            className="choice"
            disabled={!canPrev || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <p className="kanji-page-label">
            Page {page} / {totalPages}
          </p>
          <button
            type="button"
            className="choice"
            disabled={!canNext || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </nav>
      ) : null}
    </div>
  );
}
