import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_Q = 64;
const LIMIT = 20;

type WordRow = {
  id: string;
  writings: { text: string; common: boolean; tags: string[] }[];
  readings: { text: string; common: boolean; tags: string[] }[];
  senses: {
    position: number;
    partOfSpeech: string[];
    misc: string[];
    glosses: { lang: string; text: string; type: string | null }[];
  }[];
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isCommon(word: WordRow) {
  return (
    word.writings.some((w) => w.common) || word.readings.some((r) => r.common)
  );
}

function headText(word: WordRow) {
  return (
    word.writings.find((w) => w.common)?.text ??
    word.writings[0]?.text ??
    word.readings.find((r) => r.common)?.text ??
    word.readings[0]?.text ??
    ""
  );
}

function allGlosses(word: WordRow) {
  return word.senses.flatMap((s) => s.glosses.map((g) => g.text));
}

/** Lower is better. */
function rankWord(word: WordRow, q: string): number {
  const qLower = q.toLowerCase();
  const common = isCommon(word);
  const head = headText(word);
  const glosses = allGlosses(word);
  const primary = glosses[0]?.toLowerCase() ?? "";

  const exactJp =
    word.writings.some((w) => w.text === q) ||
    word.readings.some((r) => r.text === q);
  if (exactJp) return (common ? 0 : 10) + head.length / 100;

  const prefixJp =
    word.writings.some((w) => w.text.startsWith(q)) ||
    word.readings.some((r) => r.text.startsWith(q));

  const exactGloss = glosses.some((g) => g.toLowerCase() === qLower);
  const primaryExact = primary === qLower;
  const primaryStarts =
    primary === qLower ||
    primary.startsWith(`${qLower};`) ||
    primary.startsWith(`${qLower},`) ||
    primary.startsWith(`${qLower} `) ||
    primary.startsWith(`${qLower}/`);

  const wordRe = new RegExp(`(^|[^a-z])${escapeRegExp(qLower)}([^a-z]|$)`, "i");
  const wholeWordGloss = glosses.some((g) => wordRe.test(g));

  // English: exact primary gloss on a common short word beats everything else.
  if (primaryExact && common) return 20 + head.length / 100;
  if (exactGloss && common) return 25 + head.length / 100;
  if (primaryStarts && common) return 30 + head.length / 100;
  if (primaryExact) return 35 + head.length / 100;
  if (exactGloss) return 40 + head.length / 100;

  // Japanese prefix (ねこ → 猫 before 猫又)
  if (prefixJp && common) return 50 + head.length;
  if (prefixJp) return 60 + head.length;

  if (primaryStarts) return 70 + head.length / 100;
  if (wholeWordGloss && common) return 80 + head.length / 100;
  if (wholeWordGloss) return 90 + head.length / 100;

  return 200 + head.length;
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q || q.length > MAX_Q) {
    return NextResponse.json(
      { error: "Query `q` is required (1–64 chars)." },
      { status: 400 },
    );
  }

  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? LIMIT);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(1, Math.floor(limitParam)), 50)
    : LIMIT;

  const likePrefix = `${q}%`;
  const pattern = `\\y${escapeRegExp(q)}\\y`;

  const [jpIds, glossIds] = await Promise.all([
    prisma.$queryRaw<{ wordId: string }[]>`
      SELECT DISTINCT "wordId" FROM (
        (
          SELECT "wordId", (text = ${q}) AS exact, common, LENGTH(text) AS len
          FROM writings
          WHERE text = ${q} OR text LIKE ${likePrefix}
          ORDER BY exact DESC, common DESC, len ASC
          LIMIT ${limit * 5}
        )
        UNION ALL
        (
          SELECT "wordId", (text = ${q}) AS exact, common, LENGTH(text) AS len
          FROM readings
          WHERE text = ${q} OR text LIKE ${likePrefix}
          ORDER BY exact DESC, common DESC, len ASC
          LIMIT ${limit * 5}
        )
      ) AS jp
    `,
    prisma.$queryRaw<{ wordId: string }[]>`
      SELECT DISTINCT s."wordId" AS "wordId"
      FROM glosses g
      JOIN senses s ON s.id = g."senseId"
      WHERE g.lang = 'eng'
        AND (
          lower(g.text) = lower(${q})
          OR g.text ~* ${pattern}
        )
      LIMIT ${limit * 8}
    `,
  ]);

  const candidateIds = [
    ...new Set([...jpIds, ...glossIds].map((r) => r.wordId)),
  ];

  if (candidateIds.length === 0) {
    return NextResponse.json({ q, results: [] });
  }

  const words = (await prisma.word.findMany({
    where: { id: { in: candidateIds } },
    include: {
      writings: { orderBy: [{ common: "desc" }, { text: "asc" }] },
      readings: { orderBy: [{ common: "desc" }, { text: "asc" }] },
      senses: {
        orderBy: { position: "asc" },
        include: { glosses: { orderBy: { id: "asc" } } },
      },
    },
  })) as WordRow[];

  const ranked = words
    .map((w) => ({ w, score: rankWord(w, q) }))
    .sort((a, b) => a.score - b.score || a.w.id.localeCompare(b.w.id))
    .slice(0, limit)
    .map(({ w }) => ({
      id: w.id,
      writings: w.writings.map((x) => ({
        text: x.text,
        common: x.common,
        tags: x.tags,
      })),
      readings: w.readings.map((x) => ({
        text: x.text,
        common: x.common,
        tags: x.tags,
      })),
      senses: w.senses.map((s) => ({
        partOfSpeech: s.partOfSpeech,
        misc: s.misc,
        glosses: s.glosses.map((g) => ({
          lang: g.lang,
          text: g.text,
          type: g.type,
        })),
      })),
    }));

  return NextResponse.json({ q, results: ranked });
}
