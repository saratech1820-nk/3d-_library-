-- V002__seed_librarypro_catalog.sql
-- Seed data for LibraryPro Milestone 1

-- 1. Insert Categories
INSERT INTO categories (id, code, name, description) VALUES
('c0000001-0000-0000-0000-000000000001', 'CS', 'Computer Science & AI', 'Algorithms, Systems, Artificial Intelligence, and Software Engineering'),
('c0000001-0000-0000-0000-000000000002', 'ME', 'Mechanical Engineering', 'Thermodynamics, Fluid Mechanics, Robotics, and Materials'),
('c0000001-0000-0000-0000-000000000003', 'MA', 'Mathematics', 'Linear Algebra, Probability, Calculus, and Discrete Mathematics'),
('c0000001-0000-0000-0000-000000000004', 'RF', 'Reference Collection', 'Encyclopedias, Standards, Handbooks, and Rare Manuscripts')
ON CONFLICT (code) DO NOTHING;

-- 2. Insert Floor, Sections and Shelves
INSERT INTO library_floors (id, floor_number, name, description) VALUES
('f0000001-0000-0000-0000-000000000001', 1, 'Floor 01 — Engineering & Science Commons', 'Main circulation floor featuring CS, ME, Math, and Central Reading Room')
ON CONFLICT (floor_number) DO NOTHING;

INSERT INTO library_sections (id, floor_id, code, name, color_code) VALUES
('e0000001-0000-0000-0000-000000000001', 'f0000001-0000-0000-0000-000000000001', 'CS', 'Computer Science Wing', '#3166B0'),
('e0000001-0000-0000-0000-000000000002', 'f0000001-0000-0000-0000-000000000001', 'ME', 'Mechanical Engineering Wing', '#C6A36B'),
('e0000001-0000-0000-0000-000000000003', 'f0000001-0000-0000-0000-000000000001', 'MA', 'Mathematical Sciences Gallery', '#2A7B62'),
('e0000001-0000-0000-0000-000000000004', 'f0000001-0000-0000-0000-000000000001', 'RF', 'Rare & Reference Rotunda', '#8B263E')
ON CONFLICT (floor_id, code) DO NOTHING;

-- Insert 16 Shelving units (CS-A01..A04, ME-B01..B04, MA-C01..C04, RF-D01..D04)
INSERT INTO shelves (code, section_id, name, x_coord, y_coord, z_coord) VALUES
('CS-A01', 'e0000001-0000-0000-0000-000000000001', 'Algorithms & Data Structures A01', -12.0, 0.0, -10.0),
('CS-A02', 'e0000001-0000-0000-0000-000000000001', 'Artificial Intelligence & ML A02', -8.0, 0.0, -10.0),
('CS-A03', 'e0000001-0000-0000-0000-000000000001', 'Computer Systems & Networks A03', -4.0, 0.0, -10.0),
('CS-A04', 'e0000001-0000-0000-0000-000000000001', 'Programming Languages & OOP A04', 0.0, 0.0, -10.0),

('ME-B01', 'e0000001-0000-0000-0000-000000000002', 'Thermodynamics & Heat Transfer B01', -12.0, 0.0, -4.0),
('ME-B02', 'e0000001-0000-0000-0000-000000000002', 'Fluid Dynamics & Aerodynamics B02', -8.0, 0.0, -4.0),
('ME-B03', 'e0000001-0000-0000-0000-000000000002', 'Robotics & Control Systems B03', -4.0, 0.0, -4.0),
('ME-B04', 'e0000001-0000-0000-0000-000000000002', 'Materials Science & Mechanics B04', 0.0, 0.0, -4.0),

('MA-C01', 'e0000001-0000-0000-0000-000000000003', 'Linear Algebra & Matrix Theory C01', 4.0, 0.0, -10.0),
('MA-C02', 'e0000001-0000-0000-0000-000000000003', 'Probability & Stochastic Models C02', 8.0, 0.0, -10.0),
('MA-C03', 'e0000001-0000-0000-0000-000000000003', 'Multivariable Calculus & Analysis C03', 12.0, 0.0, -10.0),
('MA-C04', 'e0000001-0000-0000-0000-000000000003', 'Differential Equations & Topology C04', 16.0, 0.0, -10.0),

('RF-D01', 'e0000001-0000-0000-0000-000000000004', 'Engineering Handbooks & Codes D01', 4.0, 0.0, -4.0),
('RF-D02', 'e0000001-0000-0000-0000-000000000004', 'IEEE & ACM Proceedings D02', 8.0, 0.0, -4.0),
('RF-D03', 'e0000001-0000-0000-0000-000000000004', 'Science Encyclopedias D03', 12.0, 0.0, -4.0),
('RF-D04', 'e0000001-0000-0000-0000-000000000004', 'Special Collections & Archives D04', 16.0, 0.0, -4.0)
ON CONFLICT (code) DO NOTHING;

-- Insert sample shelf positions
DO $$
DECLARE
    s RECORD;
    t INT;
    slot INT;
BEGIN
    FOR s IN SELECT id, code FROM shelves LOOP
        FOR t IN 1..3 LOOP
            FOR slot IN 1..5 LOOP
                INSERT INTO shelf_positions (shelf_id, tier_number, slot_number, position_code)
                VALUES (s.id, t, slot, s.code || '-T' || t || '-S' || slot)
                ON CONFLICT (position_code) DO NOTHING;
            END LOOP;
        END LOOP;
    END LOOP;
END $$;

-- 3. Insert Authors
INSERT INTO authors (id, name, biography) VALUES
('a0000001-0000-0000-0000-000000000001', 'Bjarne Stroustrup', 'Creator of C++, Managing Director in the technology division of Morgan Stanley and Columbia University Professor.'),
('a0000001-0000-0000-0000-000000000002', 'Thomas H. Cormen', 'Emeritus Professor of Computer Science at Dartmouth College and co-author of Introduction to Algorithms.'),
('a0000001-0000-0000-0000-000000000003', 'Stuart Russell', 'Professor of Computer Science at UC Berkeley, renowned for research in artificial intelligence.'),
('a0000001-0000-0000-0000-000000000004', 'Peter Norvig', 'Director of Research at Google Inc., distinguished fellow in AI and computing.'),
('a0000001-0000-0000-0000-000000000005', 'Gilbert Strang', 'Professor of Mathematics at MIT, celebrated educator in linear algebra and mathematical analysis.'),
('a0000001-0000-0000-0000-000000000006', 'Frank P. Incropera', 'Fellow of ASME, recognized leader in engineering thermodynamics and heat transfer.'),
('a0000001-0000-0000-0000-000000000007', 'Martin Fowler', 'Chief Scientist at ThoughtWorks, authority on software architecture and design patterns.')
ON CONFLICT DO NOTHING;

-- 4. Insert Books
INSERT INTO books (id, isbn, title, subtitle, edition, publisher, publication_year, description, cover_image_url, page_count, language) VALUES
('b0000001-0000-0000-0000-000000000001', '978-0321563842', 'The C++ Programming Language', 'Mastering C++11 and Modern C++ Architecture', '4th Edition', 'Addison-Wesley', 2023, 'The definitive reference and architectural guide to C++, written by the language creator. Covers modern object-oriented programming, RAII, STL, and type systems.', 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&auto=format&fit=crop&q=80', 1376, 'English'),

('b0000001-0000-0000-0000-000000000002', '978-0262046305', 'Introduction to Algorithms', 'Design, Analysis and Theoretical Foundations', '4th Edition', 'MIT Press', 2022, 'The world standard in algorithms and data structures. Comprehensive coverage of dynamic programming, graph algorithms, NP-completeness, and randomized methods.', 'https://images.unsplash.com/photo-1532012164546-f432f2e3777a?w=800&auto=format&fit=crop&q=80', 1312, 'English'),

('b0000001-0000-0000-0000-000000000003', '978-0134610993', 'Artificial Intelligence: A Modern Approach', 'Foundations of Intelligent Agents and Learning Systems', '4th Edition', 'Pearson', 2021, 'The premier textbook in artificial intelligence. Explores search, knowledge representation, deep probabilistic models, reinforcement learning, and ethics.', 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&auto=format&fit=crop&q=80', 1136, 'English'),

('b0000001-0000-0000-0000-000000000004', '978-0980232776', 'Linear Algebra and Learning from Data', 'Deep Mathematical Foundations of Modern AI and Engineering', '1st Edition', 'Wellesley-Cambridge Press', 2022, 'A masterwork bridging linear algebra, multivariate calculus, optimization, and deep neural network mechanics with clarity and geometric intuition.', 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&auto=format&fit=crop&q=80', 448, 'English'),

('b0000001-0000-0000-0000-000000000005', '978-1119777144', 'Fundamentals of Heat and Mass Transfer', 'Principles and Computational Engineering Applications', '8th Edition', 'Wiley', 2021, 'The benchmark text in mechanical thermal sciences. Emphasizes first principles, finite volume heat conduction, boundary layers, and radiation.', 'https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=800&auto=format&fit=crop&q=80', 1056, 'English'),

('b0000001-0000-0000-0000-000000000006', '978-0321127426', 'Patterns of Enterprise Application Architecture', 'Object-Oriented Design, Domain Logic, and Data Mapping', '1st Edition', 'Addison-Wesley', 2023, 'Essential reading for senior software architects. Deconstructs domain models, data mappers, unit of work, repository patterns, and session concurrency.', 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80', 560, 'English')
ON CONFLICT (isbn) DO NOTHING;

-- 5. Link Book Authors
INSERT INTO book_authors (book_id, author_id, author_order) VALUES
('b0000001-0000-0000-0000-000000000001', 'a0000001-0000-0000-0000-000000000001', 1),
('b0000001-0000-0000-0000-000000000002', 'a0000001-0000-0000-0000-000000000002', 1),
('b0000001-0000-0000-0000-000000000003', 'a0000001-0000-0000-0000-000000000003', 1),
('b0000001-0000-0000-0000-000000000003', 'a0000001-0000-0000-0000-000000000004', 2),
('b0000001-0000-0000-0000-000000000004', 'a0000001-0000-0000-0000-000000000005', 1),
('b0000001-0000-0000-0000-000000000005', 'a0000001-0000-0000-0000-000000000006', 1),
('b0000001-0000-0000-0000-000000000006', 'a0000001-0000-0000-0000-000000000007', 1)
ON CONFLICT DO NOTHING;

-- 6. Link Book Categories
INSERT INTO book_categories (book_id, category_id) VALUES
('b0000001-0000-0000-0000-000000000001', 'c0000001-0000-0000-0000-000000000001'),
('b0000001-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000001'),
('b0000001-0000-0000-0000-000000000003', 'c0000001-0000-0000-0000-000000000001'),
('b0000001-0000-0000-0000-000000000004', 'c0000001-0000-0000-0000-000000000003'),
('b0000001-0000-0000-0000-000000000005', 'c0000001-0000-0000-0000-000000000002'),
('b0000001-0000-0000-0000-000000000006', 'c0000001-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- 7. Insert Physical Book Copies with Barcodes & Assigned Shelf Positions
INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000001',
    'b0000001-0000-0000-0000-000000000001',
    'LP-CS-000101',
    'ACC-2023-0101',
    'AVAILABLE',
    'NEW',
    sp.id,
    4999.00
FROM shelf_positions sp WHERE sp.position_code = 'CS-A04-T1-S1'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000002',
    'b0000001-0000-0000-0000-000000000001',
    'LP-CS-000102',
    'ACC-2023-0102',
    'AVAILABLE',
    'GOOD',
    sp.id,
    4999.00
FROM shelf_positions sp WHERE sp.position_code = 'CS-A04-T1-S2'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000003',
    'b0000001-0000-0000-0000-000000000002',
    'LP-CS-000201',
    'ACC-2023-0201',
    'AVAILABLE',
    'GOOD',
    sp.id,
    3890.00
FROM shelf_positions sp WHERE sp.position_code = 'CS-A01-T2-S3'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000004',
    'b0000001-0000-0000-0000-000000000003',
    'LP-CS-000301',
    'ACC-2023-0301',
    'AVAILABLE',
    'NEW',
    sp.id,
    5250.00
FROM shelf_positions sp WHERE sp.position_code = 'CS-A02-T1-S1'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000005',
    'b0000001-0000-0000-0000-000000000004',
    'LP-MA-000401',
    'ACC-2023-0401',
    'AVAILABLE',
    'NEW',
    sp.id,
    3450.00
FROM shelf_positions sp WHERE sp.position_code = 'MA-C01-T2-S4'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000006',
    'b0000001-0000-0000-0000-000000000005',
    'LP-ME-000501',
    'ACC-2023-0501',
    'AVAILABLE',
    'GOOD',
    sp.id,
    4100.00
FROM shelf_positions sp WHERE sp.position_code = 'ME-B01-T3-S2'
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copies (id, book_id, barcode, accession_number, status, condition, shelf_position_id, price)
SELECT
    'bc000001-0000-0000-0000-000000000007',
    'b0000001-0000-0000-0000-000000000006',
    'LP-CS-000601',
    'ACC-2023-0601',
    'AVAILABLE',
    'GOOD',
    sp.id,
    3800.00
FROM shelf_positions sp WHERE sp.position_code = 'CS-A04-T2-S5'
ON CONFLICT (barcode) DO NOTHING;

