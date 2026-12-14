import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_Q = 64;
const DEFAULT_PAGE_SIZE = 48;
const MAX_PAGE_SIZE = 100;
/** Fetch extra candidates so we can re-rank before paging. */
const CANDIDATE_CAP = 400;

type KanjiRow = {
  literal: string;
  strokeCount: number;
  jlptLevel: number | null;
  grade: number | null;
  frequency: number | null;
  readings: { type: string; value: string }[];
  meanings: { value: string }[];
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Lower is better. */
function rankKanji(k: KanjiRow, q: string): number {
  const qLower = q.toLowerCase();
  const meanings = k.meanings.map((m) => m.value);
  const primary = meanings[0]?.toLowerCase() ?? "";
  const freq = k.frequency ?? 9999;
  const freqBoost = Math.min(freq, 2500) / 10000;

  const exactLiteral = k.literal === q;
  if (exactLiteral) return 0 + freqBoost;

  const readingExact = k.readings.some((r) => r.value === q);
  const readingPrefix = k.readings.some((r) => r.value.startsWith(q));

  const wordRe = new RegExp(
    `(^|[^a-z])${escapeRegExp(qLower)}([^a-z]|$)`,
    "i",
  );

  const exactIdx = meanings.findIndex((m) => m.toLowerCase() === qLower);
  const wholeIdx = meanings.findIndex((m) => wordRe.test(m));
  // Earlier glosses are more canonical (hire on 雇 before hire on 賃).
  const glossPos = (idx: number) => Math.min(Math.max(idx, 0), 9);

  if (exactIdx === 0 || primary === qLower) return 10 + freqBoost;
  if (exactIdx > 0) return 20 + glossPos(exactIdx) + freqBoost;
  if (wholeIdx === 0) return 30 + freqBoost;

  if (readingExact) return 40 + freqBoost;
  if (readingPrefix) return 50 + q.length + freqBoost;

  if (wholeIdx > 0) return 80 + glossPos(wholeIdx) + freqBoost;

  return 200 + freqBoost;
}

function passesFilter(k: KanjiRow, q: string): boolean {
  if (!q) return true;
  if (k.literal === q || k.literal.startsWith(q)) return true;
  if (k.readings.some((r) => r.value === q || r.value.startsWith(q))) {
    return true;
  }

  const qLower = q.toLowerCase();
  const wordRe = new RegExp(
    `(^|[^a-z])${escapeRegExp(qLower)}([^a-z]|$)`,
    "i",
  );
  return k.meanings.some(
    (m) => m.value.toLowerCase() === qLower || wordRe.test(m.value),
  );
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length > MAX_Q) {
    return NextResponse.json(
      { error: "Query `q` must be at most 64 characters." },
      { status: 400 },
    );
  }

  const pageRaw = Number(request.nextUrl.searchParams.get("page") ?? 1);
  const sizeRaw = Number(
    request.nextUrl.searchParams.get("pageSize") ?? DEFAULT_PAGE_SIZE,
  );
  const page = Number.isFinite(pageRaw) ? Math.max(1, Math.floor(pageRaw)) : 1;
  const pageSize = Number.isFinite(sizeRaw)
    ? Math.min(Math.max(1, Math.floor(sizeRaw)), MAX_PAGE_SIZE)
    : DEFAULT_PAGE_SIZE;

  if (!q) {
    const where = { strokeCount: { gt: 0 } };
    const [total, rows] = await Promise.all([
      prisma.kanji.count({ where }),
      prisma.kanji.findMany({
        where,
        orderBy: [{ frequency: "asc" }, { literal: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          readings: {
            where: { type: { in: ["ja_on", "ja_kun"] } },
            orderBy: { id: "asc" },
          },
          meanings: {
            where: { lang: "en" },
            orderBy: { id: "asc" },
            take: 4,
          },
        },
      }),
    ]);

    return NextResponse.json({
      q,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      results: rows.map((k) => ({
        literal: k.literal,
        strokeCount: k.strokeCount,
        jlptLevel: k.jlptLevel,
        grade: k.grade,
        frequency: k.frequency,
        on: k.readings.filter((r) => r.type === "ja_on").map((r) => r.value),
        kun: k.readings.filter((r) => r.type === "ja_kun").map((r) => r.value),
        meanings: k.meanings.map((m) => m.value),
      })),
    });
  }

  const likePrefix = `${q}%`;
  const wordPattern = `\\y${escapeRegExp(q)}\\y`;

  const [literalHits, readingHits, meaningHits] = await Promise.all([
    prisma.$queryRaw<{ literal: string }[]>`
      SELECT literal
      FROM kanji
      WHERE "strokeCount" > 0
        AND (literal = ${q} OR literal LIKE ${likePrefix})
      ORDER BY (literal = ${q}) DESC, frequency ASC NULLS LAST
      LIMIT 50
    `,
    prisma.$queryRaw<{ literal: string }[]>`
      SELECT DISTINCT r."kanjiLiteral" AS literal
      FROM kanji_readings r
      JOIN kanji k ON k.literal = r."kanjiLiteral"
      WHERE k."strokeCount" > 0
        AND r.type IN ('ja_on', 'ja_kun')
        AND (r.value = ${q} OR r.value LIKE ${likePrefix})
      LIMIT 100
    `,
    prisma.$queryRaw<{ literal: string }[]>`
      SELECT DISTINCT m."kanjiLiteral" AS literal
      FROM kanji_meanings m
      JOIN kanji k ON k.literal = m."kanjiLiteral"
      WHERE k."strokeCount" > 0
        AND m.lang = 'en'
        AND (
          lower(m.value) = lower(${q})
          OR m.value ~* ${wordPattern}
        )
      LIMIT ${CANDIDATE_CAP}
    `,
  ]);

  const candidateLiterals = [
    ...new Set(
      [...literalHits, ...readingHits, ...meaningHits].map((r) => r.literal),
    ),
  ];

  if (candidateLiterals.length === 0) {
    return NextResponse.json({
      q,
      page,
      pageSize,
      total: 0,
      totalPages: 1,
      results: [],
    });
  }

  const rows = (await prisma.kanji.findMany({
    where: { literal: { in: candidateLiterals } },
    include: {
      readings: {
        where: { type: { in: ["ja_on", "ja_kun"] } },
        orderBy: { id: "asc" },
      },
      meanings: {
        where: { lang: "en" },
        orderBy: { id: "asc" },
      },
    },
  })) as KanjiRow[];

  const ranked = rows
    .filter((k) => passesFilter(k, q))
    .map((k) => ({ k, score: rankKanji(k, q) }))
    .sort(
      (a, b) =>
        a.score - b.score ||
        (a.k.frequency ?? 9999) - (b.k.frequency ?? 9999) ||
        a.k.literal.localeCompare(b.k.literal),
    );

  const total = ranked.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageRows = ranked.slice((page - 1) * pageSize, page * pageSize);

  return NextResponse.json({
    q,
    page,
    pageSize,
    total,
    totalPages,
    results: pageRows.map(({ k }) => ({
      literal: k.literal,
      strokeCount: k.strokeCount,
      jlptLevel: k.jlptLevel,
      grade: k.grade,
      frequency: k.frequency,
      on: k.readings.filter((r) => r.type === "ja_on").map((r) => r.value),
      kun: k.readings.filter((r) => r.type === "ja_kun").map((r) => r.value),
      meanings: k.meanings.slice(0, 4).map((m) => m.value),
    })),
  });
}
