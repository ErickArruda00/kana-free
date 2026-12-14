# Kana Free

Web app for practicing **hiragana** and **katakana**: a Japanese character appears and you type its sound in romaji.

Kana practice runs in the browser. Dictionary lookup uses PostgreSQL via the Next.js API.

---

## Features

- Practice hiragana, katakana, or both in the same session
- Option to repeat or skip characters you already got right
- Instant feedback with the correct answer on mistakes
- Score counter during the session
- Interactive charts with romaji on hover / focus
- Accent columns (dakuten / handakuten) that expand on hover
- JMDict dictionary API (writings, readings, meanings)

---

## Prerequisites

- [Node.js](https://nodejs.org/) 20 or later
- npm (bundled with Node.js)
- Docker (Postgres + optional app container)

---

## Getting started

### 1. Install

```bash
npm install
cp .env.example .env
```

### 2. Start Postgres

```bash
docker network create web   # once, if it does not exist yet
docker compose up -d db
```

### 3. Create tables and import JMDict

Place the dictionary dumps in the project root (gitignored), then:

```bash
npm run db:migrate
npm run db:import        # JMDict words
npm run db:import:kanji  # KANJIDIC2 + KRAD/RADK
```

Required files: `jmdict-eng-x.x.x.json`, `kanjidic2-en-x.x.x.json`, `kradfile-x.x.x.json`, `radkfile-x.x.x.json`.
https://github.com/scriptin/jmdict-simplified

### 4. Dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Dictionary (words + kanji): `/dict`  
APIs: `GET /api/dict/search?q=食べる` · `GET /api/kanji?q=猫&page=1&pageSize=48`  
Practice pools: `GET /api/practice/kanji` · `GET /api/practice/vocab`

### Other commands

```bash
npm run build      # prisma generate + production build
npm run start      # run production build
npm run lint
npm run db:push    # push schema without a migration (dev shortcut)
```

---

## Docker (full stack)

```bash
docker network create web   # once, if needed
docker compose up --build -d
```

App: [http://localhost:3003](http://localhost:3003) · Postgres host port: **5433**

Import into the running DB from the host (with `.env` pointing at `localhost:5433`):

```bash
npm run db:import
```

---

## Stack

| Technology | Role |
| --- | --- |
| [Next.js](https://nextjs.org/) 16 | App Router + API |
| [React](https://react.dev/) 19 | UI |
| [TypeScript](https://www.typescriptlang.org/) | Static typing |
| [Tailwind CSS](https://tailwindcss.com/) 4 | Styling |
| [Prisma](https://www.prisma.io/) | ORM |
| PostgreSQL 16 | Dictionary storage |
| Docker | Containers |

---

## Project structure

```
app/                 # Routes, layout, API
components/          # Practice UI and kana charts
data/                # Kana data and charts
lib/                 # Prisma client
prisma/              # Schema and migrations
scripts/             # JMDict import
public/              # Static assets
```
