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
│   └── compile_backend.cmd     # MSYS2 UCRT64 entry point for the CMake build
├── database/                   # PostgreSQL 18 schema migrations & catalog seed
│   ├── migrations/
│   │   ├── V001__init_librarypro_schema.sql
│   │   └── V003__enterprise_rbac_portal.sql
│   └── seeds/
│       └── V002__seed_librarypro_catalog.sql
├── CMakeLists.txt               # Native Linux and Windows build
├── Dockerfile                   # Multi-stage Linux build and runtime
├── render.yaml                  # Render web service and readiness check
├── .env.example                # Backend environment variable template
├── .gitignore                  # Excludes .env, binaries, pgdata, and logs
└── vercel.json                 # Vercel static frontend configuration & security headers
```

## Features

- **Public Digital Library (`/`)**: Vintage editorial reading room, animated 3D shelf with 31+ academic titles across 4 categories, direct-click book opening, and 2-page physical page-turning reader (200+ pages per title, TOC, bookmarks, progress persistence).
- **Centralized Authentication (`/login`)**: Unified login, Remember Me, email-based password recovery when configured, PBKDF2-SHA256 hashing, and HttpOnly session cookies.
- **Role-Based Dashboards**:
  - **Administrator (`/admin/dashboard`)**: Books, Categories, Student & Librarian lifecycle management, Circulation, Reservations, Fines, CSV/Print Reports, Notifications, Audit Logs, and System Settings.
  - **Librarian (`/librarian/dashboard`)**: Catalog lookup, Issue/Return desk, Overdue & Fine collection/waiver, Reservations, Student Directory, and Circulation History.
  - **Student (`/student/dashboard`)**: Explore Books, Reservations, Borrowed Books, Reading History & Bookmarks synced to PostgreSQL, Fines, and Notifications.

## Security Hardening

- Parameterized PostgreSQL queries (`libpq` `PQexecParams`) to prevent SQL injection.
- API role checks, same-origin CSRF protection, and per-identifier rate limiting on login and password-reset requests.
- Security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on authenticated portals).
- Canonical path-traversal guards on static file serving.

## Local Development

1. Configure the PostgreSQL connection in the process environment, using `DATABASE_URL` or local `PG*` variables. See `.env.example` for variable names.
2. Run `psql -X -f database/deploy.sql` and set the initial administrator bootstrap variables for the first run.
3. Build via CMake on Linux or run `backend\compile_backend.cmd` on Windows. Start the executable from the repository root. The local port defaults to 8080.

## Production Deployment

Deploy the native C++20 backend to Render, prepare the Neon PostgreSQL database, and set the external `/api/` rewrite on Vercel. See the [deployment and verification guide](DEPLOYMENT.md).
