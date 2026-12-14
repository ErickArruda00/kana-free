/**
 * Import KANJIDIC2 + KRADFILE + RADKFILE into PostgreSQL.
 *
 * Usage:
 *   npx tsx scripts/import-kanji.ts
 *
 * Expects in project root (or pass paths as args):
 *   kanjidic2-en-3.6.2.json
 *   radkfile-3.6.2.json
 *   kradfile-3.6.2.json
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type Codepoint = { type: string; value: string };
type Reading = {
  type: string;
  onType: string | null;
  status: string | null;
  value: string;
};
type Meaning = { lang: string; value: string };
type Character = {
  literal: string;
  codepoints?: Codepoint[];
  misc?: {
    grade?: number | null;
    strokeCounts?: number[];
    frequency?: number | null;
    jlptLevel?: number | null;
  };
  readingMeaning?: {
    groups?: { readings?: Reading[]; meanings?: Meaning[] }[];
    nanori?: string[];
  };
};

type KanjidicFile = {
  version: string;
  characters: Character[];
};

type RadkFile = {
  version: string;
  radicals: Record<
    string,
    { strokeCount: number | null; code: string | null; kanji: string[] }
  >;
};

type KradFile = {
  version: string;
  kanji: Record<string, string[]>;
};

const BATCH = 500;
const prisma = new PrismaClient();

function resolvePath(arg: string | undefined, fallback: string) {
  return path.resolve(arg ?? path.join(process.cwd(), fallback));
}

async function main() {
  const kanjidicPath = resolvePath(process.argv[2], "kanjidic2-en-3.6.2.json");
  const radkPath = resolvePath(process.argv[3], "radkfile-3.6.2.json");
  const kradPath = resolvePath(process.argv[4], "kradfile-3.6.2.json");

  console.log("Reading source files …");
  const [kanjidicRaw, radkRaw, kradRaw] = await Promise.all([
    readFile(kanjidicPath, "utf8"),
    readFile(radkPath, "utf8"),
    readFile(kradPath, "utf8"),
  ]);

  const kanjidic = JSON.parse(kanjidicRaw) as KanjidicFile;
  const radk = JSON.parse(radkRaw) as RadkFile;
  const krad = JSON.parse(kradRaw) as KradFile;

  const characters = kanjidic.characters ?? [];
  const radicalEntries = Object.entries(radk.radicals ?? {});
  const kradEntries = Object.entries(krad.kanji ?? {});

  console.log(
    `KANJIDIC2 ${kanjidic.version}: ${characters.length} chars | RADK ${radicalEntries.length} radicals | KRAD ${kradEntries.length} kanji`,
  );

  console.log("Clearing kanji tables …");
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE kanji_components, kanji_meanings, kanji_readings, kanji, radicals
    RESTART IDENTITY CASCADE
  `);

  // 1) Radicals (RADKFILE)
  console.log("Importing radicals …");
  for (let i = 0; i < radicalEntries.length; i += BATCH) {
    const chunk = radicalEntries.slice(i, i + BATCH).map(([character, info]) => ({
      character,
      strokeCount: info.strokeCount ?? null,
      code: info.code ?? null,
    }));
    await prisma.radical.createMany({ data: chunk });
  }

  // 2) Kanji + readings + meanings (KANJIDIC2)
  console.log("Importing kanjidic …");
  const started = Date.now();
  let imported = 0;

  for (let i = 0; i < characters.length; i += BATCH) {
    const chunk = characters.slice(i, i + BATCH);

    await prisma.kanji.createMany({
      data: chunk.map((c) => {
        const ucs = c.codepoints?.find((cp) => cp.type === "ucs")?.value ?? null;
        return {
          literal: c.literal,
          ucs,
          grade: c.misc?.grade ?? null,
          strokeCount: c.misc?.strokeCounts?.[0] ?? 0,
          frequency: c.misc?.frequency ?? null,
          jlptLevel: c.misc?.jlptLevel ?? null,
        };
      }),
      skipDuplicates: true,
    });

    const readings = chunk.flatMap((c) => {
      const groups = c.readingMeaning?.groups ?? [];
      const fromGroups = groups.flatMap((g) =>
        (g.readings ?? []).map((r) => ({
          kanjiLiteral: c.literal,
          type: r.type,
          value: r.value,
          onType: r.onType,
          status: r.status,
        })),
      );
      const nanori = (c.readingMeaning?.nanori ?? []).map((value) => ({
        kanjiLiteral: c.literal,
        type: "nanori",
        value,
        onType: null as string | null,
        status: null as string | null,
      }));
      return [...fromGroups, ...nanori];
    });
    if (readings.length) {
      await prisma.kanjiReading.createMany({ data: readings });
    }

    const meanings = chunk.flatMap((c) =>
      (c.readingMeaning?.groups ?? []).flatMap((g) =>
        (g.meanings ?? []).map((m) => ({
          kanjiLiteral: c.literal,
          lang: m.lang || "en",
          value: m.value,
        })),
      ),
    );
    if (meanings.length) {
      await prisma.kanjiMeaning.createMany({ data: meanings });
    }

    imported += chunk.length;
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    const pct = ((imported / characters.length) * 100).toFixed(1);
    process.stdout.write(
      `\rImported kanji ${imported}/${characters.length} (${pct}%) in ${elapsed}s`,
    );
  }
  console.log("");

  // 3) Stub kanji present in KRAD but missing from KANJIDIC2
  const existing = new Set(characters.map((c) => c.literal));
  const missingLiterals = kradEntries
    .map(([literal]) => literal)
    .filter((literal) => !existing.has(literal));

  if (missingLiterals.length) {
    console.log(`Creating ${missingLiterals.length} stub kanji from KRAD …`);
    for (let i = 0; i < missingLiterals.length; i += BATCH) {
      await prisma.kanji.createMany({
        data: missingLiterals.slice(i, i + BATCH).map((literal) => ({
          literal,
          strokeCount: 0,
        })),
        skipDuplicates: true,
      });
    }
  }

  // Ensure every radical referenced by KRAD exists
  const radicalSet = new Set(radicalEntries.map(([c]) => c));
  const missingRadicals = [
    ...new Set(kradEntries.flatMap(([, parts]) => parts)),
  ].filter((r) => !radicalSet.has(r));
  if (missingRadicals.length) {
    console.log(`Creating ${missingRadicals.length} stub radicals from KRAD …`);
    await prisma.radical.createMany({
      data: missingRadicals.map((character) => ({ character })),
      skipDuplicates: true,
    });
  }

  // 4) Components (KRADFILE)
  console.log("Importing kanji components …");
  let componentCount = 0;
  for (let i = 0; i < kradEntries.length; i += BATCH) {
    const chunk = kradEntries.slice(i, i + BATCH);
    const rows = chunk.flatMap(([literal, parts]) =>
      [...new Set(parts)].map((radicalCharacter) => ({
        kanjiLiteral: literal,
        radicalCharacter,
      })),
    );
    if (rows.length) {
      await prisma.kanjiComponent.createMany({
        data: rows,
        skipDuplicates: true,
      });
      componentCount += rows.length;
    }
    process.stdout.write(
      `\rComponents ${Math.min(i + BATCH, kradEntries.length)}/${kradEntries.length}`,
    );
  }
  console.log(`\nLinked ${componentCount} kanji↔radical pairs`);

  const [kanjiCount, readingCount, meaningCount, radicalCount, componentRows] =
    await Promise.all([
      prisma.kanji.count(),
      prisma.kanjiReading.count(),
      prisma.kanjiMeaning.count(),
      prisma.radical.count(),
      prisma.kanjiComponent.count(),
    ]);

  console.log("Done.", {
    kanji: kanjiCount,
    readings: readingCount,
    meanings: meaningCount,
    radicals: radicalCount,
    components: componentRows,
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
