-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "words" (
    "id" TEXT NOT NULL,

    CONSTRAINT "words_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writings" (
    "id" SERIAL NOT NULL,
    "wordId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "common" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "writings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "readings" (
    "id" SERIAL NOT NULL,
    "wordId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "common" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "appliesToKanji" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "senses" (
    "id" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "partOfSpeech" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "misc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "field" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dialect" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "info" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "appliesToKanji" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "appliesToKana" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "senses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "glosses" (
    "id" SERIAL NOT NULL,
    "senseId" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'eng',
    "text" TEXT NOT NULL,
    "type" TEXT,

    CONSTRAINT "glosses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "writings_text_idx" ON "writings"("text");

-- CreateIndex
CREATE INDEX "writings_common_text_idx" ON "writings"("common", "text");

-- CreateIndex
CREATE INDEX "readings_text_idx" ON "readings"("text");

-- CreateIndex
CREATE INDEX "readings_common_text_idx" ON "readings"("common", "text");

-- CreateIndex
CREATE INDEX "senses_wordId_position_idx" ON "senses"("wordId", "position");

-- CreateIndex
CREATE INDEX "glosses_text_idx" ON "glosses"("text");

-- CreateIndex
CREATE INDEX "glosses_lang_text_idx" ON "glosses"("lang", "text");

-- AddForeignKey
ALTER TABLE "writings" ADD CONSTRAINT "writings_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "readings" ADD CONSTRAINT "readings_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "senses" ADD CONSTRAINT "senses_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "glosses" ADD CONSTRAINT "glosses_senseId_fkey" FOREIGN KEY ("senseId") REFERENCES "senses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
