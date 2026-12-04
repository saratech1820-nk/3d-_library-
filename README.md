# LibraryPro — IIST Central Library

Luxury editorial digital library, 3D interactive bookshelf, 200+ page physical book reader, and enterprise three-role library management platform (**Administrator**, **Librarian**, and **Student**).

## Repository Structure

```text
.
├── public/                     # Frontend assets (HTML, CSS, ES6 JS, Three.js, images)
│   ├── index.html              # Public Digital Library (3D intro, shelf, 200+ page reader)
│   ├── portal.html             # Centralized /login & role-based dashboards
│   ├── css/                    # Editorial themes & reader stylesheets
│   ├── js/                     # Frontend modules & Three.js vendor bundle
│   └── images/                 # Reading room & intro background artwork
├── backend/                    # C++20 multi-threaded HTTP/1.1 API & static server
│   ├── src/main.cpp            # Router, security headers, rate limiter, static server
│   ├── include/                # Domain models, repositories, services, PgDatabase, Security
│   └── compile_backend.cmd     # MSYS2 UCRT64 build script (libpq + OpenSSL)
├── database/                   # PostgreSQL 18 schema migrations & catalog seed
│   ├── migrations/
│   │   ├── V001__init_librarypro_schema.sql
│   │   └── V003__enterprise_rbac_portal.sql
│   └── seeds/
│       └── V002__seed_librarypro_catalog.sql
├── .env.example                # Environment variable template (no real secrets)
├── .gitignore                  # Excludes .env, binaries, pgdata, and logs
└── vercel.json                 # Vercel static frontend configuration & security headers
```

## Features

- **Public Digital Library (`/`)**: Vintage editorial reading room, animated 3D shelf with 31+ academic titles across 4 categories, direct-click book opening, and 2-page physical page-turning reader (200+ pages per title, TOC, bookmarks, progress persistence).
- **Centralized Authentication (`/login`)**: Single unified login for all roles with Show/Hide Password, Remember Me, Forgot Password recovery flow, PBKDF2-SHA256 hashing (`100,000` iterations), HttpOnly session cookies, and server-side `302` route protection.
- **Role-Based Dashboards**:
  - **Administrator (`/admin/dashboard`)**: Books, Categories, Student & Librarian lifecycle management, Circulation, Reservations, Fines, CSV/Print Reports, Notifications, Audit Logs, and System Settings.
  - **Librarian (`/librarian/dashboard`)**: Catalog lookup, Issue/Return desk, Overdue & Fine collection/waiver, Reservations, Student Directory, and Circulation History.
  - **Student (`/student/dashboard`)**: Explore Books, Reservations, Borrowed Books, Reading History & Bookmarks synced to PostgreSQL, Fines, and Notifications.

## Security Hardening

- Parameterized PostgreSQL queries (`libpq` `PQexecParams`) to prevent SQL injection.
- Sliding-window rate limiting (`429 Too Many Requests`) on `/api/v1/auth/login` and `/api/v1/auth/forgot-password`.
- Security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on authenticated portals).
- Canonical path-traversal guards on static file serving.

## Local Development

1. Copy `.env.example` to `.env` and configure your PostgreSQL 18 connection variables (`DATABASE_URL` or `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`).
2. Apply migrations in `database/migrations/` and seed `database/seeds/V002__seed_librarypro_catalog.sql`.
3. Build the C++20 backend via `backend/compile_backend.cmd` (requires MSYS2 UCRT64 `g++`, `ld.lld`, `libpq`, `openssl`).
4. Run the compiled server on port `8080` from the repository root (`public/` is resolved automatically).

## Vercel Frontend Deployment

`vercel.json` is configured to deploy `public/` with clean rewrites and security headers. Because the backend is a native C++20 binary connected to PostgreSQL 18, host the backend externally and configure an API rewrite or `API_BACKEND_URL` when connecting live authentication and database features.
