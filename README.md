# Event Planner — The Agent Trio (AI Event Planning Assistant)

An AI-powered event planning workspace built for **PromptWars x Syntax Squad**, enabling organizers to plan **college fests, workshops, birthdays, weddings, and community events** with **zero-cost tool-calling agents**, **BYOK (Bring Your Own Key) Gemini support**, **100% auto-balanced budgets**, and **Firebase Auth + Firestore sync**.

## The Agent Trio Architecture
Three specialized agents collaborate sequentially and iteratively to verify every plan before delivery:
1. **Mastermind** (`decompose_event_goal`, `set_constraints`): Breaks down the event prompt into Schedule, Budget Split, and Checklist sub-tasks and locks operational rules (100% budget integrity, 5–10% contingency buffer, inclusivity mandates).
2. **Workhorse** (`build_budget_split`, `generate_schedule`, `build_checklist`, `repair_budget_allocation`, `resolve_schedule_clash`, `patch_checklist_inclusivity`): Drafts the schedule, budget breakdown, and vendor checklist, and repairs any issues sent back.
3. **Devil's Advocate** (`audit_budget_overspend_and_buffer`, `audit_schedule_clashes_and_dates`, `audit_checklist_and_inclusivity`, `reject_and_bounce_to_workhorse`, `devils_advocate_signoff`): Audits drafts for overspending, overlapping timestamps, and missing accessibility/dietary checks, sending defects back to Workhorse for a second-round fix.

## Key Features
- **Zero-Cost Offline Mode + BYOK Online Mode**:
  - Works out of the box at **$0 cost** using the deterministic tool-calling Agent Trio and intent-driven regex command engine (`lib/agentTrioEngine.ts`, `lib/intentEngine.ts`).
  - Supports **Bring Your Own Key (BYOK)** in the UI (`components/ByokSettingsModal.tsx`), stored locally in the browser and forwarded per request to `/api/event-ai`.
- **Unified Agent Command Center (`components/AgentCommandChat.tsx`)**: Interactive chat interface for natural-language planning, task additions, and live risk audits.
- **Dynamic Budget Engine (`components/BudgetModule.tsx`)**: Auto-balances category allocations to 100%, enforces a 5–10% emergency contingency buffer, tracks actual vs. planned spend across USD/INR/EUR/GBP, and exports CSV/JSON.
- **Chronological Run-Sheet & Vendor Matrix (`components/TimelineModule.tsx`, `components/VendorModule.tsx`)**: Date-calibrated milestones with `.ics` calendar export, debounced vendor search, and inclusivity vetting questions.
- **Firebase Auth & Offline-First Repository Pattern (`lib/firebase.ts`, `lib/localRepository.ts`, `lib/repository.ts`)**: Supports Email/Password (with verification & password reset), Google Sign-In, and Anonymous Guest Mode, backed by LocalStorage CRUD + Firestore offline sync queue.
- **Accessibility & Security**: WCAG 2.1 AA high-contrast mode, Light/Dark themes, font scaling, XSS sanitization, and `<user_event_context>` prompt-injection isolation.

## Project Structure
```text
├── app/
│   ├── api/event-ai/route.ts    # Server-side Gemini & zero-cost Agent Trio API route
│   ├── globals.css              # Tailwind CSS v4 + WCAG focus-visible & reduced-motion styles
│   ├── layout.tsx               # App layout & Google Fonts
│   └── page.tsx                 # Entry point
├── components/
│   ├── AuthGateScreen.tsx       # Animated Email/Google/Guest authentication screen
│   ├── AgentCommandChat.tsx     # Unified Agent Trio command chat interface
│   ├── AgentTrioPanel.tsx       # Tool-calling Mastermind/Workhorse/Devil's Advocate log
│   ├── BudgetModule.tsx         # 100%-balanced budget sliders & CSV/JSON export
│   ├── ByokSettingsModal.tsx    # Online (BYOK) vs Offline Regex Engine modal
│   ├── DiagnosticsModal.tsx     # Runtime self-test suite modal
│   ├── IdeaStudioModule.tsx     # Themes, color swatches, dietary menus & activities
│   ├── ProjectsAndPrefsPanel.tsx# Saved Projects & Preferences CRUD + Sync Queue
│   ├── TimelineModule.tsx       # Date-calibrated run-sheet & .ics export
│   ├── TopHeader.tsx            # Simplified 4-tab navigation & theme/currency bar
│   └── VendorModule.tsx         # Debounced vendor checklist & vetting matrix
├── lib/
│   ├── agentTrioEngine.ts       # Zero-cost tool-calling Mastermind/Workhorse/Devil's Advocate engine
│   ├── constants.ts             # Event presets, currencies, inclusivity tags
│   ├── diagnostics.ts           # Runtime self-test assertions
│   ├── firebase.ts              # Firebase Auth, Firestore & Analytics setup (env-driven)
│   ├── intentEngine.ts          # Intent-driven regex command parser
│   ├── localRepository.ts       # Browser LocalStorage CRUD + offline sync queue
│   ├── repository.ts            # Unified Local + Firestore repository facade
│   └── utils.ts                 # Budget math, sanitization, schema repair & exports
├── types/event.ts               # Strict TypeScript domain models
├── firestore.rules              # Hardened Firestore security rules
├── firebase.json                # Hosting & Firestore rules config (no project IDs/keys)
├── Dockerfile                   # Multi-stage standalone Node 20 container for Cloud Run
└── .env.example                 # Environment variable template (copy to .env.local)
```

## Getting Started
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your own Firebase web credentials (optional for Guest/Offline mode) and/or `GEMINI_API_KEY` (optional; BYOK or $0 offline mode works without it).
3. Run tests:
   ```bash
   npm test
   ```
4. Start development server:
   ```bash
   npm run dev
   ```
