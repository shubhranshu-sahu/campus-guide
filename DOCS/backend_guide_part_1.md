# ⚙️ Campus Guide — Backend Architecture & Starter Guide (Part 1: Core API)

> **Goal of Part 1:** Build a clean, modular, working **FastAPI + MySQL + JWT** backend *before* touching Qdrant, embeddings, or LangGraph agents.  
> **Why?** Once authentication, roles, and `data_entries` CRUD work end-to-end with your frontend, plugging in the AI engine (`ai-service/`) in Part 2 becomes effortless—and you'll never confuse a database/CORS bug with an AI bug.

---

## 1. Should You Build the Core Backend Before the AI Part?

**Yes — 100%.** Here is why this order is ideal when building and learning step by step:

1. **Clear Separation of Concerns:** Your web app infrastructure (login, permissions, MySQL storage) is completely independent from your AI logic (chunking, embeddings, vector search, LangGraph agents).
2. **MySQL Is the Source of Truth:** Your AI Vector DB (Qdrant/Chroma) will index rows from `data_entries`. Having the `data_entries` API working first gives you real data to embed in Part 2.
3. **Easier Debugging:** Testing JWT auth, CORS headers, and frontend `fetch()` calls first ensures your plumbing works before adding LLM latency and vector sync.
4. **Parallel Frontend Progress:** While Part 1 backend is running, you can build and verify all the non-AI frontend pages (`dashboard-admin.html`, `dashboard-coordinator.html`, `manage-students.html`, `data-entries.html`).

---

## 2. Modular Folder Structure

Notice how **`ai-service/`** lives right inside `backend/` as an empty placeholder for Part 2. Everything else handles core FastAPI, ORM, Auth, and Business Logic.

```text
campus-guide/
├── .env                          # Secrets (DB URL, JWT secret, CORS) — NEVER commit
├── .gitignore
├── README.md
├── DOCS/
│   ├── DATABASE_DESIGN.md
│   └── backend_guide_part_1.md
├── frontend/
│   └── ...
│
└── backend/
    ├── main.py                   # App entry point: FastAPI init, CORS, DB startup, mount routers
    ├── requirements.txt          # Minimal Part 1 dependencies
    │
    ├── ai-service/               # 🚧 EMPTY FOR NOW (Reserved for Part 2: LangChain, LangGraph, Qdrant)
    │
    └── app/
        ├── __init__.py
        ├── config.py             # Reads .env settings using Pydantic BaseSettings
        ├── database.py           # MySQL engine, session factory, Base, get_db() dependency
        │
        ├── core/                 # Cross-cutting infrastructure (used across the whole app)
        │   ├── __init__.py
        │   ├── security.py       # Password hashing (bcrypt) & JWT token create/decode
        │   └── dependencies.py   # FastAPI Depends(): verify JWT & enforce role permissions
        │
        ├── models/               # SQLAlchemy ORM classes (1-to-1 match with your 4 MySQL tables)
        │   ├── __init__.py
        │   ├── enums.py          # ApprovalStatus, EntryCategory Python Enums
        │   ├── college.py        # College model  -> `colleges`
        │   ├── coordinator.py    # Coordinator model -> `coordinators`
        │   ├── student.py        # Student model  -> `students`
        │   └── data_entry.py     # DataEntry model -> `data_entries`
        │
        ├── schemas/              # Pydantic models (API request validation & response shaping)
        │   ├── __init__.py
        │   ├── auth.py           # Register/Login payloads, TokenResponse, CurrentUser
        │   ├── college.py        # CollegePublic, CollegeProfile, etc.
        │   ├── coordinator.py    # CoordinatorOut, RejectionRequest
        │   ├── student.py        # StudentOut, RejectionRequest
        │   └── data_entry.py     # DataEntryCreate, DataEntryUpdate, DataEntryOut
        │
        ├── services/             # Business logic & SQL queries (NO HTTP/FastAPI status codes here)
        │   ├── __init__.py
        │   ├── auth_service.py
        │   ├── college_service.py
        │   ├── coordinator_service.py
        │   └── data_entry_service.py
        │
        └── routers/              # HTTP route handlers ONLY (thin layer calling services)
            ├── __init__.py
            ├── auth.py           # /auth/{role}/register, /auth/{role}/login, /auth/me
            ├── colleges.py       # /college/public/codes, /college/me, /college/coordinators/...
            ├── coordinators.py   # /coordinator/students/...
            └── data_entries.py   # /entries CRUD
```

---

## 3. Why We Split It Into These Layers (And How a Request Flows)

When the frontend sends a request (e.g., *"Create a new notice"*), it travels cleanly through 4 layers:

```text
Frontend (fetch + JWT)
   │
   ▼
[ 1. Router ]        → Checks URL, HTTP method, validates JSON via Pydantic Schema
   │                   Calls `Depends()` from core/dependencies.py to verify JWT & Role
   ▼
[ 2. Service ]       → Enforces business rules (e.g. "Does this entry belong to user's college_id?")
   │                   (Later in Part 2: also notifies `ai-service/` to embed the text!)
   ▼
[ 3. ORM Model ]     → Translates Python objects into MySQL SQL via SQLAlchemy
   │
   ▼
[ 4. MySQL DB ]      → Stores/fetches rows from `colleges`, `coordinators`, `students`, `data_entries`
```

### Why Not Put Everything in One File or Directly in Routers?

| Folder / File | Why We Do It This Way |
| :--- | :--- |
| **`main.py`** | Single starting point. Configures CORS middleware (so your frontend on another port/domain isn't blocked), connects routers, and exposes `/health` to verify the server + DB are alive. |
| **`app/config.py`** | Keeps credentials (`DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`) out of your code and loads them safely from `.env` with type validation. If a required variable is missing, the app tells you immediately on startup. |
| **`app/database.py`** | Centralizes the SQLAlchemy connection pool (`pool_pre_ping=True` prevents stale MySQL connection errors) and provides `get_db()`, which automatically opens a DB session per request, commits on success, rolls back on error, and closes cleanly. **No Alembic needed:** since you already created the 4 MySQL tables (or use `Base.metadata.create_all`), ORM models simply map directly onto them. |
| **`app/models/` (ORM)** | Represents how data is **stored in MySQL**. Contains internal columns like `password_hash` and SQL relationships (`college.coordinators`). Keeps each table in its own small file so nothing gets messy. |
| **`app/schemas/` (Pydantic)** | Represents how data looks **on the API**. Separates *DB structure* from *API structure* — for example, `UserOut` omits `password_hash` so sensitive hashes can never accidentally leak in a JSON response, while `RegisterIn` enforces valid email format and password length before touching the DB. |
| **`app/core/security.py`** | Isolates cryptography in one place: hashing passwords (`bcrypt`) and signing/verifying **JWT tokens**. Keeps security logic out of business logic. |
| **`app/core/dependencies.py`** | Uses FastAPI's `Depends()` to act as a **security guard** before a route runs. It reads `Authorization: Bearer <token>`, decodes the JWT, verifies the user's `role` and `status == 'approved'`, and passes the authenticated user directly into the route. |
| **`app/services/`** | Holds the **actual business rules** (e.g., checking college code exists during registration, checking a coordinator belongs to the right `college_id` before approving a student, or checking `created_by == coordinator.id` before editing a notice). Keeping this out of `routers/` makes it reusable—for instance, `ai-service/` can call service helpers later without going through HTTP! |
| **`app/routers/`** | Keeps HTTP routing tiny and readable: define the URL path, attach auth `Depends()`, pass validated schema to the service, and return the response. |
| **`backend/ai-service/`** | Keeping it as a separate empty directory forces clean boundaries. When Part 2 starts, all LangChain, LangGraph, embedding, and Qdrant code lives inside `ai-service/` instead of polluting your core CRUD/auth code. |

---

## 4. Key Architectural Decisions for Part 1

### A. How JWT Auth Works Across 3 Roles
Because `colleges`, `coordinators`, and `students` live in 3 separate tables, an ID like `id = 1` could exist in all three!  
To avoid ambiguity, every JWT payload should store **three key claims**:
- `sub`: The user's `id` (as a string)
- `role`: `"college"` | `"coordinator"` | `"student"`
- `college_id`: The tenant `id` they belong to

**Why this is huge:** Every protected route reads `college_id` directly from the verified JWT—**never** from the request body or URL query string. A malicious user cannot pretend to be from another college.

### B. Approval Enforcement on Login
- **College:** Can log in immediately after registering (if `is_active == True`).
- **Coordinator:** Can only receive a JWT if `status == 'approved'`. Otherwise return `403 Forbidden` with a clear message (`"Pending approval by your college admin"` or `"Rejected: <reason>"`).
- **Student:** Can only receive a JWT if `status == 'approved'`. Otherwise return `403 Forbidden`.

### C. Sync vs Async SQLAlchemy? (Your Choice)
- **Async (`aiomysql` + `create_async_engine`):** High concurrency, matches FastAPI's `async def` natively, and works smoothly when Part 2 awaits slow LLM/embedding API calls. Just remember `expire_on_commit=False` on the session maker.
- **Sync (`pymysql` + `create_engine`):** Slightly simpler to read and debug while learning (no `await db.execute(...)` everywhere; FastAPI automatically runs `def` routes in a threadpool).  
Pick whichever feels cleaner to write—the folder structure stays identical either way.

### D. API Endpoints Expected by Your Existing Frontend
Remember that [`frontend/js/pages/auth.js`](../frontend/js/pages/auth.js) is already copied into your repo and calls these exact paths:
- `GET /college/public/codes` → Returns active `[{ name, code }]` for the registration dropdown.
- `POST /auth/college/register`, `POST /auth/coordinator/register`, `POST /auth/student/register`
- `POST /auth/college/login`, `POST /auth/coordinator/login`, `POST /auth/student/login` → Returns `{ access_token, token_type, entity_type, entity_id }`.
- `GET /auth/me` → Returns the logged-in user's profile from the Bearer token.

Matching those routes (or deliberately updating `auth.js` if you rename them) lets you test your backend with your real `login.html` and `register.html` right away!

---

## 5. Minimal Dependencies for Part 1 (`requirements.txt`)

Notice how lean Part 1 is—**no LangChain, no Qdrant, no Alembic yet**:

- `fastapi` + `uvicorn[standard]` — Web framework & ASGI server
- `sqlalchemy` + `aiomysql` (or `pymysql`) + `cryptography` — ORM & MySQL driver (`cryptography` is required by MySQL 8 caching_sha2_password auth)
- `pydantic-settings` + `pydantic[email]` — `.env` config & `EmailStr` validation
- `passlib[bcrypt]` (or `bcrypt` directly) — Secure password hashing
- `python-jose[cryptography]` (or `pyjwt`) — Creating & verifying JWT tokens

---

## 6. Recommended Step-by-Step Build Order

Build and test **one small slice at a time** using FastAPI's built-in Swagger UI (`http://localhost:8000/docs`):

1. **Step 1 — Boot & DB Ping:** Create `.env`, `config.py`, `database.py`, `main.py` (with CORS + `GET /health` running `SELECT 1` on MySQL).
2. **Step 2 — ORM Models:** Create `enums.py` and the 4 models (`college.py`, `coordinator.py`, `student.py`, `data_entry.py`) matching `DOCS/DATABASE_DESIGN.md`.
3. **Step 3 — Auth & JWT:** Build `security.py`, `dependencies.py`, `schemas/auth.py`, `services/auth_service.py`, `routers/auth.py`, plus `GET /college/public/codes`. Test registering and logging in via `frontend/pages/register.html` and `login.html`.
4. **Step 4 — College & Coordinator Management:** Build `colleges.py` (list/approve/reject coordinators) and `coordinators.py` (list/approve/reject students). Build the matching admin/coordinator dashboard pages alongside them.
5. **Step 5 — Knowledge Base (`data_entries`):** Build `data_entries.py` (create, list by college, edit, delete). Leave `is_vectorized = False` by default with a comment `# Part 2: trigger ai-service vector sync here`.

---

## 7. Preview: How Part 2 (`ai-service/`) Plugs In Later

Once Part 1 works end-to-end, you will populate `backend/ai-service/` without rewriting any auth, roles, or MySQL tables:
- **Ingestion hook:** `data_entry_service.py` calls `ai-service` on create/update/delete to chunk text, generate embeddings, sync Qdrant (`college_id` in payload), and flip `is_vectorized = True`.
- **Agent Chat endpoint:** A new `/chat` router passes the student's question + their JWT `college_id` into `ai-service` (LangGraph agent with retrieval, grading, tools, and memory).
