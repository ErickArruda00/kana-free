-- CreateTable
CREATE TABLE "kanji" (
    "literal" TEXT NOT NULL,
    "ucs" TEXT,
    "grade" INTEGER,
    "strokeCount" INTEGER NOT NULL,
    "frequency" INTEGER,
    "jlptLevel" INTEGER,

    CONSTRAINT "kanji_pkey" PRIMARY KEY ("literal")
);

-- CreateTable
CREATE TABLE "kanji_readings" (
    "id" SERIAL NOT NULL,
    "kanjiLiteral" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "onType" TEXT,
    "status" TEXT,

    CONSTRAINT "kanji_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kanji_meanings" (
    "id" SERIAL NOT NULL,
    "kanjiLiteral" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'en',
    "value" TEXT NOT NULL,

    CONSTRAINT "kanji_meanings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "radicals" (
    "character" TEXT NOT NULL,
    "strokeCount" INTEGER,
    "code" TEXT,

    CONSTRAINT "radicals_pkey" PRIMARY KEY ("character")
);

-- CreateTable
CREATE TABLE "kanji_components" (
    "kanjiLiteral" TEXT NOT NULL,
    "radicalCharacter" TEXT NOT NULL,

    CONSTRAINT "kanji_components_pkey" PRIMARY KEY ("kanjiLiteral","radicalCharacter")
);

-- CreateIndex
CREATE INDEX "kanji_strokeCount_idx" ON "kanji"("strokeCount");

-- CreateIndex
CREATE INDEX "kanji_jlptLevel_idx" ON "kanji"("jlptLevel");

-- CreateIndex
CREATE INDEX "kanji_frequency_idx" ON "kanji"("frequency");

-- CreateIndex
CREATE INDEX "kanji_readings_value_idx" ON "kanji_readings"("value");

-- CreateIndex
CREATE INDEX "kanji_readings_type_value_idx" ON "kanji_readings"("type", "value");

-- CreateIndex
CREATE INDEX "kanji_readings_kanjiLiteral_idx" ON "kanji_readings"("kanjiLiteral");

-- CreateIndex
CREATE INDEX "kanji_meanings_value_idx" ON "kanji_meanings"("value");

-- CreateIndex
CREATE INDEX "kanji_meanings_lang_value_idx" ON "kanji_meanings"("lang", "value");

-- CreateIndex
CREATE INDEX "kanji_meanings_kanjiLiteral_idx" ON "kanji_meanings"("kanjiLiteral");

-- CreateIndex
CREATE INDEX "radicals_strokeCount_idx" ON "radicals"("strokeCount");

-- CreateIndex
CREATE INDEX "kanji_components_radicalCharacter_idx" ON "kanji_components"("radicalCharacter");

-- AddForeignKey
ALTER TABLE "kanji_readings" ADD CONSTRAINT "kanji_readings_kanjiLiteral_fkey" FOREIGN KEY ("kanjiLiteral") REFERENCES "kanji"("literal") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kanji_meanings" ADD CONSTRAINT "kanji_meanings_kanjiLiteral_fkey" FOREIGN KEY ("kanjiLiteral") REFERENCES "kanji"("literal") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kanji_components" ADD CONSTRAINT "kanji_components_kanjiLiteral_fkey" FOREIGN KEY ("kanjiLiteral") REFERENCES "kanji"("literal") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kanji_components" ADD CONSTRAINT "kanji_components_radicalCharacter_fkey" FOREIGN KEY ("radicalCharacter") REFERENCES "radicals"("character") ON DELETE CASCADE ON UPDATE CASCADE;
