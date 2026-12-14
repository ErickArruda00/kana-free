import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_Q = 64;
const LIMIT = 20;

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

  // Exact match first (fastest path via B-tree), then prefix.
  const [exactWritings, exactReadings, prefixWritings, prefixReadings] =
    await Promise.all([
      prisma.writing.findMany({
        where: { text: q },
        orderBy: [{ common: "desc" }, { text: "asc" }],
        take: limit,
        select: { wordId: true, text: true, common: true },
      }),
      prisma.reading.findMany({
        where: { text: q },
        orderBy: [{ common: "desc" }, { text: "asc" }],
        take: limit,
        select: { wordId: true, text: true, common: true },
      }),
      prisma.writing.findMany({
        where: { text: { startsWith: q }, NOT: { text: q } },
        orderBy: [{ common: "desc" }, { text: "asc" }],
        take: limit,
        select: { wordId: true, text: true, common: true },
      }),
      prisma.reading.findMany({
        where: { text: { startsWith: q }, NOT: { text: q } },
        orderBy: [{ common: "desc" }, { text: "asc" }],
        take: limit,
        select: { wordId: true, text: true, common: true },
      }),
    ]);

  const rankedIds: string[] = [];
  const seen = new Set<string>();
  for (const row of [
    ...exactWritings,
    ...exactReadings,
    ...prefixWritings,
    ...prefixReadings,
  ]) {
    if (seen.has(row.wordId)) continue;
    seen.add(row.wordId);
    rankedIds.push(row.wordId);
    if (rankedIds.length >= limit) break;
  }

  // Fallback: English gloss contains (slower; only if little JP hit)
  if (rankedIds.length < Math.min(5, limit)) {
    const glossHits = await prisma.gloss.findMany({
      where: {
        lang: "eng",
        text: { contains: q, mode: "insensitive" },
      },
      take: limit,
      select: { sense: { select: { wordId: true } } },
    });
    for (const hit of glossHits) {
      const id = hit.sense.wordId;
      if (seen.has(id)) continue;
      seen.add(id);
      rankedIds.push(id);
      if (rankedIds.length >= limit) break;
    }
  }

  if (rankedIds.length === 0) {
    return NextResponse.json({ q, results: [] });
  }

  const words = await prisma.word.findMany({
    where: { id: { in: rankedIds } },
    include: {
      writings: { orderBy: [{ common: "desc" }, { text: "asc" }] },
      readings: { orderBy: [{ common: "desc" }, { text: "asc" }] },
      senses: {
        orderBy: { position: "asc" },
        include: { glosses: { orderBy: { id: "asc" } } },
      },
    },
  });

  const byId = new Map(words.map((w) => [w.id, w]));
  const results = rankedIds
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((w) => ({
      id: w!.id,
      writings: w!.writings.map((x) => ({
        text: x.text,
        common: x.common,
        tags: x.tags,
      })),
      readings: w!.readings.map((x) => ({
        text: x.text,
        common: x.common,
        tags: x.tags,
      })),
      senses: w!.senses.map((s) => ({
        partOfSpeech: s.partOfSpeech,
        misc: s.misc,
        glosses: s.glosses.map((g) => ({
          lang: g.lang,
          text: g.text,
          type: g.type,
        })),
      })),
    }));

  return NextResponse.json({ q, results });
}
