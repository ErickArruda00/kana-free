"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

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
  on: string[];
  kun: string[];
  meanings: string[];
};

type PreviewItem =
  | { kind: "word"; key: string; word: DictResult }
  | { kind: "kanji"; key: string; kanji: KanjiItem };

const DEBOUNCE_MS = 280;

export default function HomeSearch() {
  const inputId = useId();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  const [open, setOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const lookupHref = query.trim()
    ? `/lookup?q=${encodeURIComponent(query.trim())}`
    : "/lookup";

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      abortRef.current?.abort();
      setItems([]);
      setStatus("idle");
      setOpen(false);
      return;
    }

    setStatus("loading");
    setOpen(true);
    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const [dictRes, kanjiRes] = await Promise.all([
          fetch(`/api/dict/search?q=${encodeURIComponent(q)}&limit=8`, {
            signal: controller.signal,
          }),
          fetch(
            `/api/kanji?q=${encodeURIComponent(q)}&page=1&pageSize=8`,
            { signal: controller.signal },
          ),
        ]);
        if (!dictRes.ok || !kanjiRes.ok) throw new Error("search failed");
        const dictData = (await dictRes.json()) as { results: DictResult[] };
        const kanjiData = (await kanjiRes.json()) as { results: KanjiItem[] };

        const words = (dictData.results ?? []).map(
          (word): PreviewItem => ({
            kind: "word",
            key: `w-${word.id}`,
            word,
          }),
        );
        const kanji = (kanjiData.results ?? []).map(
          (k): PreviewItem => ({
            kind: "kanji",
            key: `k-${k.literal}`,
            kanji: k,
          }),
        );

        const woven: PreviewItem[] = [];
        const max = Math.max(words.length, kanji.length);
        for (let i = 0; i < max; i++) {
          if (words[i]) woven.push(words[i]);
          if (kanji[i]) woven.push(kanji[i]);
        }
        setItems(woven.slice(0, 12));
        setStatus("done");
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setItems([]);
        setStatus("error");
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function openLookup(event?: React.FormEvent) {
    event?.preventDefault();
    setOpen(false);
    router.push(lookupHref);
  }

  return (
    <div className="dict-bar" ref={wrapRef}>
      <form className="dict-bar-row" onSubmit={openLookup}>
        <div className="dict-bar-search">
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
              onFocus={() => {
                if (query.trim()) setOpen(true);
              }}
              placeholder="Search kanji, kana, or English…"
              autoComplete="off"
              spellCheck={false}
            />
            {status === "loading" ? (
              <span className="dict-status" aria-live="polite">
                Searching…
              </span>
            ) : null}
          </div>

          {open && query.trim() ? (
            <div
              className="dict-results"
              role="listbox"
              aria-label="Search results"
            >
              {status === "error" ? (
                <p className="dict-empty">Could not search. Try again.</p>
              ) : null}
              {status === "done" && items.length === 0 ? (
                <p className="dict-empty">No matches.</p>
              ) : null}
              {items.map((item) => {
                if (item.kind === "word") {
                  const head =
                    item.word.writings.find((w) => w.common)?.text ??
                    item.word.writings[0]?.text ??
                    item.word.readings[0]?.text ??
                    "—";
                  const reading =
                    item.word.readings.find((r) => r.common)?.text ??
                    item.word.readings[0]?.text ??
                    "";
                  const glosses = item.word.senses
                    .flatMap((s) => s.glosses.map((g) => g.text))
                    .slice(0, 3)
                    .join("; ");

                  return (
                    <article key={item.key} className="dict-item" role="option">
                      <div className="dict-item-head">
                        <span className="lookup-kind">Word</span>
                        <span className="dict-jp">{head}</span>
                        {reading && reading !== head ? (
                          <span className="dict-reading">{reading}</span>
                        ) : null}
                      </div>
                      <p className="dict-gloss">{glosses}</p>
                    </article>
                  );
                }

                const k = item.kanji;
                return (
                  <article key={item.key} className="dict-item" role="option">
                    <div className="dict-item-head">
                      <span className="lookup-kind">Kanji</span>
                      <span className="dict-jp">{k.literal}</span>
                      <span className="dict-reading">
                        {[...k.on.slice(0, 2), ...k.kun.slice(0, 2)].join(
                          " · ",
                        )}
                      </span>
                    </div>
                    <p className="dict-gloss">
                      {k.meanings.slice(0, 3).join("; ")}
                    </p>
                  </article>
                );
              })}
              <Link
                href={lookupHref}
                className="dict-more"
                onClick={() => setOpen(false)}
              >
                Open full dictionary →
              </Link>
            </div>
          ) : null}
        </div>

        <Link href={lookupHref} className="dict-dict-btn">
          Dictionary
        </Link>
      </form>
    </div>
  );
}
