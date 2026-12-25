# Curiosity

**Curiosity — Discover something worth knowing.**

Live Demo: [https://curiosityai-two.vercel.app](https://curiosityai-two.vercel.app)

Curiosity is an AI-powered personal knowledge discovery platform built to replace passive scrolling with bite-sized and deep-dive learning tailored to each user's evolving interests.

Instead of serving static feeds or acting as a generic chatbot, Curiosity separates intelligence into three layers:

1. **Recommendation & Ranking (`backend/app/agents/recommendation_agent.py`, `backend/app/core/scoring.py`):** Tracks active dwell time, scroll depth, revisits, quick skips, and quiz accuracy to maintain short-term and long-term EMA interest profiles in MongoDB Atlas, paired with diversity-aware MMR ranking.
2. **Generative AI & Grounding (`backend/app/agents/`, `backend/app/core/groq_client.py`, `backend/app/core/wiki_client.py`):** LangGraph agents ground topics via Wikipedia's public Action API and synthesize Discover cards, 10-page interactive Knowledge guides, and conceptual quizzes via **Groq**.
3. **Dynamic Design Engine (`frontend/components/renderer/`):** Renders AI-generated structured JSON through an allowlisted editorial design system featuring **23 composable block primitives** (headings, comparisons, timelines, KaTeX equations, read-only code, tables, native SVG bar/line/scatter charts, flow/relationship/hierarchy diagrams) and topic-mapped color palettes.

---

## Core Features

- **Discover (`/discover`):** Full-screen vertical scroll-snap feed of concise concept cards with topic-matched color palettes, anti-repetition, and IndexedDB caching.
- **Knowledge (`/knowledge`):** Topic explorer that generates an interconnected **10-page horizontal carousel** structured specifically to the subject.
- **Personalize (`/personalize`):** Manage explicit interests, set *More / Neutral / Less* subject weights, inspect interaction-driven learned signals, change complexity/length/language, or reset/delete stored data.
- **Quizzes & Companions (`/characters`):** Grounded MCQs with server-side `+5 / -1` coin rewards and unlockable companion mascots (`Curio`, `Fynix`, `Ollie`, `Mochi`, `Pip`, `Bloop`).
- **Accounts & Session Isolation:** Anonymous signed sessions (`curiosity_sid`) plus email/password registration & login (`scrypt`, with `pbkdf2_sha256` verification compatibility for legacy records).
- **Fullscreen Mode & PWA:** Distraction-free reading mode and installable PWA manifest + service worker.

---

## Tech Stack

- **Frontend (`frontend/`):** Next.js 15 (App Router, Turbopack in dev), React 19, TypeScript, Tailwind CSS, Zustand, Zod, IndexedDB, KaTeX, native SVG visualizations.
- **Backend (`backend/`):** Python 3.11+ (targeted on 3.12), FastAPI, LangGraph, Pydantic v2, PyMongo, HTTPX, NumPy.
- **Database:** MongoDB Atlas (automatic index provisioning on startup via `backend/app/db/mongo.py`).
- **AI Inference:** Groq Chat Completions API (`https://api.groq.com/openai/v1`).
- **Deployment:** Unified Vercel Services configuration (`vercel.json`).

---

## Project Structure

```text
curiosity_ai/
├── frontend/          # Next.js 15 app, 23-block renderer, PWA, API proxy, Vitest & Playwright tests
├── backend/           # FastAPI API, LangGraph agents, Groq/Wikipedia clients, MongoDB repos, Pytest suite (see backend/README.md)
├── .gitignore         # Ignores env secrets, caches, build output, and generated files
├── README.md          # Complete overview, architecture, design system, setup & deployment guide
└── vercel.json        # Vercel Services config (private backend bound to PYTHON_BACKEND_URL)
```

---

## Architecture & Security

```text
Browser ──▶ Next.js Frontend (frontend/, port 3000)
                │  lib/server/python-proxy.ts (same-origin checks, forwards cookies + headers)
                ▼
            FastAPI + LangGraph Backend (backend/, port 8000, private on Vercel Services)
                ├── Interest Analysis Agent       ──▶ interactions, interest_profiles
                ├── Recommendation Agent          ──▶ concept_catalog, user_preferences, Wikipedia, Groq
                ├── Knowledge Generation Agent    ──▶ knowledge_carousels (10-page JSON guides)
                └── Quiz Generation Agent         ──▶ quizzes, quiz_attempts, coin_transactions, user_characters
```

- **Secret isolation:** `GROQ_API_KEY`, `MONGODB_URI`, `SESSION_SECRET`, and `INTERNAL_API_TOKEN` stay strictly server-side (never exposed via `NEXT_PUBLIC_`).
- **Session & auth:** Signed `HttpOnly` cookie (`curiosity_sid`), `scrypt` password hashing (with `pbkdf2_sha256` verification compatibility for legacy Atlas accounts), and per-user `user_id` isolation across every MongoDB collection.
- **Server-authoritative rewards:** Quiz answer keys live in MongoDB `quizzes`; `coin_transactions` enforces a unique `(user_id, question_key)` index so `+5 / -1` rewards cannot be duplicated or forged client-side.

### MongoDB Collections
`users`, `sessions` (TTL index on `expires_at`), `user_preferences`, `interactions` (idempotent on `(user_id, event_id)`), `interest_profiles`, `knowledge_carousels`, `quizzes`, `quiz_attempts`, `coin_transactions`, `user_characters`, and `concept_catalog`.

---

## Product Flow & Routes

| Route | Purpose |
|---|---|
| `/` | Home search & featured topics landing view |
| `/discover` | Vertical scroll-snap feed of personalized concept cards |
| `/knowledge` | Search/generate interconnected 10-page interactive topic guides |
| `/personalize` | Explicit interests, subject weights (*More / Neutral / Less*), learned signals, language & complexity controls, data reset/delete |
| `/characters` | Coin balance and unlockable companion mascots (`Curio`, `Fynix`, `Ollie`, `Mochi`, `Pip`, `Bloop`) |
| `/login`, `/register` | Optional account auth preserving prior anonymous session progress |

---

## Design System

- **9 editorial palettes:** `ivory_charcoal`, `ivory_forest`, `deep_teal_mint`, `midnight_navy`, `sage_forest`, `burgundy_cream`, `amber_umber`, `indigo_lavender`, `graphite_cyan` (mapped by topic).
- **7 composition modes:** `editorial`, `split_feature`, `comparison_board`, `data_brief`, `chronicle`, `theorem_sheet`, `concept_grid`.
- **23 allowlisted content blocks** (`frontend/components/renderer/DynamicSlideRenderer.tsx`): `heading`, `subheading`, `paragraph`, `rich_text`, `highlight`, `metric_callout`, `ordered_list`, `unordered_list`, `comparison`, `example`, `timeline`, `equation` (KaTeX), `code`, `table`, `bar_chart`, `line_chart`, `scatter_chart`, `process_flow`, `relationship_diagram`, `hierarchy_diagram`, `grid`, `divider`, `summary`.
- **Zero arbitrary HTML:** LLM output is validated against strict Pydantic v2 / Zod schemas with block-level normalization before rendering.

---

## Evaluation & Measured Results

Curiosity is evaluated across four dimensions — grounding/schema quality, recommendation adaptation, latency/reliability, and UX/accessibility:

- **Content quality & grounding:** Wikipedia-grounded facts, valid 23-block JSON schema compliance, multi-block prose per page, and conceptual MCQs strictly tied to guide text.
- **Recommendation quality:** Adaptation from dwell time, scroll depth, revisits, quick skips, and quiz accuracy without repeating recent headings.
- **Reliability & latency:** Automatic fallback when Groq or Wikipedia fails, idempotent interaction and reward writes, and fast Turbopack dev / Vercel production builds.
- **UX & accessibility:** Responsive desktop/mobile layout, keyboard-friendly navigation, distraction-free fullscreen reading, and clear error/loading states.

### Measured Results *(local run, 2026-12-25, MongoDB Atlas + Groq + Wikipedia)*

| Check | Result |
|---|---|
| Frontend typecheck (`tsc --noEmit`) | Passed |
| Frontend unit tests (`vitest run`) | **25 / 25 passed** (5 files, 10.85 s) |
| Frontend production build (`VERCEL=1 next build`) | Passed (**34 / 34** pages, **103 kB** shared First Load JS) |
| Backend tests (`pytest`) | **10 / 11 passed** (2.81 s; `test_health_and_subjects` fails without entering FastAPI lifespan in the test fixture) |
| `GET /api/health` (MongoDB Atlas ping) | `200 OK` — **584 ms** |
| `POST /api/interactions` (idempotent write + EMA update) | `200 OK` — **498 ms** |
| `POST /api/knowledge/generate` (*"How does virtual memory work?"*) | `200 OK` — **8.46 s**, model `openai/gpt-oss-120b`, **10 / 10** valid pages, **940** words, **16** distinct block types |
| `GET /api/feed?limit=5` (sequential Wiki + Groq per card) | `200 OK` — **18.65 s** *(known bottleneck; parallelizing with `asyncio.gather` is planned)* |

---

## How to Run Locally

### Prerequisites
- **Node.js** 20+ (tested on v22)
- **Python** 3.11+ (tested on 3.12)
- A **MongoDB Atlas** cluster URI
- A **Groq API key**

### 1. Clone and Configure Environment

```bash
git clone https://github.com/rahuldusa9/curiosity_ai.git
cd curiosity_ai
```

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`, then fill in your credentials:

**`backend/.env`:**
```env
ENVIRONMENT=development
APP_ORIGIN=http://localhost:3000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SESSION_SECRET=replace-with-random-hex
INTERNAL_API_TOKEN=replace-with-shared-random-hex

MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=curiosity
MONGODB_VECTOR_INDEX=concept_embedding_index

GROQ_API_KEY=gsk_your_groq_api_key_here
GROQ_BASE_URL=https://api.groq.com/openai/v1
GROQ_MODELS=openai/gpt-oss-120b,qwen/qwen3.8-27b
GROQ_TIMEOUT_SECONDS=35
```

**`frontend/.env.local`:**
```env
APP_ORIGIN=http://localhost:3000
ENVIRONMENT=development
PYTHON_BACKEND_URL=http://127.0.0.1:8000
INTERNAL_API_TOKEN=same-value-as-backend
SESSION_SECRET=same-value-as-backend

GROQ_API_KEY=gsk_your_groq_api_key_here
GROQ_BASE_URL=https://api.groq.com/openai/v1
GROQ_MODELS=openai/gpt-oss-120b,qwen/qwen3.8-27b
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=curiosity
MONGODB_VECTOR_INDEX=concept_embedding_index
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

> **Security note:** Never commit `.env` or `.env.local` files to Git or expose secrets with `NEXT_PUBLIC_`.

### 2. Start the Python Backend (Terminal 1)

Indexes are created automatically on startup and the base `concept_catalog` is seeded idempotently.

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 3. Start the Next.js Frontend (Terminal 2)

```bash
cd frontend
npm install
npx next dev --turbopack -p 3000
```

Open **http://localhost:3000** (health check: **http://localhost:3000/api/health**).

---

## Running Tests

### Backend Tests (Pytest)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\pytest.exe -v
```

### Frontend Typecheck, Lint, Unit Tests & E2E
```bash
cd frontend
npm run typecheck
npm run lint
npm test
npx playwright test
```

---

## Deploying to Vercel

Curiosity uses **Vercel Services** ([`vercel.json`](vercel.json)) to deploy both `frontend/` (Next.js) and `backend/` (Python FastAPI `app.main:app`) in one project, privately binding the backend URL into `PYTHON_BACKEND_URL`.

1. Import the repository in Vercel.
2. Add these production Environment Variables in **Vercel Project Settings → Environment Variables**:
   - `ENVIRONMENT=production`
   - `APP_ORIGIN=https://<your-domain>.vercel.app`
   - `CORS_ORIGINS=https://<your-domain>.vercel.app`
   - `MONGODB_URI`, `MONGODB_DB_NAME`, `MONGODB_VECTOR_INDEX`
   - `GROQ_API_KEY`, `GROQ_BASE_URL`, `GROQ_MODELS`
   - `SESSION_SECRET`, `INTERNAL_API_TOKEN`
   *(Do **not** set `PYTHON_BACKEND_URL` manually when using `vercel.json` Services — the service binding injects it automatically.)*
3. Deploy from the Vercel dashboard or with `vercel --prod`.

*(If your Vercel plan does not support Services, deploy `backend/` and `frontend/` as two separate Vercel projects and set `PYTHON_BACKEND_URL` on the frontend project to the deployed backend URL.)*
