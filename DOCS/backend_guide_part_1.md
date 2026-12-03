# ⚙️ Campus Guide — Backend & Frontend Architecture Guide (Part 1: Core Platform)

> **Goal of Part 1:** Build a clean, modular, working **FastAPI + Async MySQL + JWT** core backend and responsive portal frontend *before* touching Qdrant, embeddings, or LangGraph agents.  
> **Why?** Authentication, multi-tenant role approvals, author-owned `data_entries` CRUD, and frontend dashboards now work end-to-end—so Part 2 (`backend/ai-service/`) can plug directly into verified data and permissions.

---

## 1. Why Build the Core Platform Before the AI Part?

1. **Clear Separation of Concerns:** Web app plumbing (login, role approvals, MySQL storage) stays completely isolated from AI pipelines (chunking, embeddings, Qdrant search, LangGraph agents).
2. **MySQL Is the Source of Truth:** Your AI Vector DB in Part 2 will index rows from `data_entries`. Having `data_entries` CRUD working with `created_by` author attribution gives your AI real, credible, multi-tenant data to index.
3. **Easier Debugging:** Verifying JWT auth, CORS headers, MySQL async queries, and `fetch()` calls first ensures you never confuse a database/CORS bug with an LLM/RAG bug.
4. **Full End-to-End Flow First:** Every user role (`College`, `Coordinator`, `Student`) already has working APIs and responsive UI pages before Part 2 begins.

---

## 2. Implemented Project Structure

Notice how **`backend/ai-service/`** remains a clean placeholder for Part 2 while all Part 1 backend and frontend layers are complete and connected:

```text
campus-guide/
├── .env                          # Local secrets (DB creds, JWT secret, CORS) — gitignored
├── .env.example                  # Safe template for environment variables
├── .gitignore
├── README.md
├── DOCS/
│   ├── DATABASE_DESIGN.md        # MySQL tables, SQL creation scripts & column docs
│   └── backend_guide_part_1.md   # This complete Part 1 architecture & code guide
│
├── frontend/                     # Responsive Dark Cyber UI (Zero bundler/npm needed)
│   ├── index.html                # Landing page with GSAP animations
│   ├── css/
│   │   ├── global.css            # Design tokens, cyber grid, toasts, `#action-loader`
│   │   ├── components.css        # Sharp 0px buttons, inputs, cards
│   │   ├── layout.css            # Landing navbar, hero, footer
│   │   ├── home.css              # Landing page sections & animations
│   │   ├── auth.css              # Role cards, login/register forms
│   │   └── dashboard.css         # Sidebar, stats grid, tables, Bootstrap modal theme & mobile layout
│   ├── js/
│   │   ├── config.js             # SINGLE place for `API_BASE_URL` (local vs deployed)
│   │   ├── utils.js              # Shared `apiFetch`, `showLoader`/`hideLoader`, `showToast`, mobile drawer
│   │   ├── main.js               # Global landing interactions & cursor follower
│   │   └── pages/
│   │       ├── home.js           # Landing page GSAP animations
│   │       ├── auth.js           # Role-switching Login & Register controller
│   │       ├── dashboard-admin.js        # College Admin portal & coordinator approvals
│   │       ├── dashboard-coordinator.js  # Coordinator portal, student approvals & DataEntry CRUD
│   │       └── dashboard-student.js      # Student portal verification & Part 2 placeholder
│   └── pages/
│       ├── login.html
│       ├── register.html
│       ├── dashboard-admin.html
│       ├── manage-coordinators.html
│       ├── dashboard-coordinator.html
│       ├── manage-students.html
│       ├── data-entries.html
│       └── dashboard-student.html
│
└── backend/
    ├── main.py                   # FastAPI entry point, lifespan DB ping, CORS, router mounting
    ├── requirements.txt          # Lean Part 1 dependencies (no Alembic, no AI deps yet)
    │
    ├── ai-service/               # 🚧 EMPTY PLACEHOLDER (Reserved for Part 2: LangChain, LangGraph, Qdrant)
    │   └── .gitkeep
    │
    └── app/
        ├── __init__.py
        ├── config.py             # Typed `.env` loader (`Settings`) + safe `ASYNC_DATABASE_URL`
        ├── database.py           # Async SQLAlchemy engine, `AsyncSessionLocal`, `get_db()`, `check_db_connection()`
        │
        ├── core/                 # Cross-cutting security & request guards
        │   ├── __init__.py
        │   ├── security.py       # `bcrypt` password hashing + HS256 JWT encode/decode (`PyJWT`)
        │   └── dependencies.py   # `get_current_college`, `get_current_coordinator`, `get_current_student`, `get_current_college_member`
        │
        ├── models/               # SQLAlchemy 2.x Async ORM models (mapped 1-to-1 to MySQL)
        │   ├── __init__.py       # Central model registry (ensures all mappers & relationships resolve)
        │   ├── base.py           # `Base` (DeclarativeBase) + `TimestampMixin`
        │   ├── enums.py          # `ApprovalStatus`, `EntryCategory`, `enum_values()` helper
        │   ├── college.py        # `College` -> `colleges`
        │   ├── coordinator.py    # `Coordinator` -> `coordinators`
        │   ├── student.py        # `Student` -> `students`
        │   └── data_entry.py     # `DataEntry` -> `data_entries`
        │
        ├── schemas/              # Pydantic v2 input validation & safe API output contracts
        │   ├── __init__.py
        │   ├── auth.py           # `LoginRequest`, `TokenResponse`, `ApprovalActionRequest`
        │   ├── college.py        # `CollegeRegisterRequest`, `CollegePublicOut`, `CollegeOut`
        │   ├── coordinator.py    # `CoordinatorRegisterRequest`, `CoordinatorOut`
        │   ├── student.py        # `StudentRegisterRequest`, `StudentOut`
        │   └── data_entry.py     # `DataEntryCreate`, `DataEntryUpdate`, `DataEntryOut` (with `author_name`/`author_email`)
        │
        ├── services/             # Business logic, tenant isolation & DB queries
        │   ├── __init__.py
        │   ├── approval_helper.py    # Shared tenant-scoped listing & ownership checks
        │   ├── auth_service.py       # Register, login, approval checks, `/auth/me` profile resolver
        │   ├── college_service.py    # Public discovery + approve/reject coordinators
        │   ├── coordinator_service.py# Approve/reject students (sets `admitted_by_id`)
        │   └── data_entry_service.py # Entries CRUD + author-only edit/delete + Part 2 AI sync hooks
        │
        └── routers/              # Thin HTTP endpoints delegating to services
            ├── __init__.py
            ├── auth.py           # `/auth/...`
            ├── colleges.py       # `/college/...`
            ├── coordinators.py   # `/coordinator/...`
            └── data_entries.py   # `/entries/...`
```

---

## 3. Request Lifecycle & Layered Architecture

When the browser calls a protected endpoint (e.g., `PATCH /entries/5`), the request moves through 4 clean layers:

```text
Browser (`apiFetch` in utils.js + Bearer JWT)
   │
   ▼
[ 1. Router (`routers/data_entries.py`) ]
   │  • Validates URL, HTTP method, and JSON body via Pydantic (`DataEntryUpdate`)
   │  • Runs `Depends(get_current_coordinator)` -> verifies JWT + DB `status == 'approved'`
   ▼
[ 2. Service (`services/data_entry_service.py`) ]
   │  • Enforces `entry.college_id == coordinator.college_id` (tenant isolation)
   │  • Enforces `entry.created_by == coordinator.id` (author-only edit/delete)
   │  • Resets `is_vectorized = False` (ready for Part 2 re-indexing)
   ▼
[ 3. ORM (`models/data_entry.py`) + `get_db()` ]
   │  • Service calls `await db.flush()` & `await db.refresh()`
   │  • `get_db()` performs a single atomic `commit()` at request end (or `rollback()` on error)
   ▼
[ 4. MySQL (`campus_guide`) ]
```

---

## 4. Detailed Breakdown of Implemented Backend Design Decisions

### A. Configuration & Async Database (`app/config.py`, `app/database.py`, `main.py`)
- **Path-safe `.env` resolution:** `config.py` resolves `<project-root>/.env` using `Path(__file__).resolve().parent.parent.parent / ".env"` so running `uvicorn main:app --reload` works regardless of working directory.
- **Safe URL encoding:** `ASYNC_DATABASE_URL` uses `urllib.parse.quote_plus()` on `DB_USER` and `DB_PASSWORD` so special characters (`@`, `#`, `/`) never break the SQLAlchemy connection string.
- **Async pool settings (`database.py`):**
  - `pool_pre_ping=True` runs a lightweight ping before reusing idle pooled connections (prevents *"MySQL server has gone away"*).
  - `pool_recycle=1800` refreshes connections older than 30 minutes.
  - `expire_on_commit=False` **is critical for async SQLAlchemy**—without it, accessing attributes like `entry.id` after commit triggers an implicit synchronous lazy load and crashes with `MissingGreenlet`.
- **Transaction ownership:** Services call `await db.flush()` instead of `await db.commit()` so `get_db()` owns one clean commit/rollback boundary per HTTP request.
- **Startup & health check (`main.py`):** `lifespan` runs `check_db_connection()` (`SELECT 1`) on boot and disposes the pool cleanly on shutdown. `GET /health` returns HTTP `200` if MySQL responds or `503` if unreachable.

### B. ORM Models & Async Relationship Strategy (`app/models/`)
- **No Alembic:** ORM classes map directly onto your 4 MySQL tables created from `DOCS/DATABASE_DESIGN.md`.
- **Lowercase MySQL `ENUM` mapping (`models/enums.py`):** SQLAlchemy defaults to enum member *names* (`'PENDING'`), whereas MySQL defines lowercase *values* (`'pending'`). `enum_values()` inside `SAEnum(..., values_callable=enum_values)` ensures SQLAlchemy always reads/writes `'pending'`, `'approved'`, `'rejected'`, and `'event'`, `'notice'`, `'announcement'`, `'general'`.
- **Query optimization (`lazy="selectin"` vs `lazy="raise"`):**
  - Single-parent links [`Coordinator.college`](../backend/app/models/coordinator.py) and [`Student.college`](../backend/app/models/student.py) use `lazy="selectin"` so auth guards can check `member.college.is_active` safely in async (1 tiny parent query).
  - Collection lists (`College.coordinators`, `College.students`, `College.data_entries`, etc.) use `lazy="raise"` so loading a College or Coordinator **never** accidentally loads thousands of child rows. Whenever a query needs related data (like loading the author for `DataEntry`), the service explicitly opts in with `.options(selectinload(DataEntry.coordinator))`.
- **Central registry (`models/__init__.py`):** Imports all 4 models so string relationships (`relationship("Coordinator", ...)`) always resolve regardless of which single model another module imports first.

### C. JWT Authentication & Live DB Guards (`app/core/`)
- **Password hashing (`security.py`):** `bcrypt` with per-user salts; `password_hash` is never present in any Pydantic output schema.
- **JWT payload (`security.py`):** Stores `sub` (entity ID as string), `type` (`"college" | "coordinator" | "student"`), `college_id` (always verified server-side), `iat`, and `exp`.
- **Four reusable FastAPI guards (`dependencies.py`):**
  1. `get_current_college` — Requires `type == "college"` and `college.is_active == True`.
  2. `get_current_coordinator` — Requires `type == "coordinator"`, active parent college, and `status == 'approved'`.
  3. `get_current_student` — Requires `type == "student"`, active parent college, and `status == 'approved'`.
  4. `get_current_college_member` — Allows **any** active/approved `college`, `coordinator`, or `student` to read scoped resources (used by `GET /entries` and `GET /entries/{id}`), returning `(entity, college_id, entity_type)`.
- **Immediate revocation:** Because every guard loads the live row from MySQL on each request, rejecting/revoking a coordinator or student blocks their existing JWT immediately with `403 Forbidden`.

### D. Author Accountability & Data Entries (`data_entry_service.py`, `routers/data_entries.py`)
- **Author tracking:** `POST /entries` sets `created_by = current_coordinator.id` and `college_id = current_coordinator.college_id` from the verified JWT/DB entity (never trusted from the client).
- **Author fields in API (`DataEntryOut`):** Every entry returns `created_by`, `author_name`, and `author_email` (loaded via `selectinload(DataEntry.coordinator)`), giving full accountability in the UI and ready-to-use metadata for Qdrant payloads in Part 2.
- **Strict author-only edits & deletes:** `_get_modifiable_entry()` verifies both `entry.college_id == coordinator.college_id` **and** `entry.created_by == coordinator.id`—returning `403 Forbidden` if another coordinator tries to edit or delete someone else's entry.
- **Tag & date normalization (`schemas/data_entry.py`):** Tags are trimmed, lowercased, and deduplicated; ISO `expiry_date` strings from the browser are normalized to naive UTC for MySQL `DATETIME`; attachment URLs must begin with `http://` or `https://`.
- **Part 2 vector sync readiness:** New entries start with `is_vectorized = False`, and any `PATCH` update resets `is_vectorized = False` so Part 2 (`ai-service/`) knows which entries need embedding or re-embedding in Qdrant.

---

## 5. Complete Part 1 API Reference

| Area | Method & Path | Access Rule | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /health` | Public | Verifies FastAPI + async MySQL `SELECT 1` |
| **Auth** | `POST /auth/college/register` | Public | Register a new college tenant |
| **Auth** | `POST /auth/college/login` | Public | Issue JWT for active college admin |
| **Auth** | `POST /auth/coordinator/register` | Public | Register coordinator under `college_code` (`pending`) |
| **Auth** | `POST /auth/coordinator/login` | Public | Issue JWT only if coordinator is `approved` |
| **Auth** | `POST /auth/student/register` | Public | Register student under `college_code` (`pending`) |
| **Auth** | `POST /auth/student/login` | Public | Issue JWT only if student is `approved` |
| **Auth** | `GET /auth/me` | Any valid JWT | Returns `{ entity_type, profile }` |
| **College** | `GET /college/public/codes` | Public | Active college list (`id`, `name`, `code`, `location`) for signup |
| **College** | `GET /college/public/search?q=` | Public | Search active colleges by name or code |
| **College** | `GET /college/me` | College Admin | Current college profile |
| **College** | `GET /college/coordinators?status=` | College Admin | List coordinators (optional `pending`/`approved`/`rejected`) |
| **College** | `PATCH /college/coordinators/{id}/approve` | College Admin | Approve or re-approve coordinator |
| **College** | `PATCH /college/coordinators/{id}/reject` | College Admin | Reject or revoke coordinator (optional `rejection_reason`) |
| **Coordinator** | `GET /coordinator/me` | Approved Coordinator | Current coordinator profile |
| **Coordinator** | `GET /coordinator/students?status=` | Approved Coordinator | List students in coordinator's college |
| **Coordinator** | `PATCH /coordinator/students/{id}/approve` | Approved Coordinator | Admit student and record `admitted_by_id` |
| **Coordinator** | `PATCH /coordinator/students/{id}/reject` | Approved Coordinator | Reject or revoke student admission |
| **Entries** | `GET /entries` | Any College Member | List college entries (`?category=`, `?mine_only=`, `?search=`, `?include_expired=`) |
| **Entries** | `GET /entries/{entry_id}` | Any College Member | View single entry with author metadata |
| **Entries** | `POST /entries` | Approved Coordinator | Publish new knowledge entry (`201 Created`) |
| **Entries** | `PATCH /entries/{entry_id}` | **Author Coordinator Only** | Update own entry & reset `is_vectorized = False` |
| **Entries** | `DELETE /entries/{entry_id}` | **Author Coordinator Only** | Delete own entry (`204 No Content`) |

---

## 6. Frontend Architecture & UX Patterns (`frontend/`)

1. **Single URL Config for Deployment:**
   - [`frontend/js/config.js`](../frontend/js/config.js) exports `CONFIG.API_BASE_URL`. When deploying FastAPI, you only edit that one line.
2. **Centralized Fetch & Session Handling (`frontend/js/utils.js`):**
   - `apiFetch()` automatically attaches `Authorization: Bearer <token>`, parses FastAPI `{ detail }` errors, and distinguishes `401` (expired JWT → clear `localStorage` & redirect to login) from action-level `403`s (e.g., trying to edit another coordinator's entry shows a toast without logging you out, while `redirectOnForbidden: true` on `/me` routes cleanly exits revoked accounts).
3. **Full-Screen Action Loader (`#action-loader`):**
   - Defined globally in [`frontend/css/global.css`](../frontend/css/global.css) and used via `showLoader(label)` / `hideLoader()` across login, registration, initial workspace fetches, approvals, rejections, entry saves, and deletes.
4. **Role Portals & Author-Lock UI:**
   - **College Admin** ([`dashboard-admin.html`](../frontend/pages/dashboard-admin.html), [`manage-coordinators.html`](../frontend/pages/manage-coordinators.html)): Stats cards, coordinator approval/rejection modals, filter tabs, search, and read-only campus knowledge overview showing authors.
   - **Faculty Coordinator** ([`dashboard-coordinator.html`](../frontend/pages/dashboard-coordinator.html), [`manage-students.html`](../frontend/pages/manage-students.html), [`data-entries.html`](../frontend/pages/data-entries.html)): Student admission management + Data Entries modal (View / Add / Edit + Bootstrap Delete confirmation), `"My Entries Only"` filter, `"You"` author badge, and `"Author Only"` lock badge on entries created by other coordinators.
   - **Student** ([`dashboard-student.html`](../frontend/pages/dashboard-student.html)): Displays verified admission status and Part 2 AI Chat placeholder.
5. **Mobile & Laptop Responsiveness:**
   - Collapsible mobile sidebar drawer with `#sidebar-backdrop` and close button (`< 992px`), wrapping topbars/filter tabs, single-column stat cards (`< 480px`), horizontally scrollable tables, and responsive 2-column-to-1-column modal forms (`< 576px`).

---

## 7. Running Part 1 Locally

1. **Start Backend (from `campus-guide/backend/`):**
   ```powershell
   & "D:\Codes\PROJECTS\campus guide proj\myenv\Scripts\uvicorn.exe" main:app --reload
   ```
   - Swagger UI: `http://127.0.0.1:8000/docs`
   - Health Check: `http://127.0.0.1:8000/health`

2. **Start Frontend (from `campus-guide/frontend/`):**
   Serve statically (e.g., VS Code Live Server on port `5500`, or Python static server):
   ```powershell
   python -m http.server 5500
   ```
   Then open `http://127.0.0.1:5500/index.html`.

---

## 8. Next: Part 2 Preview (`backend/ai-service/`)

With Part 1 complete, Part 2 plugs into `backend/ai-service/` without rewriting any auth, roles, or MySQL schemas:
- **Vector Ingestion Hook:** `data_entry_service.py` triggers chunking + Gemini embeddings + Qdrant upsert/delete (carrying `college_id`, `created_by`, `author_name`, `category`, `expiry_date` in payload) and flips `is_vectorized = True`.
- **LangGraph Campus Agent & Student Chat UI:** Powers [`dashboard-student.html`](../frontend/pages/dashboard-student.html) with intent routing, tenant-filtered RAG retrieval, date awareness, and verified notice citations.
