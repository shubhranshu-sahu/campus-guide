# 🗄️ Campus Guide — MySQL Database Design & Architecture

> **Purpose of this document:** A step-by-step blueprint of the relational database (MySQL) for **Campus Guide**, written so you can understand *why* every table, column, data type, index, and foreign key exists before writing any backend code.
>
> **Philosophy:** No Alembic, no complicated migration trees. You can run these SQL statements directly in MySQL (or let your Python ORM auto-create them on startup).

---

## 1. High-Level Structure & Flow

### How the Entities Connect

```
                  ┌──────────────────────────────────────┐
                  │         super_admins (Phase 2)       │
                  │  Monitors colleges, AI cost, latency │
                  └──────────────────┬───────────────────┘
                                     │ oversees
                                     ▼
                  ┌──────────────────────────────────────┐
                  │               colleges               │
                  │   Top-level tenant / college admin   │
                  └────────┬────────────────────┬────────┘
                           │                    │
              approves     │                    │ owns isolated data
                           ▼                    ▼
                  ┌────────────────┐   ┌──────────────────┐
                  │  coordinators  │──▶│   data_entries   │
                  └────────┬───────┘   │ (Synced to AI DB)│
                           │           └──────────────────┘
                  approves │
                           ▼
                  ┌────────────────┐   queries   ┌───────────────────────┐
                  │    students    │────────────▶│ ai_usage_logs (Phase2)│
                  └────────────────┘             └───────────────────────┘
```

### Multi-Tenancy Rule (Important!)
Instead of creating a separate database for each college, **all colleges share the same 4 tables**.  
Data isolation happens through the **`college_id`** column:
- Every coordinator, student, and data entry belongs to one `college_id`.
- Every SQL query and AI Vector Search **must filter by `college_id`** so students from College A can never see notices from College B.

---

## 2. Database Creation (Setup)

Before creating the tables, create the database with full Unicode (`utf8mb4`) support (handles emojis, special symbols, and multilingual text cleanly):

```sql
CREATE DATABASE IF NOT EXISTS campus_guide
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campus_guide;
```

---

## 3. Core Tables (Build First)

These 4 tables are everything you need to start building the backend, authentication, role dashboards, and knowledge base ingestion.

---

### Table 1: `colleges`

**Role in the system:** The root tenant and institution admin account. A college registers first, gets a unique `code`, and then approves coordinators who sign up under that code.

#### MySQL Creation Command

```sql
CREATE TABLE IF NOT EXISTS colleges (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(255) NOT NULL UNIQUE,
    code          VARCHAR(20)  NOT NULL UNIQUE,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    location      VARCHAR(255) NOT NULL,
    description   TEXT         NULL,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### Column-by-Column Explanation

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `INT AUTO_INCREMENT PRIMARY KEY` | Unique numeric identifier for each college. Other tables reference this as `college_id`. |
| `name` | `VARCHAR(255) NOT NULL UNIQUE` | Official name of the college (e.g., `"Delhi Technological University"`). `UNIQUE` prevents duplicate registrations. |
| `code` | `VARCHAR(20) NOT NULL UNIQUE` | Short identifier (e.g., `"DTU"`, `"RAIT"`). Coordinators and students enter or select this code during signup. |
| `email` | `VARCHAR(255) NOT NULL UNIQUE` | Login email for the college admin account. Must be unique so login lookup is unambiguous. |
| `password_hash` | `VARCHAR(255) NOT NULL` | Stores the **bcrypt/argon2 hashed password** — never store plain-text passwords. |
| `location` | `VARCHAR(255) NOT NULL` | City/State of the campus (e.g., `"Mumbai, Maharashtra"`), useful for display and future AI context. |
| `description` | `TEXT NULL` | Optional bio or overview of the institution (`NULL` means optional). |
| `is_active` | `BOOLEAN NOT NULL DEFAULT TRUE` | Soft-disable flag. Later, `super_admin` can set this to `FALSE` to suspend a college without deleting its historical data or cost logs. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | Automatically records when the college registered. |
| `updated_at` | `DATETIME ON UPDATE CURRENT_TIMESTAMP` | Automatically updates whenever the college profile changes. |

---

### Table 2: `coordinators`

**Role in the system:** Faculty or campus staff members. They register using a college `code`, wait for the college admin to approve them, and then publish notices (`data_entries`) and admit `students`.

#### MySQL Creation Command

```sql
CREATE TABLE IF NOT EXISTS coordinators (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    full_name        VARCHAR(255) NOT NULL,
    email            VARCHAR(255) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    college_id       INT          NOT NULL,
    status           ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    approved_at      DATETIME     NULL,
    rejection_reason VARCHAR(500) NULL,
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_coordinators_college
        FOREIGN KEY (college_id) REFERENCES colleges(id)
        ON DELETE CASCADE,

    INDEX idx_coordinators_college_status (college_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### Column-by-Column Explanation

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `INT AUTO_INCREMENT PRIMARY KEY` | Unique numeric ID for each coordinator. |
| `full_name` | `VARCHAR(255) NOT NULL` | Display name shown on dashboards and as the author of notices. |
| `email` | `VARCHAR(255) NOT NULL UNIQUE` | Coordinator's login email. Globally unique across the platform. |
| `password_hash` | `VARCHAR(255) NOT NULL` | Hashed login password. |
| `college_id` | `INT NOT NULL` (FK → `colleges.id`) | Links the coordinator to one college. `ON DELETE CASCADE` means if a college is deleted, its coordinators are automatically cleaned up. |
| `status` | `ENUM('pending','approved','rejected')` | Controls portal access. Starts as `'pending'`; only `'approved'` coordinators can log in and publish AI knowledge. |
| `approved_at` | `DATETIME NULL` | Records the exact time the college admin approved this coordinator (`NULL` until approved). |
| `rejection_reason` | `VARCHAR(500) NULL` | Optional feedback from the college admin explaining why access was denied or revoked. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | When the coordinator signed up. |
| `updated_at` | `DATETIME ON UPDATE CURRENT_TIMESTAMP` | Last time the record (e.g., approval status) changed. |

**Why the index `idx_coordinators_college_status`?**  
The College Admin dashboard constantly runs: *"Show me all `pending` coordinators for my `college_id`"*. A composite index on `(college_id, status)` lets MySQL jump directly to those rows without scanning the entire table.

---

### Table 3: `students`

**Role in the system:** End users who ask questions to the LangChain/LangGraph AI campus assistant. They register under a college and are vetted by any approved coordinator of that college.

#### MySQL Creation Command

```sql
CREATE TABLE IF NOT EXISTS students (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    full_name        VARCHAR(255) NOT NULL,
    email            VARCHAR(255) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    college_id       INT          NOT NULL,
    admitted_by_id   INT          NULL,
    status           ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    approved_at      DATETIME     NULL,
    rejection_reason VARCHAR(500) NULL,
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_students_college
        FOREIGN KEY (college_id) REFERENCES colleges(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_students_admitted_by
        FOREIGN KEY (admitted_by_id) REFERENCES coordinators(id)
        ON DELETE SET NULL,

    INDEX idx_students_college_status (college_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### Column-by-Column Explanation

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `INT AUTO_INCREMENT PRIMARY KEY` | Unique numeric ID for each student. |
| `full_name` | `VARCHAR(255) NOT NULL` | Student's full name for display and chat greetings. |
| `email` | `VARCHAR(255) NOT NULL UNIQUE` | Student's login email. |
| `password_hash` | `VARCHAR(255) NOT NULL` | Hashed login password. |
| `college_id` | `INT NOT NULL` (FK → `colleges.id`) | Determines which college's Vector DB knowledge this student is allowed to query (`ON DELETE CASCADE`). |
| `admitted_by_id` | `INT NULL` (FK → `coordinators.id`) | Tracks *which* coordinator approved this student (audit trail). `NULL` while `pending`. Uses `ON DELETE SET NULL` so the student isn't deleted if that coordinator later leaves. |
| `status` | `ENUM('pending','approved','rejected')` | Starts `'pending'`. Only `'approved'` students can log in and use the AI chatbot. |
| `approved_at` | `DATETIME NULL` | Timestamp of when the student was approved. |
| `rejection_reason` | `VARCHAR(500) NULL` | Optional note if a student's admission request is rejected/revoked. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | When the student registered. |
| `updated_at` | `DATETIME ON UPDATE CURRENT_TIMESTAMP` | Last update timestamp. |

---

### Table 4: `data_entries`

**Role in the system:** The **source of truth** for all campus knowledge (notices, events, announcements, policies). MySQL stores the structured record for display and management, while the text gets chunked, embedded, and pushed to your Vector DB (Qdrant/Chroma) for the AI agent to search.

#### MySQL Creation Command

```sql
CREATE TABLE IF NOT EXISTS data_entries (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    title           VARCHAR(255) NOT NULL,
    content         TEXT         NOT NULL,
    category        ENUM('event', 'notice', 'announcement', 'general') NOT NULL DEFAULT 'general',
    tags            JSON         NULL,
    expiry_date     DATETIME     NULL,
    attachment_url  VARCHAR(500) NULL,
    college_id      INT          NOT NULL,
    created_by      INT          NULL,
    is_vectorized   BOOLEAN      NOT NULL DEFAULT FALSE,
    vector_point_id VARCHAR(100) NULL UNIQUE,
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_entries_college
        FOREIGN KEY (college_id) REFERENCES colleges(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_entries_coordinator
        FOREIGN KEY (created_by) REFERENCES coordinators(id)
        ON DELETE SET NULL,

    INDEX idx_entries_college_category (college_id, category),
    INDEX idx_entries_vectorized (is_vectorized)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

#### Column-by-Column Explanation

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `INT AUTO_INCREMENT PRIMARY KEY` | Unique ID for the entry. Also included in Vector DB metadata so the AI can link answers back to the exact entry. |
| `title` | `VARCHAR(255) NOT NULL` | Headline of the notice/event (e.g., `"Mid-Sem Exam Timetable"`). Also prepended to each AI text chunk so context isn't lost. |
| `content` | `TEXT NOT NULL` | Full body text of the notice or announcement. This is what gets split and embedded for RAG retrieval. |
| `category` | `ENUM('event','notice','announcement','general')` | Classifies the entry so both the UI and the AI agent can filter searches (e.g., *"only search `event` entries"*). |
| `tags` | `JSON NULL` | Array of keywords like `["cse", "exams", "semester-4"]` for fast filtering and metadata tagging. |
| `expiry_date` | `DATETIME NULL` | Optional deadline/expiration date. Your LangGraph agent or retriever can ignore expired notices so students don't get outdated answers. |
| `attachment_url` | `VARCHAR(500) NULL` | Optional link to a PDF circular or Google Form. The AI agent can include this clickable link in its answer. |
| `college_id` | `INT NOT NULL` (FK → `colleges.id`) | Scopes the knowledge to one college (`ON DELETE CASCADE`). |
| `created_by` | `INT NULL` (FK → `coordinators.id`) | Tracks which coordinator authored the entry. Uses `ON DELETE SET NULL` so official college notices are **not** lost if a faculty member leaves. |
| `is_vectorized` | `BOOLEAN NOT NULL DEFAULT FALSE` | Tracks whether this row has been embedded into the Vector DB. If the embedding API fails temporarily, a background job can retry all `is_vectorized = FALSE` rows. |
| `vector_point_id` | `VARCHAR(100) NULL UNIQUE` | Stores the deterministic UUID used in the Vector DB (e.g., Qdrant/Chroma) so updates overwrite the exact same vector instead of creating duplicates. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | Publication date (critical for the AI agent to know which notice is newer). |
| `updated_at` | `DATETIME ON UPDATE CURRENT_TIMESTAMP` | Last edited timestamp (triggers re-embedding when changed). |

---

## 4. Future Phase Tables (Build Last — `super_admin` & AI Monitoring)

You mentioned wanting a **`super_admin`** at the end to monitor **every college, its AI cost, and its performance**. Because `colleges` already has `id` and `is_active`, you can add these two tables cleanly at the end without breaking or migrating any of the first 4 tables!

---

### Table 5 (Future): `super_admins`

**Role in the system:** Platform-level owner account (you) that oversees all onboarded colleges, views usage analytics, and activates/suspends tenants.

```sql
CREATE TABLE IF NOT EXISTS super_admins (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    full_name     VARCHAR(255) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `INT AUTO_INCREMENT PRIMARY KEY` | Unique ID for the platform admin. |
| `full_name` | `VARCHAR(255) NOT NULL` | Admin's display name. |
| `email` | `VARCHAR(255) NOT NULL UNIQUE` | Login email for the super admin console. |
| `password_hash` | `VARCHAR(255) NOT NULL` | Hashed password. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | Account creation timestamp. |

---

### Table 6 (Future): `ai_usage_logs`

**Role in the system:** Every time a student asks the LangGraph agent a question (or a coordinator embeds a notice), one row is logged here. This gives your `super_admin` dashboard exact visibility into **cost per college, token consumption, latency, and errors**.

```sql
CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    college_id        INT          NOT NULL,
    student_id        INT          NULL,
    operation_type    ENUM('chat', 'embedding') NOT NULL,
    model_name        VARCHAR(100) NOT NULL,
    prompt_tokens     INT          NOT NULL DEFAULT 0,
    completion_tokens INT          NOT NULL DEFAULT 0,
    estimated_cost_usd DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
    latency_ms        INT          NOT NULL DEFAULT 0,
    status            ENUM('success', 'error') NOT NULL DEFAULT 'success',
    created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_usage_college
        FOREIGN KEY (college_id) REFERENCES colleges(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_usage_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE SET NULL,

    INDEX idx_usage_college_date (college_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

| Column | Type & Constraints | Why It Exists |
| :--- | :--- | :--- |
| `id` | `BIGINT AUTO_INCREMENT PRIMARY KEY` | `BIGINT` is used instead of `INT` because usage logs grow rapidly over time. |
| `college_id` | `INT NOT NULL` (FK → `colleges.id`) | Lets `super_admin` run `SUM(estimated_cost_usd) GROUP BY college_id` to see cost per college. |
| `student_id` | `INT NULL` (FK → `students.id`) | Tracks which student triggered a chat query (`NULL` for coordinator embedding operations). |
| `operation_type` | `ENUM('chat', 'embedding')` | Separates student chatbot costs from document indexing costs. |
| `model_name` | `VARCHAR(100) NOT NULL` | Records which LLM or embedder ran (e.g., `"gemini-2.5-flash"`, `"gemini-embedding-001"`). |
| `prompt_tokens` | `INT NOT NULL DEFAULT 0` | Input tokens sent to the LLM/embedder (directly determines cost). |
| `completion_tokens` | `INT NOT NULL DEFAULT 0` | Output tokens generated by the LLM (0 for embeddings). |
| `estimated_cost_usd` | `DECIMAL(10, 6) NOT NULL` | Exact micro-dollar cost calculated from token counts (`DECIMAL` avoids floating-point rounding bugs with money). |
| `latency_ms` | `INT NOT NULL DEFAULT 0` | How many milliseconds the LangGraph agent took to reply — tracks **performance** per college. |
| `status` | `ENUM('success', 'error')` | Tracks failure rates across the AI pipeline. |
| `created_at` | `DATETIME DEFAULT CURRENT_TIMESTAMP` | Enables daily/monthly cost and performance charts (`idx_usage_college_date`). |

---

## 5. Key Concepts to Remember While Building

1. **Why `ON DELETE CASCADE` vs `ON DELETE SET NULL`?**
   - Use **`CASCADE`** when child data makes no sense without the parent (e.g., if a `college` is deleted, its `coordinators`, `students`, and `data_entries` should also go).
   - Use **`SET NULL`** when you want to preserve history/records even if a user is removed (e.g., if a `coordinator` leaves, `data_entries.created_by` and `students.admitted_by_id` become `NULL` instead of wiping out all college notices and students!).
2. **Keep MySQL and Vector DB Decoupled via `is_vectorized`:**
   - MySQL is your **source of truth**. Always write to MySQL first, then sync to the Vector DB, and mark `is_vectorized = TRUE`. That way, you can always rebuild your entire Vector DB from MySQL if you ever change embedding models later.
3. **Why No Alembic?**
   - While learning and iterating quickly, keep your SQL schemas right here in this doc (or in simple SQLAlchemy models using `Base.metadata.create_all`). Focus your energy on learning **FastAPI + LangChain + LangGraph Agents**.
