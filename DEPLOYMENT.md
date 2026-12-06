# Deploy LibraryPro

Vercel serves `public/`. The browser calls `/api/v1/…` on the frontend origin, and Vercel rewrites those requests to the Dockerized C++ server on Render. Render connects directly to Neon using libpq with certificate and hostname verification.

## 1. Prepare Neon

1. In Neon, create a project and a database named `librarypro`. Use PostgreSQL 18 and select a region close to your Render service.
2. Open **Connect**, select the intended branch, database, and role, and turn **Connection pooling** off. For the schema install, choose the database owner. Use a PostgreSQL 18 `psql` client. Keep the connection string in a secret manager or a process environment variable.
3. Run the migration from the repository root. In Bash, paste the direct URI at the hidden prompt. Preserve Neon’s connection options, change `sslmode=require` to `sslmode=verify-full`, and include `sslrootcert=system` in the URI. If there are existing query parameters, append the CA option with `&`.

   ```bash
   read -rsp "Neon migration URI: " PGDATABASE
   printf '\n'
   export PGDATABASE
   psql -X -f database/deploy.sql
   unset PGDATABASE
   ```

   The runner applies V001, V002, V003, and V004 in order in one transaction and records their versions. A fresh database should contain 31 books and 62 physical copies. V004 invalidates unused reset tokens issued by the older application.
4. For a database that predates the migration runner, back it up and test the migration on a Neon branch. If V001 through V003 were already applied successfully, register those versions before running `database/deploy.sql` so the catalog seed does not replay over existing edits. Run this only after verifying the three versions are already present in that database.

   ```sql
   BEGIN;
   SELECT pg_advisory_xact_lock(663751830);
   CREATE TABLE IF NOT EXISTS librarypro_schema_migrations (
       version integer PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   INSERT INTO librarypro_schema_migrations (version)
   VALUES (1), (2), (3) ON CONFLICT DO NOTHING;
   COMMIT;
   ```

   Before exposing an existing installation, rotate the passwords of any old demonstration accounts and revoke their sessions. Disable accounts you do not need. The current server creates only the initial administrator from operator-supplied values. It uses the existing administrator when one is already active.
5. In an interactive `psql` session connected to `librarypro` as the database owner, create a dedicated runtime role, set its generated password with the hidden prompt, and grant access after migrations. Repeat the grants if you later add tables or sequences.

   ```sql
   CREATE ROLE librarypro_app LOGIN;
   \password librarypro_app
   GRANT CONNECT ON DATABASE librarypro TO librarypro_app;
   GRANT USAGE ON SCHEMA public TO librarypro_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO librarypro_app;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO librarypro_app;
   REVOKE INSERT, UPDATE, DELETE ON librarypro_schema_migrations FROM librarypro_app;
   ```

   Use the same direct endpoint and database with the runtime role and its URL-encoded password. Preserve the URI's connection options. The container installs its CA bundle and enforces `verify-full`. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app) · [Neon role configuration](https://neon.com/docs/manage/roles#manage-roles-with-sql)

## 2. Deploy the Docker service to Render

1. Push the fixes to a branch in the GitHub repository. In Render choose **New → Blueprint**, connect the repository and select the deployment branch and root `render.yaml`. The Blueprint creates a Docker web service using the Starter plan and sets the health check to `/api/v1/ready`. Render supplies `PORT`, and the binary listens on `0.0.0.0`. [Blueprint reference](https://render.com/docs/blueprint-spec)
2. Set these service environment variables in Render.

   | Variable | Value |
   | --- | --- |
   | `LP_PRODUCTION` | `true`, set by the Blueprint |
   | `DATABASE_URL` | The Neon direct URI for the runtime role. This is a secret |
   | `LP_ALLOWED_ORIGINS` | The full Vercel HTTPS origin, such as `https://your-project.vercel.app`. List additional exact origins separated by commas with no spaces or trailing slashes |
   | `LP_BOOTSTRAP_ADMIN_EMAIL` | The first administrator's real email, for a fresh database |
   | `LP_BOOTSTRAP_ADMIN_PASSWORD` | A unique administrator password of at least 16 characters, for a fresh database |

   On an existing database with an active admin, the bootstrap values can be empty. After confirming the first login, remove the two bootstrap variables and redeploy. Through the admin portal, create librarian and student accounts and pass their generated temporary passwords to them securely.
3. To enable self-service password reset, verify a sending domain in Resend and add `LP_RESET_EMAIL_FROM` (an address at the verified domain) and `LP_RESEND_API_KEY` (a sending key) to Render. A user enters the emailed one-time token in the existing reset form. Without these settings the form directs users to the administrator. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)
4. Copy the service's assigned HTTPS URL from Render. Confirm that `/api/v1/health` returns 200 for liveness and `/api/v1/ready` returns 200 when PostgreSQL and the application schema are available. A 503 from readiness calls for checking the direct URI, CA verification, migrations, and active administrator. [Render health checks](https://render.com/docs/health-checks)

## 3. Connect Vercel to Render

1. In `vercel.json`, replace only `https://librarypro-api.example.invalid` with the assigned Render HTTPS origin. Keep `/api/:path*` on both sides of the rewrite and keep the API rule first. The reserved placeholder requires a real origin before deployment. Vercel only needs the public Render origin. Store database, mail, and bootstrap secrets in Render. [Vercel external rewrites](https://vercel.com/docs/project-configuration/vercel-json#rewrites)
2. Commit that hostname and deploy the branch to the Vercel project. Use repository root as **Root Directory**, **Other** as the framework preset, and `public` as the output directory as declared in `vercel.json`. Clear any dashboard build settings that override the static project configuration.
3. Request `/api/v1/health`, `/api/v1/ready`, and `/api/v1/books` on the **Vercel** URL. Each should return JSON and HTTP 200. Test `/api/v1/auth/me` signed out for a JSON 401. If Render returns 200 and Vercel returns 404, check the deployed branch, repository root, and rewrite destination. If a portal mutation returns 403 with `CSRF_REJECTED`, confirm that the exact frontend origin is listed in Render and the browser is sending `X-LibraryPro-Request: 1`.
4. In a browser, sign in with each role on the Vercel domain. Confirm the session cookie is `Secure`, `HttpOnly`, `SameSite=Lax`, and scoped to the frontend host. On a disposable Neon branch, create and edit a book, reserve it as a student, allocate, issue, and return it as a librarian, then redeploy the backend and confirm the resulting records are still present. Exercise reset email delivery if enabled. Run these checks on a preview origin explicitly listed in `LP_ALLOWED_ORIGINS` before changing production traffic.

## Local build and integration test

- Linux with CMake, a C++20 compiler, OpenSSL, libpq, libcurl, and threads.

  ```bash
  cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
  cmake --build build --parallel
  ./build/librarypro_portal
  ```

- Windows with MSYS2 UCRT64 GCC, PostgreSQL/libpq, OpenSSL, libcurl, CMake, and Ninja. Ensure the UCRT64 `bin` folder is on `PATH` when running the executable so Windows can load its DLLs.

  ```powershell
  .\backend\compile_backend.cmd
  .\build\librarypro_portal.exe
  ```

  On a fresh build directory, set `LIBRARYPRO_CXX` to the full path of the UCRT64 `clang++.exe` if using Clang. Set `MSYS2_ROOT` if MSYS2 is installed outside `C:\msys64`.

Export a local `DATABASE_URL` or the standard `PG*` connection settings, apply `database/deploy.sql`, and set the bootstrap variables before the first start. The server defaults to port 8080 and serves the existing static UI from the repository root. For a disposable test database, set `LP_BOOTSTRAP_ADMIN_EMAIL` and `LP_BOOTSTRAP_ADMIN_PASSWORD` in the test process environment. Run `python tests/integration.py --server ./build/librarypro_portal` on Linux or point `--server` to the Windows executable. The test creates real records, restarts the process, and verifies persistence. GitHub Actions builds the Dockerfile and runs the same suite against disposable PostgreSQL on Linux.
