import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const LIMIT = 48;

export async function GET(request: NextRequest) {
  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? LIMIT);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(1, Math.floor(limitRaw)), 80)
    : LIMIT;

  const rows = await prisma.$queryRaw<{ literal: string }[]>`
    SELECT literal
    FROM kanji
    WHERE "strokeCount" > 0
      AND (
        "jlptLevel" IS NOT NULL
        OR frequency IS NOT NULL
      )
      AND EXISTS (
        SELECT 1 FROM kanji_meanings m
        WHERE m."kanjiLiteral" = kanji.literal AND m.lang = 'en'
      )
    ORDER BY random()
    LIMIT ${limit}
  `;

  if (rows.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const literals = rows.map((r) => r.literal);
  const kanji = await prisma.kanji.findMany({
    where: { literal: { in: literals } },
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
  });

  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));

  return NextResponse.json({
    items: literals
      .map((literal) => byLiteral.get(literal))
      .filter(Boolean)
      .map((k) => ({
        literal: k!.literal,
        on: k!.readings.filter((r) => r.type === "ja_on").map((r) => r.value),
        kun: k!.readings.filter((r) => r.type === "ja_kun").map((r) => r.value),
        meanings: k!.meanings.map((m) => m.value),
        jlptLevel: k!.jlptLevel,
      })),
  });
}
