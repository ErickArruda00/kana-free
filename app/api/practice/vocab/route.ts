import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const LIMIT = 48;

export async function GET(request: NextRequest) {
  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? LIMIT);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(1, Math.floor(limitRaw)), 80)
    : LIMIT;

  const ids = await prisma.$queryRaw<{ wordId: string }[]>`
    SELECT w."wordId" AS "wordId"
    FROM writings w
    WHERE w.common = true
      AND EXISTS (
        SELECT 1
        FROM senses s
        JOIN glosses g ON g."senseId" = s.id
        WHERE s."wordId" = w."wordId" AND g.lang = 'eng'
      )
    ORDER BY random()
    LIMIT ${limit}
  `;

  if (ids.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const wordIds = ids.map((r) => r.wordId);
  const words = await prisma.word.findMany({
    where: { id: { in: wordIds } },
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

  return NextResponse.json({
    items: wordIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((w) => {
        const head =
          w!.writings.find((x) => x.common)?.text ??
          w!.writings[0]?.text ??
          w!.readings[0]?.text ??
          "";
        const reading =
          w!.readings.find((x) => x.common)?.text ?? w!.readings[0]?.text ?? "";
        const glosses = w!.senses
          .flatMap((s) => s.glosses.filter((g) => g.lang === "eng"))
          .map((g) => g.text)
          .slice(0, 3);
        return {
          id: w!.id,
          head,
          reading,
          gloss: glosses[0] ?? "",
          glosses,
        };
      })
      .filter((item) => item.head && item.gloss),
  });
}
