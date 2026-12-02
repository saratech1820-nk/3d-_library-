-- V003__enterprise_rbac_portal.sql
-- LibraryPro Enterprise RBAC, Student ID Generator, Circulation, Reading Progress & Audit Schema
-- Non-destructive migration extending V001 & V002

-- 0. Ensure valid sections & shelves exist (fixes non-hex UUIDs from V002)
INSERT INTO library_floors (id, floor_number, name, description) VALUES
('f0000001-0000-0000-0000-000000000001', 1, 'Floor 01 — Engineering & Science Commons', 'Main circulation floor featuring CS, AI, Data Science, Math, and Engineering wings')
ON CONFLICT (floor_number) DO NOTHING;

INSERT INTO library_sections (id, floor_id, code, name, color_code) VALUES
('50000001-0000-0000-0000-000000000001', 'f0000001-0000-0000-0000-000000000001', 'CS', 'Computer Science & Programming Wing', '#233b2e'),
('50000001-0000-0000-0000-000000000002', 'f0000001-0000-0000-0000-000000000001', 'AI', 'Artificial Intelligence & ML Gallery', '#3a3454'),
('50000001-0000-0000-0000-000000000003', 'f0000001-0000-0000-0000-000000000001', 'DM', 'Data Science & Mathematics Gallery', '#2f4552'),
('50000001-0000-0000-0000-000000000004', 'f0000001-0000-0000-0000-000000000001', 'SE', 'Software Engineering & Technology Wing', '#5b4b25')
ON CONFLICT (floor_id, code) DO NOTHING;

INSERT INTO categories (code, name, description) VALUES
('CS', 'Computer Science & Programming', 'Algorithms, Systems, Languages, and Architecture'),
('AI', 'Artificial Intelligence & Machine Learning', 'Intelligent Agents, Deep Learning, NLP, Vision, and RL'),
('DM', 'Data Science & Mathematics', 'Linear Algebra, Probability, Statistics, Thermal & Data Mining'),
('SE', 'Software Engineering & Technology', 'Software Design, Distributed Systems, Web, Cloud, and Security')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

INSERT INTO shelves (code, section_id, name, x_coord, y_coord, z_coord) VALUES
('CS-A01', '50000001-0000-0000-0000-000000000001', 'Algorithms & Core CS A01', -12.0, 0.0, -10.0),
('CS-A02', '50000001-0000-0000-0000-000000000001', 'AI & Cognition A02', -8.0, 0.0, -10.0),
('CS-A03', '50000001-0000-0000-0000-000000000001', 'Systems & Networks A03', -4.0, 0.0, -10.0),
('CS-A04', '50000001-0000-0000-0000-000000000001', 'Languages & Patterns A04', 0.0, 0.0, -10.0),
('AI-B01', '50000001-0000-0000-0000-000000000002', 'Machine Learning & Deep Nets B01', -12.0, 0.0, -4.0),
('AI-B02', '50000001-0000-0000-0000-000000000002', 'NLP, Vision & RL B02', -8.0, 0.0, -4.0),
('DM-C01', '50000001-0000-0000-0000-000000000003', 'Linear Algebra & Optimization C01', 4.0, 0.0, -10.0),
('DM-C02', '50000001-0000-0000-0000-000000000003', 'Probability, Statistics & Data Mining C02', 8.0, 0.0, -10.0),
('ME-B01', '50000001-0000-0000-0000-000000000003', 'Thermal & Engineering Sciences B01', 12.0, 0.0, -10.0),
('SE-D01', '50000001-0000-0000-0000-000000000004', 'Software Architecture & Web D01', 4.0, 0.0, -4.0),
('SE-D02', '50000001-0000-0000-0000-000000000004', 'Cloud, Distributed & Security D02', 8.0, 0.0, -4.0)
ON CONFLICT (code) DO NOTHING;

-- 1. Extend Books table non-destructively
ALTER TABLE books ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE books ADD COLUMN IF NOT EXISTS digital_access BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE books ADD COLUMN IF NOT EXISTS category_code VARCHAR(32) NOT NULL DEFAULT 'CS';
ALTER TABLE books ADD COLUMN IF NOT EXISTS author_names VARCHAR(512) NOT NULL DEFAULT '';
ALTER TABLE books ADD COLUMN IF NOT EXISTS primary_shelf VARCHAR(32) NOT NULL DEFAULT 'CS-A01';
ALTER TABLE books ADD COLUMN IF NOT EXISTS primary_shelf_position VARCHAR(64) NOT NULL DEFAULT 'CS-A01-T1-S1';

-- 2. Roles & Permissions
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(64) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- 3. Users, Sessions & Password Resets
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(64) NOT NULL UNIQUE,
    email VARCHAR(256) NOT NULL UNIQUE,
    full_name VARCHAR(256) NOT NULL,
    phone VARCHAR(32) NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role_id UUID NOT NULL REFERENCES roles(id),
    account_status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'INACTIVE', 'LOCKED', 'PENDING_ACTIVATION')),
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    remember_me BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Students & Atomic Student ID Generator Sequence Table
CREATE TABLE IF NOT EXISTS student_id_sequences (
    academic_year VARCHAR(4) NOT NULL,
    department_code VARCHAR(8) NOT NULL,
    last_seq INT NOT NULL DEFAULT 0,
    PRIMARY KEY (academic_year, department_code)
);

CREATE TABLE IF NOT EXISTS students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    student_id VARCHAR(32) NOT NULL UNIQUE,
    admission_number VARCHAR(64) NOT NULL UNIQUE,
    department_code VARCHAR(8) NOT NULL,
    department_name VARCHAR(128) NOT NULL,
    course VARCHAR(128) NOT NULL,
    academic_year VARCHAR(8) NOT NULL,
    semester INT NOT NULL DEFAULT 1 CHECK (semester >= 1 AND semester <= 12),
    date_of_joining DATE NOT NULL DEFAULT CURRENT_DATE,
    max_loans INT NOT NULL DEFAULT 3,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_students_student_id ON students(student_id);

-- 5. Librarians
CREATE TABLE IF NOT EXISTS librarians (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    librarian_id VARCHAR(32) NOT NULL UNIQUE,
    designation VARCHAR(128) NOT NULL DEFAULT 'Assistant Librarian',
    assigned_wing VARCHAR(128) NOT NULL DEFAULT 'Central Circulation Desk',
    permissions_scope VARCHAR(256) NOT NULL DEFAULT 'CIRCULATION,CATALOG_SEARCH,RESERVATIONS,FINES_COLLECT',
    date_of_joining DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Issue & Return Transactions
CREATE TABLE IF NOT EXISTS issue_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_number VARCHAR(48) NOT NULL UNIQUE,
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
    copy_id UUID NOT NULL REFERENCES book_copies(id) ON DELETE RESTRICT,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    issued_by UUID REFERENCES users(id) ON DELETE SET NULL,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    renewal_count INT NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'OVERDUE', 'RETURNED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_issue_student ON issue_transactions(student_id);
CREATE INDEX IF NOT EXISTS idx_issue_status ON issue_transactions(status);

CREATE TABLE IF NOT EXISTS return_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL UNIQUE REFERENCES issue_transactions(id) ON DELETE RESTRICT,
    returned_by_staff UUID REFERENCES users(id) ON DELETE SET NULL,
    return_date DATE NOT NULL DEFAULT CURRENT_DATE,
    condition_on_return VARCHAR(24) NOT NULL DEFAULT 'GOOD',
    overdue_days INT NOT NULL DEFAULT 0,
    fine_assessed NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. Reservations
CREATE TABLE IF NOT EXISTS reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    copy_id UUID REFERENCES book_copies(id) ON DELETE SET NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'HOLD_READY', 'FULFILLED', 'CANCELLED', 'EXPIRED')),
    queue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    hold_expires_at DATE,
    handled_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_resv_student ON reservations(student_id);

-- 8. Fines & Payments
CREATE TABLE IF NOT EXISTS fines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES issue_transactions(id) ON DELETE CASCADE,
    return_id UUID REFERENCES return_transactions(id) ON DELETE SET NULL,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    overdue_days INT NOT NULL DEFAULT 0,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    paid_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
    status VARCHAR(24) NOT NULL DEFAULT 'OUTSTANDING' CHECK (status IN ('OUTSTANDING', 'PARTIAL', 'PAID', 'WAIVED')),
    waiver_reason TEXT NOT NULL DEFAULT '',
    waived_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fine_id UUID NOT NULL REFERENCES fines(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(32) NOT NULL DEFAULT 'DESK_CASH',
    reference_code VARCHAR(64) NOT NULL,
    received_by UUID REFERENCES users(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 9. Notifications, Bookmarks, Reading Progress & Audit Logs
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    page_number INT NOT NULL CHECK (page_number >= 1),
    label VARCHAR(256) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, book_id, page_number)
);

CREATE TABLE IF NOT EXISTS reading_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    last_page INT NOT NULL DEFAULT 1 CHECK (last_page >= 1),
    max_page INT NOT NULL DEFAULT 1 CHECK (max_page >= 1),
    total_pages INT NOT NULL DEFAULT 220 CHECK (total_pages >= 1),
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS system_settings (
    id INT PRIMARY KEY CHECK (id = 1),
    college_name VARCHAR(256) NOT NULL DEFAULT 'Imperial Institute of Science & Technology',
    college_code VARCHAR(32) NOT NULL DEFAULT 'IIST-CENTRAL',
    loan_period_days INT NOT NULL DEFAULT 14,
    max_active_loans INT NOT NULL DEFAULT 3,
    fine_per_day NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
    max_renewals INT NOT NULL DEFAULT 1,
    renewal_days INT NOT NULL DEFAULT 7,
    max_reservations INT NOT NULL DEFAULT 3,
    hold_expiry_days INT NOT NULL DEFAULT 3,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO system_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 10. Seed Roles & Permissions
INSERT INTO roles (code, name, description) VALUES
('ADMIN', 'Administrator', 'Full governance over books, students, librarians, settings, reports, and audits'),
('LIBRARIAN', 'Librarian', 'Operational circulation desk: search, issue, return, reservations, and fine collection'),
('STUDENT', 'Student', 'Academic borrower & digital reader: browse, reserve, borrow history, bookmarks, and profile')
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, description) VALUES
('dashboard.view', 'Access assigned portal dashboard'),
('books.read', 'View catalog and availability'),
('books.write', 'Add and edit catalog books and copies'),
('books.delete', 'Archive or delete catalog books'),
('students.manage', 'Create, edit, activate/deactivate students and generate Student IDs'),
('students.read', 'Search and view student directory'),
('librarians.manage', 'Create, edit, and manage librarian accounts'),
('circulation.issue', 'Issue physical book copies to students'),
('circulation.return', 'Process returns and assess overdue fines'),
('reservations.manage', 'Approve, fulfill, or cancel reservations'),
('reservations.request', 'Request book reservations'),
('fines.manage', 'Record payments and waive fines'),
('fines.view_own', 'View own fines'),
('reports.full', 'Access all administrative reports and exports'),
('reports.limited', 'Access circulation operational reports'),
('settings.manage', 'Modify borrowing policies and system settings'),
('audit.view', 'Inspect system audit trail')
ON CONFLICT (code) DO NOTHING;

-- Assign Role Permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'ADMIN'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'dashboard.view', 'books.read', 'students.read',
    'circulation.issue', 'circulation.return', 'reservations.manage',
    'fines.manage', 'reports.limited'
) WHERE r.code = 'LIBRARIAN'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN (
    'dashboard.view', 'books.read', 'reservations.request', 'fines.view_own'
) WHERE r.code = 'STUDENT'
ON CONFLICT DO NOTHING;

-- 11. Seed all 31 Books & Physical Copies into PostgreSQL (syncs V002 + remaining 25 books)
INSERT INTO books (id, isbn, title, subtitle, edition, publisher, publication_year, description, page_count, category_code, author_names, primary_shelf, primary_shelf_position, digital_access) VALUES
('b0000001-0000-0000-0000-000000000001', '978-0321563842', 'The C++ Programming Language', 'Mastering C++11 and Modern C++ Architecture', '4th Edition', 'Addison-Wesley', 2023, 'The definitive reference and architectural guide to C++, written by the language creator.', 250, 'CS', 'Bjarne Stroustrup', 'CS-A04', 'CS-A04-T1-S1', TRUE),
('b0000001-0000-0000-0000-000000000002', '978-0262046305', 'Introduction to Algorithms', 'Design, Analysis and Theoretical Foundations', '4th Edition', 'MIT Press', 2022, 'The world standard in algorithms and data structures.', 240, 'CS', 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein', 'CS-A01', 'CS-A01-T2-S3', TRUE),
('b0000001-0000-0000-0000-000000000003', '978-0134610993', 'Artificial Intelligence: A Modern Approach', 'Foundations of Intelligent Agents and Learning Systems', '4th Edition', 'Pearson', 2021, 'The premier textbook in artificial intelligence.', 260, 'AI', 'Stuart Russell, Peter Norvig', 'CS-A02', 'CS-A02-T1-S1', TRUE),
('b0000001-0000-0000-0000-000000000004', '978-0980232776', 'Linear Algebra and Learning from Data', 'Deep Mathematical Foundations of Modern AI and Engineering', '1st Edition', 'Wellesley-Cambridge Press', 2022, 'A masterwork bridging linear algebra, calculus, optimization, and deep learning.', 240, 'DM', 'Gilbert Strang', 'DM-C01', 'DM-C01-T2-S4', TRUE),
('b0000001-0000-0000-0000-000000000005', '978-1119777144', 'Fundamentals of Heat and Mass Transfer', 'Principles and Computational Engineering Applications', '8th Edition', 'Wiley', 2021, 'The benchmark engineering text in thermal sciences and transport phenomena.', 240, 'DM', 'Frank P. Incropera, Theodore L. Bergman, Adrienne S. Lavine, David P. DeWitt', 'ME-B01', 'ME-B01-T3-S2', TRUE),
('b0000001-0000-0000-0000-000000000006', '978-0321127426', 'Patterns of Enterprise Application Architecture', 'Object-Oriented Design, Domain Logic, and Data Mapping', '1st Edition', 'Addison-Wesley', 2023, 'Essential reading for senior software architects.', 220, 'SE', 'Martin Fowler', 'CS-A04', 'CS-A04-T2-S5', TRUE),
('b0000001-0000-0000-0000-000000000103', '978-0132350884', 'Clean Code', 'A Handbook of Agile Software Craftsmanship', '1st Edition', 'Prentice Hall', 2021, 'Practical principles and heuristics for readable, maintainable code.', 220, 'CS', 'Robert C. Martin', 'CS-A03', 'CS-A03-T1-S2', TRUE),
('b0000001-0000-0000-0000-000000000104', '978-0201633610', 'Design Patterns', 'Elements of Reusable Object-Oriented Software', 'Classic Edition', 'Addison-Wesley', 2020, 'Foundational Gang of Four catalog of 23 object-oriented design patterns.', 240, 'CS', 'Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides', 'CS-A04', 'CS-A04-T1-S3', TRUE),
('b0000001-0000-0000-0000-000000000105', '978-0136681557', 'Computer Networking', 'A Top-Down Approach to Protocols and Internet Architecture', '8th Edition', 'Pearson', 2021, 'Internet architecture from application layer protocols down to physical links.', 240, 'CS', 'James F. Kurose, Keith W. Ross', 'CS-A03', 'CS-A03-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000106', '978-1119800361', 'Operating System Concepts', 'Processes, Concurrency, Virtual Memory, and Kernel Design', '10th Edition', 'Wiley', 2021, 'Exposition of modern operating system internals, scheduling, and virtual memory.', 240, 'CS', 'Abraham Silberschatz, Peter Baer Galvin, Greg Gagne', 'CS-A03', 'CS-A03-T2-S4', TRUE),
('b0000001-0000-0000-0000-000000000107', '978-0078022159', 'Database System Concepts', 'Relational Theory, Query Optimization, and Transaction Recovery', '7th Edition', 'McGraw-Hill', 2020, 'Relational algebra, SQL execution, B+ trees, MVCC, and ARIES recovery.', 240, 'CS', 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan', 'CS-A01', 'CS-A01-T1-S4', TRUE),
('b0000001-0000-0000-0000-000000000108', '978-0135160930', 'Computer Organization and Architecture', 'Instruction Sets, Pipelining, Cache Hierarchies, and RISC-V', '11th Edition', 'Pearson', 2022, 'Digital logic datapaths, pipelining, branch prediction, and cache coherence.', 220, 'CS', 'William Stallings', 'CS-A03', 'CS-A03-T3-S1', TRUE),
('b0000001-0000-0000-0000-000000000109', '978-1118771334', 'Data Structures and Algorithms', 'Abstract Data Types, Trees, Heaps, and Balanced Indexing', '6th Edition', 'Wiley', 2020, 'Fundamental data structures from lists and skip lists to balanced trees and graphs.', 220, 'CS', 'Michael T. Goodrich, Roberto Tamassia, Michael H. Goldwasser', 'CS-A01', 'CS-A01-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000110', '978-0262542364', 'Programming with Python', 'Computational Thinking, Data Models, and Idiomatic Python', '3rd Edition', 'MIT Press', 2021, 'Problem decomposition, Python object semantics, generators, and scientific computing.', 220, 'CS', 'John V. Guttag', 'CS-A04', 'CS-A04-T3-S2', TRUE),
('b0000001-0000-0000-0000-000000000112', '978-1098125974', 'Hands-On Machine Learning', 'Scikit-Learn, Keras, and TensorFlow End-to-End Pipelines', '3rd Edition', 'O''Reilly Media', 2022, 'Actionable guide to production machine learning and deep neural architectures.', 240, 'AI', 'Aurélien Géron', 'AI-B01', 'AI-B01-T1-S2', TRUE),
('b0000001-0000-0000-0000-000000000113', '978-0262035613', 'Deep Learning', 'Mathematical Foundations, Optimization, and Generative Models', '1st Edition', 'MIT Press', 2020, 'Authoritative mathematical monograph on deep neural networks and generative models.', 250, 'AI', 'Ian Goodfellow, Yoshua Bengio, Aaron Courville', 'AI-B01', 'AI-B01-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000114', '978-0387310732', 'Pattern Recognition and Machine Learning', 'Bayesian Inference, Graphical Models, and Kernel Methods', '1st Edition', 'Springer', 2020, 'Bayesian pattern recognition, kernel machines, EM, and variational inference.', 240, 'AI', 'Christopher M. Bishop', 'AI-B01', 'AI-B01-T2-S3', TRUE),
('b0000001-0000-0000-0000-000000000115', '978-0999870501', 'Machine Learning Yearning', 'Technical Strategy for AI Engineers and Research Teams', '1st Edition', 'DeepLearning.AI Press', 2020, 'Engineering playbook for diagnosing bias, variance, and ML system architecture.', 220, 'AI', 'Andrew Ng', 'AI-B01', 'AI-B01-T3-S1', TRUE),
('b0000001-0000-0000-0000-000000000116', '978-0131873216', 'Natural Language Processing', 'Speech and Language Processing from N-Grams to Large Language Models', '3rd Edition Draft', 'Pearson', 2023, 'Computational linguistics and neural NLP from tokenization to retrieval QA.', 240, 'AI', 'Daniel Jurafsky, James H. Martin', 'AI-B02', 'AI-B02-T1-S1', TRUE),
('b0000001-0000-0000-0000-000000000117', '978-3030343712', 'Computer Vision', 'Algorithms and Applications in Image Formation, Geometry, and Recognition', '2nd Edition', 'Springer', 2022, 'Camera geometry, stereo reconstruction, optical flow, and deep visual recognition.', 240, 'AI', 'Richard Szeliski', 'AI-B02', 'AI-B02-T1-S4', TRUE),
('b0000001-0000-0000-0000-000000000118', '978-0262039246', 'Reinforcement Learning', 'An Introduction to Sequential Decision Making and Policy Optimization', '2nd Edition', 'MIT Press', 2020, 'Canonical treatise on bandits, MDPs, TD learning, and policy gradients.', 240, 'AI', 'Richard S. Sutton, Andrew G. Barto', 'AI-B02', 'AI-B02-T2-S2', TRUE),
('b0000001-0000-0000-0000-000000000121', '978-1492072942', 'Statistics for Data Science', 'Exploratory Inference, Resampling, Regression, and Experimental Design', '2nd Edition', 'O''Reilly Media', 2020, 'Sampling bias, bootstrap intervals, hypothesis testing, and causal inference.', 220, 'DM', 'Peter Bruce, Andrew Bruce, Peter Gedeck', 'DM-C02', 'DM-C02-T1-S1', TRUE),
('b0000001-0000-0000-0000-000000000122', '978-1108455145', 'Mathematics for Machine Learning', 'Linear Algebra, Analytic Geometry, Vector Calculus, and Optimization', '1st Edition', 'Cambridge University Press', 2020, 'Mathematical bridge from linear algebra and calculus to PCA, GMMs, and SVMs.', 240, 'DM', 'Marc Peter Deisenroth, A. Aldo Faisal, Cheng Soon Ong', 'DM-C01', 'DM-C01-T1-S2', TRUE),
('b0000001-0000-0000-0000-000000000123', '978-1138369917', 'Introduction to Probability', 'Conditioning, Random Variables, Transforms, and Markov Chains', '2nd Edition', 'CRC Press', 2020, 'Probability stories, conditioning strategies, MGFs, and Markov chains.', 220, 'DM', 'Joseph K. Blitzstein, Jessica Hwang', 'DM-C02', 'DM-C02-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000124', '978-0128117606', 'Data Mining Concepts and Techniques', 'Warehousing, Frequent Patterns, Clustering, and Outlier Analytics', '4th Edition', 'Morgan Kaufmann', 2022, 'Data preprocessing, OLAP cubes, association mining, clustering, and anomalies.', 220, 'DM', 'Jiawei Han, Jian Pei, Hanghang Tong', 'DM-C02', 'DM-C02-T2-S4', TRUE),
('b0000001-0000-0000-0000-000000000125', '978-0133943030', 'Software Engineering', 'Processes, Requirements, Dependability, and Large-Scale Systems', '10th Edition', 'Pearson', 2021, 'Agile/plan-driven lifecycles, requirements, reliability, and DevOps delivery.', 240, 'SE', 'Ian Sommerville', 'SE-D01', 'SE-D01-T1-S1', TRUE),
('b0000001-0000-0000-0000-000000000126', '978-1736049112', 'System Design Interview', 'Scalable Distributed Architecture, Caching, Sharding, and Rate Limiting', '1st Edition', 'ByteByteGo Press', 2022, 'Blueprint for designing planetary-scale distributed services.', 220, 'SE', 'Alex Xu', 'SE-D02', 'SE-D02-T1-S2', TRUE),
('b0000001-0000-0000-0000-000000000127', '978-1118907443', 'Web Development with HTML, CSS and JavaScript', 'Semantic Markup, Responsive Layout Systems, and Interactive DOM Architecture', '2nd Edition', 'Wiley', 2021, 'Modern standards-based web engineering, CSS Grid, accessibility, and JS.', 220, 'SE', 'Jon Duckett', 'SE-D01', 'SE-D01-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000128', '978-1484241516', 'Full Stack Development', 'Modern Client-Server Architecture, APIs, Persistence, and Deployment', '1st Edition', 'Apress', 2021, 'Bridges frontend SPA state, REST APIs, relational persistence, and containers.', 220, 'SE', 'Chris Northwood', 'SE-D01', 'SE-D01-T2-S4', TRUE),
('b0000001-0000-0000-0000-000000000129', '978-0133387520', 'Cloud Computing', 'Virtualization, Distributed Storage, Serverless, and Elasticity', '2nd Edition', 'Prentice Hall', 2021, 'Cloud-native architecture, containers, Kubernetes, serverless, and FinOps.', 220, 'SE', 'Thomas Erl, Zaigham Mahmood, Ricardo Puttini', 'SE-D02', 'SE-D02-T2-S1', TRUE),
('b0000001-0000-0000-0000-000000000130', '978-0135774779', 'Cybersecurity Fundamentals', 'Cryptography, Network Defense, Application Hardening, and Incident Response', '4th Edition', 'Pearson', 2022, 'Security engineering: cryptography, PKI, authentication, hardening, and forensics.', 220, 'SE', 'Chuck Easttom', 'SE-D02', 'SE-D02-T2-S4', TRUE)
ON CONFLICT (id) DO UPDATE SET
    category_code = EXCLUDED.category_code,
    author_names = EXCLUDED.author_names,
    primary_shelf = EXCLUDED.primary_shelf,
    primary_shelf_position = EXCLUDED.primary_shelf_position,
    digital_access = TRUE;

-- Sync metadata for any V002 books matched by ISBN
UPDATE books b SET
    category_code = COALESCE(NULLIF(b.category_code, ''), 'CS'),
    digital_access = TRUE
WHERE b.category_code IS NULL OR b.category_code = '';

-- Ensure every book has at least 2 physical copies in book_copies
DO $$
DECLARE
    bk RECORD;
    existing_cnt INT;
    short_code TEXT;
BEGIN
    FOR bk IN SELECT id, isbn, category_code FROM books WHERE archived = FALSE LOOP
        SELECT COUNT(*) INTO existing_cnt FROM book_copies WHERE book_id = bk.id;
        short_code := UPPER(SUBSTRING(REPLACE(bk.id::text, '-', ''), 28, 5));
        IF existing_cnt < 1 THEN
            INSERT INTO book_copies (book_id, barcode, accession_number, status, condition, price)
            VALUES (bk.id, 'LP-' || bk.category_code || '-' || short_code || '1', 'ACC-2026-' || short_code || '1', 'AVAILABLE', 'NEW', 3500.00)
            ON CONFLICT DO NOTHING;
        END IF;
        IF existing_cnt < 2 THEN
            INSERT INTO book_copies (book_id, barcode, accession_number, status, condition, price)
            VALUES (bk.id, 'LP-' || bk.category_code || '-' || short_code || '2', 'ACC-2026-' || short_code || '2', 'AVAILABLE', 'GOOD', 3500.00)
            ON CONFLICT DO NOTHING;
        END IF;
    END LOOP;
END $$;

