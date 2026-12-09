# TRIAD — The Agent Trio

**TRIAD** is a multi-agent AI Event Planner built with Next.js, TypeScript, and an independent deterministic verification engine. Instead of relying on a single monolithic prompt, TRIAD coordinates three distinct agents—**Mastermind**, **Workhorse**, and **Devil's Advocate**—through a bounded critique-and-revision loop.

---

## Problem Statement

Single-pass AI event planners frequently generate plausible-sounding prose that hides real operational failures: budgets that silently exceed limits due to floating-point drift, overlapping event-day schedules, inverted task dependency deadlines, or missing contingency reserves. TRIAD solves this by separating strategic planning, operational computation, and adversarial verification into distinct, schema-validated modules backed by deterministic checks.

---

## Solution Architecture

- **Frontend (`src/app/`, `src/components/`)**: Four-stage Next.js App Router interface with warm charcoal/champagne/sage liquid glassmorphism, accessible light/dark theme switching, live NDJSON execution streaming, and an interactive planning dashboard.
- **Server Orchestration (`src/agents/orchestrator.ts`)**: Executes the three-agent pipeline over `POST /api/plan` using streaming NDJSON updates (`application/x-ndjson`) or standard JSON responses.
- **Deterministic Core (`src/lib/currency.ts`, `src/lib/validation.ts`)**: Runs integer-cent arithmetic (`toCents`, `allocateCentsByPercentages`, `calculateCostPerGuestCents`) and independent invariant checks (budget caps, schedule conflict detection, DFS dependency cycle & due-date ordering checks, calendar date validation, and checklist completeness).
- **Gemini + Deterministic Fallback (`src/agents/geminiClient.ts`)**: Uses `@google/genai` strictly server-side when `GEMINI_API_KEY` is present, with timeout protection, Zod schema validation, and transparent fallback to domain-calibrated deterministic planning when unavailable.

---

## Three-Agent Responsibilities

1. **Agent 01 — Mastermind (`src/agents/mastermind.ts`)**:
   - Analyzes event type, date runway, guest count, and budget.
   - Produces a strategic planning summary, acyclic dependency-linked tasks, pre-event milestone timeline, percentage-based budget categories, and explicit assumptions.
2. **Agent 02 — Workhorse (`src/agents/workhorse.ts`)**:
   - Translates Mastermind's strategy into a chronological event-day schedule (`HH:MM`), exact integer-cent budget breakdown, cost-per-guest calculation, dated checklist items, resource estimates, and cost-saving alternatives.
3. **Agent 03 — Devil's Advocate (`src/agents/devilsAdvocate.ts`)**:
   - Independently audits Mastermind's and Workhorse's outputs alongside the deterministic validation report.
   - Flags budget overruns, schedule overlaps, missing contingency buffers, tight turnaround gaps, dependency violations, and preparation/logistical risks.
   - Can **REJECT** a flawed plan and dispatch targeted `correctionRequests` to `mastermind` and/or `workhorse`.

---

## Agent Workflow

1. **Input Validation**: `POST /api/plan` validates event type, calendar date, positive guest count, and positive budget via Zod + `validateEventDate`.
2. **Cycle Start (`cycle = 1..3`)**:
   - **Mastermind** generates or revises the strategic plan.
   - **Workhorse** builds the chronological schedule, cent-accurate budget, and dated checklist.
   - **Deterministic Validator** runs 7 mandatory invariant checks independently of the agents.
   - **Devil's Advocate** audits the combined output + deterministic results.
3. **Decision Gate**:
   - If `APPROVED` and deterministic checks pass → publishes plan as `verified`.
   - If `REJECTED` and `cycle < 3` → routes `correctionRequests` back to responsible agent(s) for the next cycle.
   - If `cycle === 3` is reached without full approval → stops loop safely and publishes with explicit `conditional-warning` or `unverified` status (never falsely labelled approved).

---

## Key Features

- **Four Dedicated Pages**:
  - `/` — Landing overview with expandable agent architecture cards
  - `/configure` — Validated event configuration with live per-guest preview & contextual advice
  - `/command-centre` — Real-time NDJSON streaming status, collaboration cycles, and live activity log
  - `/dashboard` — Interactive tabs for Overview, Schedule (with live conflict detection), Budget (SVG chart + editable cent ledger), Checklist (with **Hold-to-Delete** + keyboard confirmation), Risk Assessment, and Agent Audit
- **Signature Interactions**:
  - **Liquid Navigation Menu** with animated expand/collapse and responsive mobile drawer
  - **Theme Switch** (persisted warm charcoal dark / warm alabaster light without blue or purple)
  - **Hold-to-Delete** with pointer progress bar, premature-release cancellation, and keyboard fallback
  - **Share Bloom** with sanitized public link generation (explicitly strips private organizer notes), clipboard feedback, native Web Share API, and JSON export

---

## Technology Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript 5
- **Styling & Icons**: Tailwind CSS v4, CSS custom properties, `lucide-react`
- **Validation & AI**: `zod`, `@google/genai`
- **Testing & Quality**: Vitest, ESLint, TypeScript (`tsc --noEmit`)

---

## Setup Instructions

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional for Gemini Live; works out-of-the-box with deterministic fallback)
cp .env.example .env

# 3. Start development server
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `GEMINI_API_KEY` | No | — | Server-side Google Gemini API key. Never exposed to the browser. If omitted or unavailable, TRIAD uses its deterministic engine and discloses `executionMode: "deterministic-fallback"`. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model ID used by server-side agents. |
| `NEXT_PUBLIC_DEFAULT_CURRENCY` | No | `USD` | Default display currency option. |
| `TRUST_PROXY_HEADERS` | No | `false` | Set to `true` only behind a trusted reverse proxy that overwrites forwarding headers; when `false`, `X-Forwarded-For` is ignored to prevent rate-limit spoofing. |

---

## Testing Instructions

```bash
# Run unit and integration tests
npm test

# Run TypeScript type check
npm run typecheck

# Run ESLint
npm run lint

# Build production bundle
npm run build
```

---

## Deployment Instructions

1. Provision a Node.js 20+ hosting environment (e.g., Vercel, Railway, Render, or Docker container).
2. Set `GEMINI_API_KEY` in the platform's server environment secrets if live Gemini execution is desired.
3. Run `npm run build` followed by `npm run start`.

---

## Agent Prompts

All exact system and user prompt templates used by Mastermind, Workhorse, and Devil's Advocate are preserved in [`docs/PROMPTS.md`](docs/PROMPTS.md) and implemented in [`src/agents/prompts.ts`](src/agents/prompts.ts).

---

## Known Limitations

- **Single-Instance Rate Limiting**: `SlidingWindowRateLimiter` (`src/lib/rateLimit.ts`) operates in Node process memory as a single-instance / development limiter. Multi-instance or serverless deployments require an external/edge rate limiter at the ingress layer.
- **Client-Side Persistence**: Generated plans are stored in browser `localStorage` and shareable links encode a sanitized JSON snapshot in the URL query parameter rather than using a remote database.
- **Single-Day Schedule Format**: The chronological schedule models a single event day (`HH:MM` 24-hour intervals); multi-day conferences are represented through pre-event milestone phases plus a primary event-day run-of-show.
- **Live Gemini Latency**: Enabling `GEMINI_API_KEY` introduces external model latency (22s per-agent timeout guard), after which individual failed calls fall back transparently to the deterministic engine.
