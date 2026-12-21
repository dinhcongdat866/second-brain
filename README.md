<div align="center">
  <img src="public/favicon.svg" alt="Second Brain" width="120" />
  <h1>Second Brain</h1>
  <p><strong>A local-first, multiplayer research notebook with a CRDT editor, AI cells, and an agent that reads the notebook for you.</strong></p>
  <p>ProseMirror · Yjs · React 19 · FastAPI · PydanticAI · Claude</p>
  <a href="https://dinhcongdat866.github.io/second-brain/handbook/">
    <img src="https://img.shields.io/badge/Developer_Handbook-VI_%7C_EN-604bd4?style=for-the-badge" alt="Developer Handbook · VI / EN" />
  </a>
</div>

---

A cell-based notebook — think Notion meets Jupyter — built on a **hand-rolled ProseMirror
editor** and **Yjs CRDTs** for real-time, offline-first collaboration. Cells can be rich
markdown, an **AI conversation** (Claude, streaming, with RAG over your notes), or a weekly
planner. An AI cell can also run as an **agent**: it decides for itself which of the notebook's
tools to call, and shows every step it took. Everything syncs across tabs and devices and keeps
working offline.

> Built as a deep portfolio project around a rare combination: **editor engineering +
> CRDT collaboration + AI integration**. See [`documents/`](documents/) for the architecture.

<!-- TODO: add a screenshot or short demo gif here -->

**1. Main page with multiple cursor:**

<img width="1916" height="1010" alt="image" src="https://github.com/user-attachments/assets/9b2cce93-d021-46c4-a2b5-464c486b57ac" />

**2. AI Report based on Weekly planner:**

<img width="1919" height="1004" alt="image" src="https://github.com/user-attachments/assets/ae1a17ab-671f-4dee-9ebf-0270a366a578" />

**3. AI cell formatting:**

<img width="687" height="400" alt="image" src="https://github.com/user-attachments/assets/93498dcf-b082-4a06-99a4-a3c63fb327dd" />

## Why it's interesting

- **Raw ProseMirror, no Tiptap** — full control over the schema (`doc → cell → block`), custom
  NodeViews that embed React, slash menu, and a floating formatting toolbar.
- **Real CRDT collaboration** — Yjs is the source of truth; multiplayer cursors, offline edits,
  and conflict-free merge. Backed by [convergence tests](src/collab/__tests__).
- **Time-travel** — `Y.snapshot` history with restore, including the AI/planner side-data.
- **AI that knows your notebook** — streaming Claude replies with 3-tier context retrieval
  (local cells → doc → cross-doc RAG via pgvector), extended thinking, web search, vision
  (paste images), and a local **Ollama** option for privacy.
- **A tool-using agent, measured** — a Python agent loop (PydanticAI) with six read-only tools
  over the planner, documents, search and the money log, each bound to the signed-in user. The
  server reads the same Yjs documents the browser writes, decoded with pycrdt. An
  [eval](backend/evals/agent/) of 28 questions graded by a judge model scores it: Sonnet 5.5
  96.4% correct, Haiku 5.5 94.5% at about 1/17 the cost. The first bug the eval found (an English
  question answered in Vietnamese) was fixed and re-measured.
- **The same tools over MCP** — a local [MCP server](backend/mcp_server/) exposes those tools to
  Claude Desktop, Claude Code or any other MCP client, read-only and bound to one account. It
  reads the tool definitions from the in-app agent rather than repeating them.
- **Durable & private** — Postgres is the real source of truth; every AI call is billed to the
  caller's own Anthropic key, and the server holds none.

## Tech stack

| Layer | Stack |
|-------|-------|
| Editor | ProseMirror (raw), React 19, TypeScript, Zustand |
| Collaboration | Yjs, y-prosemirror, y-indexeddb, y-websocket |
| AI | Anthropic Claude SDK (streaming), PydanticAI agent with tool use, LLM-judged evals, Ollama (local), pgvector RAG |
| Backend | FastAPI, SQLAlchemy (async), Postgres + pgvector (Supabase), pycrdt, sentence-transformers |
| Build / i18n | Vite, Vitest, react-i18next (EN/VI) |
| Hosting | Vercel (frontend) · Fly.io (backend + sync relay) |

## Architecture at a glance

```mermaid
flowchart LR
  subgraph Browser
    PM[ProseMirror editor]
    Y[Yjs Y.Doc<br/>source of truth]
    R[React UI + NodeViews]
    PM <--> Y
    R <--> Y
  end
  Y <-->|real-time| WS[y-websocket relay]
  Y -->|binary state| BE[FastAPI backend]
  R -->|/anthropic proxy| BE
  R -->|/agent/run| BE
  BE --> NE[(Postgres<br/>+ pgvector)]
  BE -->|reverse-proxy| CL[Claude API]
```

Full write-up: [`documents/architecture.md`](documents/architecture.md).

## Quick start

**Prerequisites:** Node 20+ with `pnpm`, Python 3.11+, a Postgres
database (with the `vector` extension), and optionally [Ollama](https://ollama.com) for local AI.

```bash
# 1. Frontend
pnpm install
cp .env.example .env.local        # adjust URLs if needed
pnpm dev                          # → http://localhost:5173

# 2. Sync server (real-time collab) — separate terminal
pnpm dev:ws                       # → ws://localhost:1234

# 3. Backend (RAG, persistence, Claude proxy) — separate terminal
cd backend
python -m venv .venv && .venv/Scripts/activate   # (Unix: source .venv/bin/activate)
pip install -r requirements.txt
cp .env.example .env              # set DATABASE_URL (no Anthropic key — see below)
uvicorn app.main:app --reload     # → http://localhost:8000
```

The app runs **frontend-only** too — collaboration falls back to local IndexedDB, and AI/RAG
features are simply disabled until the backend is up.

### Environment variables

| Scope | Variable | Purpose |
|-------|----------|---------|
| Frontend | `VITE_BACKEND_URL` | FastAPI base URL (default `http://localhost:8000`) |
| Frontend | `VITE_WS_URL` | y-websocket relay (default `ws://localhost:1234`) |
| Frontend | `VITE_OLLAMA_URL` | local Ollama daemon (default `http://localhost:11434`) |
| Backend | `DATABASE_URL` | Postgres connection string (production runs on Supabase) |
| Backend | — | no Anthropic key: every AI call carries the caller's own via `x-user-api-key` |
| Backend | `ALLOWED_ORIGINS` | comma-separated CORS origins |

## Scripts

```bash
pnpm dev          # Vite dev server
pnpm dev:ws       # y-websocket sync relay
pnpm dev:backend  # FastAPI (Windows venv path)
pnpm test         # Vitest (CRDT convergence tests)
pnpm build        # tsc -b && vite build
pnpm lint         # ESLint
pnpm format       # Prettier
```

## Project structure

```
src/
  schema.ts        ProseMirror schema (doc → cell → block) + marks
  commands.ts      editor commands (insert / transform / select)
  collab/          Yjs setup, AI threads, snapshots, weekly plans, streaming
  plugins/         slash menu, placeholder, selection, image paste, …
  nodeViews/       React-backed cells (AI, markdown, weekly)
  components/      sidebar, toolbars, modals, language switcher
  hooks/           useNotebookEditor, useDocRegistry
  lib/             config, http, backend sync, image resize, markdown io
  i18n/            react-i18next (en / vi)
  styles/          design-system tokens + per-component CSS
backend/           FastAPI + Postgres + pgvector
  app/agent/       the agent: tools, the run loop, Yjs readers
  evals/agent/     the agent eval: cases, a made-up notebook, the runner, results
  mcp_server/      the same tools as a local MCP server
deploy/            Fly.io configs (backend + sync relay)
documents/         architecture & subsystem docs  ← start here
```

## Documentation

| Doc | What it covers |
|-----|----------------|
| [Architecture](documents/architecture.md) | System overview, data flow, key decisions |
| [Editor (ProseMirror)](documents/editor-prosemirror.md) | Schema, NodeViews, commands, plugins |
| [Collaboration (Yjs)](documents/collaboration-yjs.md) | CRDT model, sync, offline, snapshots |
| [AI](documents/ai.md) | Streaming, RAG, vision, providers, agent mode |
| [Agent eval](backend/evals/agent/README.md) | How the agent is measured, and what it scored |
| [MCP server](backend/mcp_server/README.md) | The notebook's tools for Claude Desktop, Claude Code and other MCP clients |
| [Backend](documents/backend.md) | FastAPI, persistence, RAG, reverse-proxy, images |
| [Deployment](documents/deployment.md) | Vercel + Fly.io |

## Testing

```bash
pnpm test                                   # frontend, 177 tests
cd backend && python -m pytest tests -q     # backend, 44 tests
```

CRDT correctness is covered by [convergence tests](src/collab/__tests__/convergence.test.ts):
two/three simulated peers edit concurrently and the docs must converge byte-identically.

The agent has two layers of checks. [Unit tests](backend/tests/test_agent.py) use a scripted model
and cover our own code: the tools return the right data, events arrive in order, a runaway run is
cut off, and one user cannot read another's notebook. The [eval](backend/evals/agent/) uses the
real model and covers the rest: whether it picks the right tool and gives the right answer.

## Status

Actively developed. Core editor, real-time collaboration, AI cells, RAG, a read-only agent with
its eval, and deployment are in place; see the docs for what's solid and what's still evolving.
