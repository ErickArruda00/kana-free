/**
 * Import JMDict JSON into PostgreSQL via Prisma.
 *
 * Usage:
 *   npx tsx scripts/import-jmdict.ts [path-to-json]
 *
 * Default path: ./jmdict-eng-3.6.2.json
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type JmdictGloss = {
  lang: string;
  gender: string | null;
  type: string | null;
  text: string;
};

type JmdictSense = {
  partOfSpeech: string[];
  appliesToKanji: string[];
  appliesToKana: string[];
  field: string[];
  dialect: string[];
  misc: string[];
  info: string[];
  gloss: JmdictGloss[];
};

type JmdictKanji = {
  common: boolean;
  text: string;
  tags: string[];
};

type JmdictKana = {
  common: boolean;
  text: string;
  tags: string[];
  appliesToKanji: string[];
};

type JmdictWord = {
  id: string;
  kanji: JmdictKanji[];
  kana: JmdictKana[];
  sense: JmdictSense[];
};

type JmdictFile = {
  version: string;
  words: JmdictWord[];
};

const BATCH = 1000;
const prisma = new PrismaClient();

async function main() {
  const fileArg = process.argv[2];
  const filePath = path.resolve(
    fileArg ?? path.join(process.cwd(), "jmdict-eng-3.6.2.json"),
  );

  console.log(`Reading ${filePath} …`);
  const raw = await readFile(filePath, "utf8");
  const data = JSON.parse(raw) as JmdictFile;
  const words = data.words ?? [];
  console.log(`JMDict ${data.version}: ${words.length} entries`);

  console.log("Clearing existing dictionary tables …");
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE glosses, senses, readings, writings, words RESTART IDENTITY CASCADE
  `);

  let imported = 0;
  const started = Date.now();

  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);

    await prisma.word.createMany({
      data: chunk.map((w) => ({ id: w.id })),
      skipDuplicates: true,
    });

    const writings = chunk.flatMap((w) =>
      (w.kanji ?? []).map((k) => ({
        wordId: w.id,
        text: k.text,
        common: Boolean(k.common),
        tags: k.tags ?? [],
      })),
    );
    if (writings.length) {
      await prisma.writing.createMany({ data: writings });
    }

    const readings = chunk.flatMap((w) =>
      (w.kana ?? []).map((k) => ({
        wordId: w.id,
        text: k.text,
        common: Boolean(k.common),
        tags: k.tags ?? [],
        appliesToKanji: k.appliesToKanji ?? [],
      })),
    );
    if (readings.length) {
      await prisma.reading.createMany({ data: readings });
    }

    const senses = chunk.flatMap((w) =>
      (w.sense ?? []).map((s, sIdx) => ({
        id: `${w.id}:${sIdx}`,
        wordId: w.id,
        position: sIdx,
        partOfSpeech: s.partOfSpeech ?? [],
        misc: s.misc ?? [],
        field: s.field ?? [],
        dialect: s.dialect ?? [],
        info: s.info ?? [],
        appliesToKanji: s.appliesToKanji ?? [],
        appliesToKana: s.appliesToKana ?? [],
      })),
    );
    if (senses.length) {
      await prisma.sense.createMany({ data: senses });
    }

    const glosses = chunk.flatMap((w) =>
      (w.sense ?? []).flatMap((s, sIdx) =>
        (s.gloss ?? []).map((g) => ({
          senseId: `${w.id}:${sIdx}`,
          lang: g.lang || "eng",
          text: g.text,
          type: g.type,
        })),
      ),
    );
    if (glosses.length) {
      await prisma.gloss.createMany({ data: glosses });
    }

    imported += chunk.length;
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    const pct = ((imported / words.length) * 100).toFixed(1);
    process.stdout.write(
      `\rImported ${imported}/${words.length} (${pct}%) in ${elapsed}s`,
    );
  }

  console.log("\nDone.");
  const [wordCount, writingCount, readingCount, senseCount, glossCount] =
    await Promise.all([
      prisma.word.count(),
      prisma.writing.count(),
      prisma.reading.count(),
      prisma.sense.count(),
      prisma.gloss.count(),
    ]);

  console.log({
    words: wordCount,
    writings: writingCount,
    readings: readingCount,
    senses: senseCount,
    glosses: glossCount,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
