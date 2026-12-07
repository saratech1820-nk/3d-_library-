\set ON_ERROR_STOP on

-- Run as the database owner after applying deploy.sql.
-- Set the new login's password separately through a protected prompt.
BEGIN;
SELECT pg_advisory_xact_lock(663751830);

CREATE ROLE librarypro_app LOGIN PASSWORD NULL;
GRANT CONNECT ON DATABASE librarypro TO librarypro_app;
GRANT USAGE ON SCHEMA public TO librarypro_app;
GRANT SELECT ON public.librarypro_schema_migrations, public.roles, public.permissions, public.role_permissions, public.audit_logs, public.books, public.book_copies, public.students, public.librarians, public.student_id_sequences, public.notifications, public.issue_transactions, public.return_transactions, public.reservations, public.fines, public.system_settings, public.reading_progress, public.bookmarks TO librarypro_app;
-- The C++ password verifier reads the PBKDF2 hash. This login cannot set role_id on existing users.
GRANT SELECT (id, username, email, full_name, phone, password_hash, role_id, account_status, must_change_password), INSERT (username, email, full_name, phone, password_hash, role_id, account_status, must_change_password), UPDATE (username, email, full_name, phone, password_hash, account_status, must_change_password, last_login_at, updated_at) ON public.users TO librarypro_app;
GRANT SELECT (token_hash, user_id, expires_at), INSERT (token_hash, user_id, remember_me, expires_at), DELETE ON public.sessions TO librarypro_app;
GRANT SELECT (id, user_id, token_hash, expires_at, used_at), INSERT (user_id, token_hash, expires_at), UPDATE (used_at), DELETE ON public.password_reset_tokens TO librarypro_app;
-- Preserve append-only audit records and let PostgreSQL assign their identity and time.
GRANT INSERT (actor_user_id, actor_role, action, entity_type, entity_id, details) ON public.audit_logs TO librarypro_app;
GRANT INSERT (isbn, title, subtitle, edition, publisher, publication_year, description, cover_image_url, page_count, category_code, author_names, primary_shelf, primary_shelf_position, digital_access), UPDATE (title, subtitle, author_names, publisher, category_code, description, cover_image_url, primary_shelf, primary_shelf_position, publication_year, page_count, archived, updated_at) ON public.books TO librarypro_app;
GRANT INSERT (book_id, barcode, accession_number, status, condition, price), UPDATE (status, updated_at) ON public.book_copies TO librarypro_app;
GRANT INSERT (user_id, student_id, admission_number, department_code, department_name, course, academic_year, semester, date_of_joining, created_by), UPDATE (student_id, course, semester, updated_at) ON public.students TO librarypro_app;
GRANT INSERT (user_id, librarian_id, designation, assigned_wing, permissions_scope, created_by), UPDATE (designation, assigned_wing, permissions_scope) ON public.librarians TO librarypro_app;
GRANT INSERT (academic_year, department_code, last_seq), UPDATE (last_seq) ON public.student_id_sequences TO librarypro_app;
GRANT INSERT (user_id, title, message, category), UPDATE (is_read) ON public.notifications TO librarypro_app;
GRANT INSERT (loan_number, book_id, copy_id, student_id, issued_by, issue_date, due_date, status), UPDATE (renewal_count, due_date, status) ON public.issue_transactions TO librarypro_app;
GRANT INSERT (issue_id, returned_by_staff, return_date, condition_on_return, overdue_days, fine_assessed, notes) ON public.return_transactions TO librarypro_app;
GRANT INSERT (book_id, student_id, status, queue_date), UPDATE (status, hold_expires_at, handled_by) ON public.reservations TO librarypro_app;
GRANT INSERT (issue_id, return_id, student_id, overdue_days, amount, status), UPDATE (return_id, overdue_days, amount, paid_amount, status, waiver_reason, waived_by, updated_at) ON public.fines TO librarypro_app;
GRANT INSERT (fine_id, student_id, amount, payment_method, reference_code, received_by) ON public.payments TO librarypro_app;
GRANT UPDATE (college_name, college_code, loan_period_days, max_active_loans, fine_per_day, max_renewals, renewal_days, max_reservations, updated_at) ON public.system_settings TO librarypro_app;
GRANT INSERT (user_id, book_id, last_page, max_page, total_pages, completed, updated_at), UPDATE (last_page, max_page, total_pages, completed, updated_at) ON public.reading_progress TO librarypro_app;
GRANT INSERT (user_id, book_id, page_number, label), DELETE ON public.bookmarks TO librarypro_app;

COMMIT;
