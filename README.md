# 🎓 Campus Guide — Autonomous Campus Intelligence & Agentic AI Companion

> **A modern, agent-centric knowledge platform for college campuses** — reimagined from the ground up to prioritize **LangChain, LangGraph, Multi-Tenant Vector Retrieval, and Autonomous AI Agents**, stripped of legacy database migration complexity.

---

## 🧭 The Vision & Core Problem

### The Campus Information Crisis
In modern universities and colleges, students face a chaotic information ecosystem:
- **Scattered Announcements**: Important circulars are lost in WhatsApp groups, Telegram channels, bulletin boards, and buried PDF links on outdated college portals.
- **Vague & Outdated Answers**: Finding out exam dates, fee deadlines, hall-ticket rules, or event venue changes requires asking seniors or standing in administrative queues.
- **Lack of Verification**: Rumors and unverified forwarded messages spread faster than official notifications.

### The Solution
**Campus Guide** is an autonomous campus knowledge platform that bridges the gap between college administrations and students through an **intelligent, agentic conversational AI**.
- **Coordinators / Administrators** act as verified *Knowledge Curators* who publish official circulars, event announcements, schedules, and FAQs.
- **Autonomous AI Agents (LangGraph)** process, cross-reference, verify, and deliver accurate, context-aware answers to students in real time with verifiable citations.

---

## ⚡ Philosophical Pivot: Agent-First, Not CRUD-First

The previous version of this project was bogged down by complex relational migrations (Alembic), boilerplate CRUD schemas, and administrative overhead before ever reaching the true AI capabilities.

### What is Different in This Architecture:
1. **Zero Migration Headaches**:
   - No complex Alembic migration version trees to maintain or reconcile.
   - Clean, lightweight schema definition using SQLAlchemy with automatic table bootstrapping (`Base.metadata.create_all`), or document-based / vector-first storage.
2. **AI & Agents at the Core (90% Focus)**:
   - The platform is designed around **Agent Workflows, Tool Calling, Vector Search, and Memory**, rather than standard form-filling admin panels.
3. **Modular & Inspectable**:
   - Simple FastAPI backend exposing clean endpoints for ingestion and chat.
   - Lean frontend using vanilla modern JavaScript and custom CSS — lightweight, fast, with zero bundler friction (no Webpack, Vite, or Node dependency mess).

---

## 🏛️ System Concept & User Hierarchy

```
                      ┌─────────────────────────────────────┐
                      │          College / Tenant           │
                      │  (Isolated Knowledge & Policy Silo) │
                      └──────────────────┬──────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
   ┌───────────────────────────┐                   ┌───────────────────────────┐
   │     Faculty Coordinator   │                   │          Student          │
   │    (Knowledge Curator)    │                   │   (Conversational User)   │
   ├───────────────────────────┤                   ├───────────────────────────┤
   │ • Publishes Official Data │                   │ • Multi-turn Chatbot UI   │
   │ • Notices, Events, FAQs   │                   │ • Natural Language Q&A    │
   │ • Documents & Circulars   │                   │ • Source Citations        │
   └─────────────┬─────────────┘                   └─────────────┬─────────────┘
                 │                                               │
                 ▼                                               ▼
     [ Chunking & Embeddings ]                       [ LangGraph Agent Pipeline ]
                 │                                               │
                 ▼                                               │
     ┌───────────────────────┐                                   │
     │   Vector Database     │ ◄─────────────────────────────────┘
     │ (Payload Filtered RAG)│
     └───────────────────────┘
```

### 1. Multi-Tenant College Isolation
- Every document, notice, student, and query is scoped strictly to a `college_id`.
- Vector embeddings carry tenant metadata (`college_id`, `category`, `validity_date`, `department`).
- A student from *College A* can never retrieve or query data belonging to *College B*.

### 2. Faculty / Coordinator Role
- High-trust verified role responsible for inputting knowledge.
- Posts structured announcements (title, category, body, date, attachments, audience).
- Submissions trigger automated text chunking, vector embedding, and real-time indexing.

### 3. Student Role
- The end consumer interacting with the conversational AI interface.
- Asks questions naturally (e.g., *"When is the last date to submit the exam form without late fees?"*, *"Are there any cultural events this weekend?"*).
- Receives synthesis backed by direct citations to official notices.

---

## 🤖 The AI & Agentic Architecture (LangChain + LangGraph)

Simple Retrieval-Augmented Generation (naive RAG) fails in real campus environments because:
1. **Temporal Ambiguity**: A question like *"What events are happening tomorrow?"* requires real-time date awareness, not just similarity matching.
2. **Ambiguous Questions**: Students ask incomplete questions (*"Can I apply?"* requires clarifying *for what*).
3. **Outdated vs. Current Notices**: An exam notice from 2024 must not override an updated schedule for 2026.
4. **Hallucination Risk**: Generating false academic policies can severely harm a student.

### The LangGraph Agent Flow

```
                      [ User Query ]
                            │
                            ▼
                   ┌─────────────────┐
                   │  Intent Router  │
                   └────────┬────────┘
                            │
           ┌────────────────┼────────────────┐
           ▼                ▼                ▼
     [ Casual Chat ]   [ RAG Search ]   [ Tool Call ]
           │                │          (Calendar, Time,
           │                │           Directory Lookup)
           │                ▼                │
           │       ┌─────────────────┐       │
           │       │ Context Grader  │       │
           │       │  (Self-RAG)     │       │
           │       └────────┬────────┘       │
           │                │                │
           │        Is Context Relevant?     │
           │         ├── No ──► [ Query Rewriter ] ──► (Retry)
           │         └── Yes                 │
           ▼                ▼                ▼
     ┌─────────────────────────────────────────────┐
     │       Hallucination Check & Synthesizer     │
     │      (Answers with Verified Citations)      │
     └──────────────────────┬──────────────────────┘
                            │
                            ▼
                     [ Final Answer ]
```

### Core Agent Capabilities to Build:
1. **Self-Corrective RAG (CRAG)**:
   - Evaluates retrieved chunks for relevance to the student's question.
   - If retrieved chunks are inadequate, rephrases the query and searches again.
2. **Date & Temporal Awareness Tool**:
   - Injects current timestamp into agent prompts so it understands relative dates (*"this Friday"*, *"next week"*, *"yesterday's circular"*).
3. **Structured Source Citations**:
   - Responses always reference the notice title, publication date, and author coordinator.
4. **Multi-Turn Conversational Memory**:
   - Preserves session history across queries within the current session.

---

## 🎨 Design System & Aesthetic Philosophy

The frontend retains a cohesive, signature visual language:
- **Theme**: Dark Cyberpunk / Neumorphic Terminal.
- **Palette**:
  - Background: Deep Slate `#0B0F17` with subtle cyber grid lines.
  - Accent / Primary: Electric Purple `#8B5CF6` / `#A78BFA`.
  - Contrast Borders: Razor-sharp 0px borders (`border-radius: 0px` or crisp micro-radii) with neon hover glows.
  - Typography: Tech-oriented sans-serif font pairing (Space Grotesk & Inter) with monospace telemetry labels.
- **Micro-Interactions & Animations**:
  - GSAP-powered smooth entrance transitions, staggered cards, and cursor tracking.
  - Minimalistic feedback states (loader spinners, toast notifications).
- **Architecture**:
  - Static HTML + CSS + ES6 Modules.
  - Works out of the box with any lightweight static file server or FastAPI static mounting.

---

## 📁 Repository Structure

```
campus-guide/
├── README.md                      # Comprehensive system blueprint (this file)
├── .gitignore                     # Clean ignore rules (no DB locks, no env leaks)
│
├── frontend/                      # Clean UI design system
│   ├── index.html                 # Interactive landing page with feature showcase
│   ├── pages/
│   │   ├── login.html             # Multi-role authentication entry
│   │   └── register.html          # Onboarding for colleges, faculty, and students
│   ├── css/
│   │   ├── global.css             # Tokens, CSS variables, typography, cyber grid
│   │   ├── components.css         # Buttons, inputs, cards, pills, badges
│   │   ├── layout.css             # Navbars, footers, containers, hero sections
│   │   ├── home.css               # Landing page custom styles & animations
│   │   ├── auth.css               # Role-selection grids & auth forms
│   │   └── dashboard.css          # Portal base styles
│   ├── js/
│   │   ├── config.js              # Environment settings & API base URL
│   │   ├── main.js                # Global interactions & cursor follower
│   │   └── pages/
│   │       ├── home.js            # Landing page GSAP timeline animations
│   │       └── auth.js            # Dynamic role-switching auth controller
│   └── assets/                    # Icons and imagery
│
└── backend/                       # (To be implemented cleanly)
    ├── main.py                    # Lightweight FastAPI application
    ├── requirements.txt           # Modern LangChain, LangGraph, FastAPI dependencies
    ├── app/
    │   ├── core/                  # Configuration, security, database bootstrap
    │   ├── models/                # Clean SQLAlchemy models (no alembic mess)
    │   ├── schemas/               # Request/Response validation
    │   ├── agent/                 # LangGraph graph definition, nodes, edges, tools
    │   ├── vector/                # Embeddings & Vector store connectors
    │   └── routers/               # Auth, Notice Ingestion, and Chat API endpoints
```

---

## 🚀 Step-by-Step Scratch Execution Plan

When ready to build the new backend and agent pipeline:

1. **Phase 1: Environment & Lightweight Core Backend**
   - Setup Python environment with `fastapi`, `uvicorn`, `langchain`, `langgraph`, `pydantic`.
   - Setup simple SQLite / PostgreSQL database without Alembic (`Base.metadata.create_all`).
   - Implement minimal JWT auth for College, Coordinator, and Student.

2. **Phase 2: Ingestion & Vector Memory**
   - Connect embedding service (e.g., Google Gemini Embeddings / HuggingFace).
   - Ingest campus notices with metadata (`college_id`, `category`, `date`).
   - Vector store setup with payload filtering.

3. **Phase 3: The LangGraph Campus Agent**
   - Implement query router (Chit-chat vs Campus Information).
   - Build retriever node with multi-tenant filtering.
   - Build grader and hallucination check node.
   - Add temporal tools (system clock, date resolution).

4. **Phase 4: Student Chat Interface**
   - Build dedicated conversational UI matching the dark cyber theme.
   - Stream responses token-by-token with citation chips.
