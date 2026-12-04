-- V001__init_librarypro_schema.sql
-- LibraryPro PostgreSQL Schema Migration
-- Milestone 1 Catalog & Infrastructure Schema

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types for physical copy status and conditions
DO $$ BEGIN
    CREATE TYPE copy_status AS ENUM ('AVAILABLE', 'LOANED', 'RESERVED', 'INSPECTION', 'LOST');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE item_condition AS ENUM ('NEW', 'GOOD', 'FAIR', 'DAMAGED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 1. Categories Table
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Authors Table
CREATE TABLE IF NOT EXISTS authors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(256) NOT NULL,
    biography TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Books (Titles) Table
CREATE TABLE IF NOT EXISTS books (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    isbn VARCHAR(20) NOT NULL UNIQUE,
    title VARCHAR(512) NOT NULL,
    subtitle VARCHAR(512),
    edition VARCHAR(64),
    publisher VARCHAR(256),
    publication_year INT CHECK (publication_year > 1400 AND publication_year <= EXTRACT(YEAR FROM CURRENT_DATE) + 1),
    description TEXT,
    cover_image_url VARCHAR(1024),
    page_count INT CHECK (page_count > 0),
    language VARCHAR(32) NOT NULL DEFAULT 'English',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Book Authors Join Table (Many-to-Many)
CREATE TABLE IF NOT EXISTS book_authors (
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES authors(id) ON DELETE RESTRICT,
    author_order INT NOT NULL DEFAULT 1,
    PRIMARY KEY (book_id, author_id)
);

-- 5. Book Categories Join Table (Many-to-Many)
CREATE TABLE IF NOT EXISTS book_categories (
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    PRIMARY KEY (book_id, category_id)
);

-- 6. Library Location Hierarchy (Floors, Sections, Shelves, Positions)
CREATE TABLE IF NOT EXISTS library_floors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_number INT NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS library_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_id UUID NOT NULL REFERENCES library_floors(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(128) NOT NULL,
    color_code VARCHAR(16) DEFAULT '#3166B0',
    UNIQUE (floor_id, code)
);

CREATE TABLE IF NOT EXISTS shelves (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES library_sections(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL UNIQUE, -- e.g. CS-A01, ME-B02
    name VARCHAR(128) NOT NULL,
    x_coord NUMERIC(8, 3) NOT NULL DEFAULT 0.0,
    y_coord NUMERIC(8, 3) NOT NULL DEFAULT 0.0,
    z_coord NUMERIC(8, 3) NOT NULL DEFAULT 0.0,
    tier_count INT NOT NULL DEFAULT 5,
    capacity INT NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS shelf_positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shelf_id UUID NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
    tier_number INT NOT NULL CHECK (tier_number >= 1),
    slot_number INT NOT NULL CHECK (slot_number >= 1),
    position_code VARCHAR(64) NOT NULL UNIQUE, -- e.g. CS-A01-T2-S14
    UNIQUE (shelf_id, tier_number, slot_number)
);

-- 7. Physical Book Copies Table
CREATE TABLE IF NOT EXISTS book_copies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    barcode VARCHAR(64) NOT NULL UNIQUE,
    accession_number VARCHAR(64) NOT NULL UNIQUE,
    status copy_status NOT NULL DEFAULT 'AVAILABLE',
    condition item_condition NOT NULL DEFAULT 'GOOD',
    shelf_position_id UUID REFERENCES shelf_positions(id) ON DELETE SET NULL,
    acquisition_date DATE NOT NULL DEFAULT CURRENT_DATE,
    price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for high-performance searching
CREATE INDEX IF NOT EXISTS idx_books_isbn ON books(isbn);
CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
CREATE INDEX IF NOT EXISTS idx_book_copies_book_id ON book_copies(book_id);
CREATE INDEX IF NOT EXISTS idx_book_copies_status ON book_copies(status);
CREATE INDEX IF NOT EXISTS idx_book_copies_barcode ON book_copies(barcode);
CREATE INDEX IF NOT EXISTS idx_shelves_code ON shelves(code);

