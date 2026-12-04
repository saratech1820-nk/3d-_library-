#pragma once

#include <string>
#include <vector>
#include <sstream>
#include <iomanip>
#include <optional>
#include <algorithm>
#include "../infra/PgDatabase.hpp"
#include "../infra/Json.hpp"
#include "../infra/Security.hpp"

namespace librarypro::services {

using infra::JsonParser;
using infra::JsonValue;
using infra::PgDatabase;
using infra::PgResult;
using infra::Security;

struct AuthContext {
    bool authenticated{false};
    std::string userId;
    std::string username;
    std::string email;
    std::string fullName;
    std::string phone;
    std::string roleCode; // ADMIN, LIBRARIAN, STUDENT
    std::string roleName;
    std::string accountStatus;
    bool mustChangePassword{false};
    std::string studentPk;
    std::string studentId;
    std::string departmentCode;
    std::string departmentName;
    std::string course;
    std::string academicYear;
    int semester{1};
    std::string admissionNumber;
    std::string librarianPk;
    std::string librarianId;
    std::string designation;
    std::string assignedWing;
    std::string permissionsScope;
    std::vector<std::string> permissions;
};

struct ApiReply {
    int status{200};
    std::string statusText{"OK"};
    std::string body{"{}"};
    std::vector<std::pair<std::string, std::string>> extraHeaders;
};

class EnterpriseBackend {
private:
    PgDatabase db_;

    static std::string esc(const std::string& s) {
        return JsonParser::escape(s);
    }

    static ApiReply jsonOk(const std::string& jsonBody, int status = 200, const std::string& text = "OK") {
        return ApiReply{status, text, jsonBody, {}};
    }

    static ApiReply jsonError(int status, const std::string& text, const std::string& code, const std::string& message) {
        std::ostringstream ss;
        ss << "{\"error\":{\"code\":\"" << esc(code) << "\",\"message\":\"" << esc(message) << "\"}}";
        return ApiReply{status, text, ss.str(), {}};
    }

    static std::string upperTrim(std::string s) {
        while (!s.empty() && std::isspace(static_cast<unsigned char>(s.front()))) s.erase(0, 1);
        while (!s.empty() && std::isspace(static_cast<unsigned char>(s.back()))) s.pop_back();
        for (auto& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
        return s;
    }

    static std::string trim(std::string s) {
        while (!s.empty() && std::isspace(static_cast<unsigned char>(s.front()))) s.erase(0, 1);
        while (!s.empty() && std::isspace(static_cast<unsigned char>(s.back()))) s.pop_back();
        return s;
    }

    static std::string portalForRole(const std::string& role) {
        if (role == "ADMIN") return "/admin/dashboard";
        if (role == "LIBRARIAN") return "/librarian/dashboard";
        return "/student/dashboard";
    }

    void logAudit(const AuthContext& actor, const std::string& action, const std::string& entityType,
                  const std::string& entityId, const std::string& details) {
        try {
            if (actor.userId.empty()) {
                db_.query(
                    "INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details) "
                    "VALUES (NULL, $1, $2, $3, $4, $5)",
                    {actor.roleCode.empty() ? "SYSTEM" : actor.roleCode, action, entityType, entityId, details}
                );
            } else {
                db_.query(
                    "INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details) "
                    "VALUES ($1::uuid, $2, $3, $4, $5, $6)",
                    {actor.userId, actor.roleCode, action, entityType, entityId, details}
                );
            }
        } catch (...) {}
    }

    void createNotification(const std::string& userId, const std::string& title,
                            const std::string& message, const std::string& category = "SYSTEM") {
        try {
            db_.query(
                "INSERT INTO notifications (user_id, title, message, category) VALUES ($1::uuid, $2, $3, $4)",
                {userId, title, message, category}
            );
        } catch (...) {}
    }

    std::string serializeUserContext(const AuthContext& ctx) const {
        std::ostringstream ss;
        ss << "{";
        ss << "\"id\":\"" << esc(ctx.userId) << "\",";
        ss << "\"username\":\"" << esc(ctx.username) << "\",";
        ss << "\"email\":\"" << esc(ctx.email) << "\",";
        ss << "\"fullName\":\"" << esc(ctx.fullName) << "\",";
        ss << "\"phone\":\"" << esc(ctx.phone) << "\",";
        ss << "\"role\":\"" << esc(ctx.roleCode) << "\",";
        ss << "\"roleName\":\"" << esc(ctx.roleName) << "\",";
        ss << "\"accountStatus\":\"" << esc(ctx.accountStatus) << "\",";
        ss << "\"mustChangePassword\":" << (ctx.mustChangePassword ? "true" : "false") << ",";
        ss << "\"portalRoute\":\"" << portalForRole(ctx.roleCode) << "\",";
        if (!ctx.studentPk.empty()) {
            ss << "\"studentProfile\":{"
               << "\"id\":\"" << esc(ctx.studentPk) << "\","
               << "\"studentId\":\"" << esc(ctx.studentId) << "\","
               << "\"admissionNumber\":\"" << esc(ctx.admissionNumber) << "\","
               << "\"departmentCode\":\"" << esc(ctx.departmentCode) << "\","
               << "\"departmentName\":\"" << esc(ctx.departmentName) << "\","
               << "\"course\":\"" << esc(ctx.course) << "\","
               << "\"academicYear\":\"" << esc(ctx.academicYear) << "\","
               << "\"semester\":" << ctx.semester
               << "},";
        } else {
            ss << "\"studentProfile\":null,";
        }
        if (!ctx.librarianPk.empty()) {
            ss << "\"librarianProfile\":{"
               << "\"id\":\"" << esc(ctx.librarianPk) << "\","
               << "\"librarianId\":\"" << esc(ctx.librarianId) << "\","
               << "\"designation\":\"" << esc(ctx.designation) << "\","
               << "\"assignedWing\":\"" << esc(ctx.assignedWing) << "\","
               << "\"permissionsScope\":\"" << esc(ctx.permissionsScope) << "\""
               << "},";
        } else {
            ss << "\"librarianProfile\":null,";
        }
        ss << "\"permissions\":[";
        for (size_t i = 0; i < ctx.permissions.size(); ++i) {
            if (i > 0) ss << ",";
            ss << "\"" << esc(ctx.permissions[i]) << "\"";
        }
        ss << "]}";
        return ss.str();
    }

    std::string generateNextStudentIdLocked(const std::string& academicYear, const std::string& deptCode) {
        std::string yr = academicYear.size() > 2 ? academicYear.substr(academicYear.size() - 2) : academicYear;
        if (yr.size() == 1) yr = "0" + yr;
        std::string dept = upperTrim(deptCode);
        if (dept.size() > 4) dept = dept.substr(0, 4);

        for (int attempt = 0; attempt < 50; ++attempt) {
            PgResult seqRes = db_.query(
                "INSERT INTO student_id_sequences (academic_year, department_code, last_seq) "
                "VALUES ($1, $2, 1) "
                "ON CONFLICT (academic_year, department_code) "
                "DO UPDATE SET last_seq = student_id_sequences.last_seq + 1 "
                "RETURNING last_seq",
                {yr, dept}
            );
            int seq = seqRes.getInt(0, "last_seq", 1);
            std::ostringstream idSs;
            idSs << "IIST" << yr << dept << std::setw(4) << std::setfill('0') << seq;
            std::string candidate = idSs.str();

            PgResult exists = db_.query("SELECT 1 FROM students WHERE student_id = $1", {candidate});
            if (exists.rows() == 0) return candidate;
        }
        throw std::runtime_error("Failed to allocate unique Student ID");
    }

    std::string generateNextLibrarianIdLocked() {
        PgResult cnt = db_.query("SELECT COUNT(*) AS c FROM librarians");
        int seq = cnt.getInt(0, "c", 0) + 1;
        while (true) {
            std::ostringstream ss;
            ss << "LIB26" << std::setw(4) << std::setfill('0') << seq;
            std::string candidate = ss.str();
            PgResult exists = db_.query("SELECT 1 FROM librarians WHERE librarian_id = $1", {candidate});
            if (exists.rows() == 0) return candidate;
            seq++;
        }
    }

public:
    EnterpriseBackend() {
        seedInitialAccountsAndData();
    }

    void seedInitialAccountsAndData() {
        PgResult uCount = db_.query("SELECT COUNT(*) AS c FROM users");
        if (uCount.getInt(0, "c", 0) == 0) {
            PgDatabase::Transaction tx(db_);

            // 1. Admin
            std::string adminPass = Security::hashPassword("Admin@IIST2026");
            PgResult rAdmin = db_.query(
                "INSERT INTO users (username, email, full_name, phone, password_hash, role_id, account_status) "
                "SELECT 'admin', 'admin@iist.edu', 'Dr. Arjun Nair (System Administrator)', '+91-471-2568400', $1, id, 'ACTIVE' "
                "FROM roles WHERE code = 'ADMIN' RETURNING id::text AS id",
                {adminPass}
            );
            std::string adminUid = rAdmin.getByName(0, "id");

            // 2. Chief Librarian
            std::string libPass = Security::hashPassword("Lib@IIST2026");
            PgResult rLib = db_.query(
                "INSERT INTO users (username, email, full_name, phone, password_hash, role_id, account_status) "
                "SELECT 'librarian', 'librarian@iist.edu', 'Dr. Meera Sen', '+91-471-2568412', $1, id, 'ACTIVE' "
                "FROM roles WHERE code = 'LIBRARIAN' RETURNING id::text AS id",
                {libPass}
            );
            std::string libUid = rLib.getByName(0, "id");
            db_.query(
                "INSERT INTO librarians (user_id, librarian_id, designation, assigned_wing, permissions_scope, created_by) "
                "VALUES ($1::uuid, 'LIB260001', 'Chief Librarian', 'Central Circulation & Floor 01', 'CIRCULATION,CATALOG_SEARCH,RESERVATIONS,FINES_COLLECT,OVERDUE_DESK', $2::uuid)",
                {libUid, adminUid}
            );

            // 3. Initial Students
            struct SeedStudent { const char* sid; const char* adm; const char* name; const char* email; const char* phone; const char* deptCode; const char* deptName; const char* course; int sem; };
            std::vector<SeedStudent> seeds = {
                {"IIST26CS0001", "ADM-2026-101", "Aarav Sharma", "aarav.sharma@iist.edu", "+91-9847011221", "CS", "Computer Science & Engineering", "B.Tech Computer Science", 6},
                {"IIST26AI0001", "ADM-2026-102", "Diya Menon", "diya.menon@iist.edu", "+91-9847011222", "AI", "Artificial Intelligence & ML", "B.Tech Artificial Intelligence", 4},
                {"IIST26ME0001", "ADM-2026-103", "Priya Venkatesh", "priya.v@iist.edu", "+91-9847011223", "DM", "Data Science & Mathematics", "M.Tech Computational Science", 2},
                {"IIST26SE0001", "ADM-2026-104", "Vikramaditya Rao", "vikram.rao@iist.edu", "+91-9847011224", "SE", "Software Engineering", "M.Tech Software Systems", 3}
            };
            std::string stuPass = Security::hashPassword("Student@IIST2026");
            std::vector<std::string> studentPks;
            std::vector<std::string> studentUids;
            for (const auto& s : seeds) {
                PgResult ru = db_.query(
                    "INSERT INTO users (username, email, full_name, phone, password_hash, role_id, account_status) "
                    "SELECT $1, $2, $3, $4, $5, id, 'ACTIVE' FROM roles WHERE code = 'STUDENT' RETURNING id::text AS id",
                    {s.sid, s.email, s.name, s.phone, stuPass}
                );
                std::string uid = ru.getByName(0, "id");
                PgResult rs = db_.query(
                    "INSERT INTO students (user_id, student_id, admission_number, department_code, department_name, course, academic_year, semester, created_by) "
                    "VALUES ($1::uuid, $2, $3, $4, $5, $6, '26', $7, $8::uuid) RETURNING id::text AS id",
                    {uid, s.sid, s.adm, s.deptCode, s.deptName, s.course, std::to_string(s.sem), adminUid}
                );
                db_.query(
                    "INSERT INTO student_id_sequences (academic_year, department_code, last_seq) VALUES ('26', $1, 1) "
                    "ON CONFLICT (academic_year, department_code) DO UPDATE SET last_seq = GREATEST(student_id_sequences.last_seq, 1)",
                    {s.deptCode}
                );
                studentUids.push_back(uid);
                studentPks.push_back(rs.getByName(0, "id"));
            }

            // Seed initial circulation transactions (1 active loan for Aarav, 1 overdue loan + fine for Priya)
            PgResult cp1 = db_.query("SELECT id::text AS id, book_id::text AS bid FROM book_copies WHERE book_id = 'b0000001-0000-0000-0000-000000000001' AND status = 'AVAILABLE' LIMIT 1");
            if (cp1.rows() > 0 && !studentPks.empty()) {
                std::string cid = cp1.getByName(0, "id");
                std::string bid = cp1.getByName(0, "bid");
                db_.query("UPDATE book_copies SET status = 'LOANED' WHERE id = $1::uuid", {cid});
                db_.query(
                    "INSERT INTO issue_transactions (loan_number, book_id, copy_id, student_id, issued_by, issue_date, due_date, status) "
                    "VALUES ('LN-2026-1001', $1::uuid, $2::uuid, $3::uuid, $4::uuid, CURRENT_DATE - 5, CURRENT_DATE + 9, 'ACTIVE')",
                    {bid, cid, studentPks[0], libUid}
                );
            }

            PgResult cp2 = db_.query("SELECT id::text AS id, book_id::text AS bid FROM book_copies WHERE book_id = 'b0000001-0000-0000-0000-000000000005' AND status = 'AVAILABLE' LIMIT 1");
            if (cp2.rows() > 0 && studentPks.size() >= 3) {
                std::string cid = cp2.getByName(0, "id");
                std::string bid = cp2.getByName(0, "bid");
                db_.query("UPDATE book_copies SET status = 'LOANED' WHERE id = $1::uuid", {cid});
                PgResult iss = db_.query(
                    "INSERT INTO issue_transactions (loan_number, book_id, copy_id, student_id, issued_by, issue_date, due_date, status) "
                    "VALUES ('LN-2026-1002', $1::uuid, $2::uuid, $3::uuid, $4::uuid, CURRENT_DATE - 24, CURRENT_DATE - 10, 'OVERDUE') RETURNING id::text AS id",
                    {bid, cid, studentPks[2], libUid}
                );
                std::string issId = iss.getByName(0, "id");
                db_.query(
                    "INSERT INTO fines (issue_id, student_id, overdue_days, amount, status) "
                    "VALUES ($1::uuid, $2::uuid, 10, 50.00, 'OUTSTANDING')",
                    {issId, studentPks[2]}
                );
            }

            // Seed initial reservations
            if (studentPks.size() >= 2) {
                db_.query(
                    "INSERT INTO reservations (book_id, student_id, status, queue_date) "
                    "VALUES ('b0000001-0000-0000-0000-000000000003'::uuid, $1::uuid, 'QUEUED', CURRENT_DATE - 1)",
                    {studentPks[1]}
                );
                db_.query(
                    "INSERT INTO reservations (book_id, student_id, status, queue_date, hold_expires_at) "
                    "VALUES ('b0000001-0000-0000-0000-000000000002'::uuid, $1::uuid, 'HOLD_READY', CURRENT_DATE - 2, CURRENT_DATE + 3)",
                    {studentPks[0]}
                );
            }

            // Initial notifications & audit log
            createNotification(studentUids[0], "Reservation Ready for Pickup", "Your reservation for 'Introduction to Algorithms' is ready at the Floor 01 desk.", "RESERVATION");
            createNotification(studentUids[2], "Overdue Book Notice", "Book 'Fundamentals of Heat and Mass Transfer' is 10 days overdue (Fine: INR 50.00).", "OVERDUE");
            createNotification(adminUid, "Enterprise RBAC Initialized", "PostgreSQL enterprise schema, roles, and 31 academic titles are active.", "SYSTEM");

            db_.query(
                "INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details) "
                "VALUES ($1::uuid, 'ADMIN', 'SYSTEM_BOOTSTRAP', 'DATABASE', 'librarypro', 'Initialized V003 RBAC accounts, 31 books, and circulation ledger')",
                {adminUid}
            );

            tx.commit();
        }
    }

    AuthContext authenticate(const std::string& rawToken) {
        AuthContext ctx;
        if (rawToken.empty()) return ctx;
        std::string tokenHash = Security::sha256Hex(rawToken);
        PgResult r = db_.query(
            "SELECT u.id::text AS uid, u.username, u.email, u.full_name, u.phone, u.account_status, u.must_change_password, "
            "r.id::text AS role_id, r.code AS role_code, r.name AS role_name, "
            "COALESCE(st.id::text, '') AS student_pk, COALESCE(st.student_id, '') AS student_id, "
            "COALESCE(st.department_code, '') AS department_code, COALESCE(st.department_name, '') AS department_name, "
            "COALESCE(st.course, '') AS course, COALESCE(st.academic_year, '') AS academic_year, "
            "COALESCE(st.semester, 1) AS semester, COALESCE(st.admission_number, '') AS admission_number, "
            "COALESCE(lb.id::text, '') AS librarian_pk, COALESCE(lb.librarian_id, '') AS librarian_id, "
            "COALESCE(lb.designation, '') AS designation, COALESCE(lb.assigned_wing, '') AS assigned_wing, "
            "COALESCE(lb.permissions_scope, '') AS permissions_scope "
            "FROM sessions s "
            "JOIN users u ON u.id = s.user_id "
            "JOIN roles r ON r.id = u.role_id "
            "LEFT JOIN students st ON st.user_id = u.id "
            "LEFT JOIN librarians lb ON lb.user_id = u.id "
            "WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP",
            {tokenHash}
        );
        if (r.rows() == 0) return ctx;
        if (r.getByName(0, "account_status") != "ACTIVE") return ctx;

        ctx.authenticated = true;
        ctx.userId = r.getByName(0, "uid");
        ctx.username = r.getByName(0, "username");
        ctx.email = r.getByName(0, "email");
        ctx.fullName = r.getByName(0, "full_name");
        ctx.phone = r.getByName(0, "phone");
        ctx.roleCode = r.getByName(0, "role_code");
        ctx.roleName = r.getByName(0, "role_name");
        ctx.accountStatus = r.getByName(0, "account_status");
        ctx.mustChangePassword = r.getBool(0, "must_change_password");
        ctx.studentPk = r.getByName(0, "student_pk");
        ctx.studentId = r.getByName(0, "student_id");
        ctx.departmentCode = r.getByName(0, "department_code");
        ctx.departmentName = r.getByName(0, "department_name");
        ctx.course = r.getByName(0, "course");
        ctx.academicYear = r.getByName(0, "academic_year");
        ctx.semester = r.getInt(0, "semester", 1);
        ctx.admissionNumber = r.getByName(0, "admission_number");
        ctx.librarianPk = r.getByName(0, "librarian_pk");
        ctx.librarianId = r.getByName(0, "librarian_id");
        ctx.designation = r.getByName(0, "designation");
        ctx.assignedWing = r.getByName(0, "assigned_wing");
        ctx.permissionsScope = r.getByName(0, "permissions_scope");

        PgResult perms = db_.query(
            "SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1::uuid ORDER BY p.code",
            {r.getByName(0, "role_id")}
        );
        for (int i = 0; i < perms.rows(); ++i) {
            ctx.permissions.push_back(perms.getByName(i, "code"));
        }
        return ctx;
    }

    // ─── PUBLIC CATALOG (for Homepage + All Portals) ───
    ApiReply getBooks(const std::string& q, const std::string& category, bool includeArchived = false) {
        std::string sql =
            "SELECT b.id::text AS id, b.isbn, b.title, COALESCE(b.subtitle, '') AS subtitle, "
            "COALESCE(b.edition, '') AS edition, COALESCE(b.publisher, '') AS publisher, "
            "COALESCE(b.publication_year, 2023) AS publication_year, COALESCE(b.description, '') AS description, "
            "COALESCE(b.cover_image_url, '') AS cover_image_url, COALESCE(b.page_count, 220) AS page_count, "
            "b.language, b.category_code, b.author_names, b.primary_shelf, b.primary_shelf_position, "
            "b.archived, b.digital_access, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = b.id) AS total_copies, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = b.id AND bc.status = 'AVAILABLE') AS available_copies "
            "FROM books b WHERE ($1 = 'true' OR b.archived = FALSE) "
            "AND ($2 = '' OR LOWER(b.title) LIKE LOWER('%' || $2 || '%') OR LOWER(b.author_names) LIKE LOWER('%' || $2 || '%') OR LOWER(b.isbn) LIKE LOWER('%' || $2 || '%')) "
            "AND ($3 = '' OR b.category_code = $3) "
            "ORDER BY b.created_at ASC, b.title ASC";

        PgResult res = db_.query(sql, {includeArchived ? "true" : "false", q, category});
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            std::string bid = res.getByName(i, "id");
            PgResult copies = db_.query(
                "SELECT id::text AS id, barcode, accession_number, status::text AS status, condition::text AS condition, price "
                "FROM book_copies WHERE book_id = $1::uuid ORDER BY barcode ASC",
                {bid}
            );
            ss << "{";
            ss << "\"id\":\"" << esc(bid) << "\",";
            ss << "\"isbn\":\"" << esc(res.getByName(i, "isbn")) << "\",";
            ss << "\"title\":\"" << esc(res.getByName(i, "title")) << "\",";
            ss << "\"subtitle\":\"" << esc(res.getByName(i, "subtitle")) << "\",";
            ss << "\"edition\":\"" << esc(res.getByName(i, "edition")) << "\",";
            ss << "\"publisher\":\"" << esc(res.getByName(i, "publisher")) << "\",";
            ss << "\"publicationYear\":" << res.getInt(i, "publication_year", 2023) << ",";
            ss << "\"description\":\"" << esc(res.getByName(i, "description")) << "\",";
            ss << "\"coverImageUrl\":\"" << esc(res.getByName(i, "cover_image_url")) << "\",";
            ss << "\"pageCount\":" << res.getInt(i, "page_count", 220) << ",";
            ss << "\"language\":\"" << esc(res.getByName(i, "language")) << "\",";
            ss << "\"categoryCodes\":\"" << esc(res.getByName(i, "category_code")) << "\",";
            ss << "\"categoryCode\":\"" << esc(res.getByName(i, "category_code")) << "\",";
            ss << "\"authorNames\":\"" << esc(res.getByName(i, "author_names")) << "\",";
            ss << "\"primaryShelf\":\"" << esc(res.getByName(i, "primary_shelf")) << "\",";
            ss << "\"primaryShelfPosition\":\"" << esc(res.getByName(i, "primary_shelf_position")) << "\",";
            ss << "\"archived\":" << (res.getBool(i, "archived") ? "true" : "false") << ",";
            ss << "\"digitalAccess\":" << (res.getBool(i, "digital_access") ? "true" : "false") << ",";
            ss << "\"totalCopies\":" << res.getInt(i, "total_copies", 0) << ",";
            ss << "\"availableCopies\":" << res.getInt(i, "available_copies", 0) << ",";
            ss << "\"copies\":[";
            for (int c = 0; c < copies.rows(); ++c) {
                if (c > 0) ss << ",";
                ss << "{\"id\":\"" << esc(copies.getByName(c, "id")) << "\","
                   << "\"barcode\":\"" << esc(copies.getByName(c, "barcode")) << "\","
                   << "\"accessionNumber\":\"" << esc(copies.getByName(c, "accession_number")) << "\","
                   << "\"status\":\"" << esc(copies.getByName(c, "status")) << "\","
                   << "\"condition\":\"" << esc(copies.getByName(c, "condition")) << "\","
                   << "\"price\":" << copies.getDouble(c, "price", 0.0) << "}";
            }
            ss << "]}";
        }
        ss << "],\"meta\":{\"total\":" << res.rows() << "}}";
        return jsonOk(ss.str());
    }

    ApiReply getBookById(const std::string& id) {
        PgResult res = db_.query(
            "SELECT id::text AS id, isbn, title, COALESCE(subtitle, '') AS subtitle, COALESCE(edition, '') AS edition, "
            "COALESCE(publisher, '') AS publisher, COALESCE(publication_year, 2023) AS publication_year, "
            "COALESCE(description, '') AS description, COALESCE(cover_image_url, '') AS cover_image_url, "
            "COALESCE(page_count, 220) AS page_count, language, category_code, author_names, primary_shelf, primary_shelf_position, "
            "archived, digital_access, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = books.id) AS total_copies, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = books.id AND bc.status = 'AVAILABLE') AS available_copies "
            "FROM books WHERE id::text = $1 OR isbn = $1 LIMIT 1",
            {id}
        );
        if (res.rows() == 0) return jsonError(404, "Not Found", "BOOK_NOT_FOUND", "Book record not found.");
        std::string bid = res.getByName(0, "id");
        PgResult copies = db_.query(
            "SELECT id::text AS id, barcode, accession_number, status::text AS status, condition::text AS condition, price "
            "FROM book_copies WHERE book_id = $1::uuid ORDER BY barcode ASC",
            {bid}
        );
        std::ostringstream ss;
        ss << "{\"data\":{"
           << "\"id\":\"" << esc(bid) << "\","
           << "\"isbn\":\"" << esc(res.getByName(0, "isbn")) << "\","
           << "\"title\":\"" << esc(res.getByName(0, "title")) << "\","
           << "\"subtitle\":\"" << esc(res.getByName(0, "subtitle")) << "\","
           << "\"edition\":\"" << esc(res.getByName(0, "edition")) << "\","
           << "\"publisher\":\"" << esc(res.getByName(0, "publisher")) << "\","
           << "\"publicationYear\":" << res.getInt(0, "publication_year", 2023) << ","
           << "\"description\":\"" << esc(res.getByName(0, "description")) << "\","
           << "\"coverImageUrl\":\"" << esc(res.getByName(0, "cover_image_url")) << "\","
           << "\"pageCount\":" << res.getInt(0, "page_count", 220) << ","
           << "\"language\":\"" << esc(res.getByName(0, "language")) << "\","
           << "\"categoryCode\":\"" << esc(res.getByName(0, "category_code")) << "\","
           << "\"authorNames\":\"" << esc(res.getByName(0, "author_names")) << "\","
           << "\"primaryShelf\":\"" << esc(res.getByName(0, "primary_shelf")) << "\","
           << "\"primaryShelfPosition\":\"" << esc(res.getByName(0, "primary_shelf_position")) << "\","
           << "\"totalCopies\":" << res.getInt(0, "total_copies", 0) << ","
           << "\"availableCopies\":" << res.getInt(0, "available_copies", 0) << ","
           << "\"copies\":[";
        for (int c = 0; c < copies.rows(); ++c) {
            if (c > 0) ss << ",";
            ss << "{\"id\":\"" << esc(copies.getByName(c, "id")) << "\","
               << "\"barcode\":\"" << esc(copies.getByName(c, "barcode")) << "\","
               << "\"accessionNumber\":\"" << esc(copies.getByName(c, "accession_number")) << "\","
               << "\"status\":\"" << esc(copies.getByName(c, "status")) << "\","
               << "\"condition\":\"" << esc(copies.getByName(c, "condition")) << "\"}";
        }
        ss << "]}}";
        return jsonOk(ss.str());
    }

    // ─── AUTHENTICATION ENDPOINTS ───
    ApiReply login(const std::string& body) {
        JsonValue j = JsonParser::parse(body);
        std::string identifier = trim(j.getString("identifier"));
        if (identifier.empty()) identifier = trim(j.getString("email"));
        if (identifier.empty()) identifier = trim(j.getString("username"));
        std::string password = j.getString("password");
        std::string roleHint = upperTrim(j.getString("role"));
        bool rememberMe = j.getBool("rememberMe", false);

        if (identifier.empty() || password.empty()) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Email / Student ID and password are required.");
        }

        PgResult r = db_.query(
            "SELECT u.id::text AS uid, u.password_hash, u.account_status, r.code AS role_code "
            "FROM users u "
            "JOIN roles r ON r.id = u.role_id "
            "LEFT JOIN students st ON st.user_id = u.id "
            "LEFT JOIN librarians lb ON lb.user_id = u.id "
            "WHERE LOWER(u.email) = LOWER($1) OR LOWER(u.username) = LOWER($1) "
            "OR LOWER(COALESCE(st.student_id, '')) = LOWER($1) "
            "OR LOWER(COALESCE(lb.librarian_id, '')) = LOWER($1) "
            "LIMIT 1",
            {identifier}
        );

        if (r.rows() == 0) {
            return jsonError(401, "Unauthorized", "INVALID_CREDENTIALS", "Invalid credentials. Please verify your Email / Student ID and password.");
        }

        std::string uid = r.getByName(0, "uid");
        std::string storedHash = r.getByName(0, "password_hash");
        std::string status = r.getByName(0, "account_status");
        std::string actualRole = r.getByName(0, "role_code");

        if (!Security::verifyPassword(password, storedHash)) {
            return jsonError(401, "Unauthorized", "INVALID_CREDENTIALS", "Invalid credentials. Please verify your Email / Student ID and password.");
        }

        if (status != "ACTIVE") {
            return jsonError(403, "Forbidden", "ACCOUNT_DISABLED", "Sign-in is currently unavailable for this account. Contact the IIST Library Administrator.");
        }

        if (!roleHint.empty() && roleHint != actualRole) {
            return jsonError(403, "Forbidden", "ROLE_MISMATCH",
                "This account is registered as " + actualRole + ", not " + roleHint + ". Select the matching portal role.");
        }

        std::string rawToken = Security::randomHex(32);
        std::string tokenHash = Security::sha256Hex(rawToken);
        int days = rememberMe ? 30 : 1;

        db_.query(
            "INSERT INTO sessions (token_hash, user_id, remember_me, expires_at) "
            "VALUES ($1, $2::uuid, $3, CURRENT_TIMESTAMP + ($4 || ' days')::interval)",
            {tokenHash, uid, rememberMe ? "true" : "false", std::to_string(days)}
        );
        db_.query("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1::uuid", {uid});

        AuthContext ctx = authenticate(rawToken);
        logAudit(ctx, "USER_LOGIN", "SESSION", uid, "Authenticated as " + actualRole);

        std::ostringstream cookie;
        cookie << "lp_session=" << rawToken << "; Path=/; HttpOnly; SameSite=Lax";
        if (rememberMe) cookie << "; Max-Age=" << (30 * 24 * 3600);

        ApiReply reply = jsonOk("{\"data\":{\"user\":" + serializeUserContext(ctx) + ",\"portalRoute\":\"" + portalForRole(ctx.roleCode) + "\"}}");
        reply.extraHeaders.emplace_back("Set-Cookie", cookie.str());
        return reply;
    }

    ApiReply logout(const std::string& rawToken) {
        if (!rawToken.empty()) {
            AuthContext ctx = authenticate(rawToken);
            if (ctx.authenticated) logAudit(ctx, "USER_LOGOUT", "SESSION", ctx.userId, "Logged out");
            db_.query("DELETE FROM sessions WHERE token_hash = $1", {Security::sha256Hex(rawToken)});
        }
        ApiReply reply = jsonOk("{\"data\":{\"loggedOut\":true}}");
        reply.extraHeaders.emplace_back("Set-Cookie", "lp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
        return reply;
    }

    ApiReply getMe(const AuthContext& ctx) {
        if (!ctx.authenticated) {
            return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Authentication required.");
        }
        return jsonOk("{\"data\":{\"user\":" + serializeUserContext(ctx) + "}}");
    }

    ApiReply forgotPassword(const std::string& body) {
        JsonValue j = JsonParser::parse(body);
        std::string identifier = trim(j.getString("identifier"));
        if (identifier.empty()) return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Email or Student ID is required.");

        PgResult r = db_.query(
            "SELECT u.id::text AS uid, u.email, u.full_name FROM users u "
            "LEFT JOIN students st ON st.user_id = u.id "
            "WHERE LOWER(u.email) = LOWER($1) OR LOWER(u.username) = LOWER($1) OR LOWER(COALESCE(st.student_id, '')) = LOWER($1) LIMIT 1",
            {identifier}
        );

        if (r.rows() == 0) {
            return jsonOk("{\"data\":{\"accepted\":true,\"message\":\"If an account matches that identifier, a password reset token has been generated.\",\"smtpConfigured\":false}}");
        }

        std::string uid = r.getByName(0, "uid");
        std::string rawReset = Security::randomHex(16);
        std::string hashReset = Security::sha256Hex(rawReset);
        db_.query(
            "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) "
            "VALUES ($1::uuid, $2, CURRENT_TIMESTAMP + interval '30 minutes')",
            {uid, hashReset}
        );
        AuthContext sys; sys.userId = uid; sys.roleCode = "SYSTEM";
        logAudit(sys, "PASSWORD_RESET_REQUESTED", "USER", uid, "Issued 30-minute reset token");

        std::ostringstream ss;
        ss << "{\"data\":{\"accepted\":true,\"smtpConfigured\":false,"
           << "\"message\":\"No outbound SMTP server is configured in this local deployment. Use the one-time reset token below within 30 minutes or contact an Administrator.\","
           << "\"resetToken\":\"" << esc(rawReset) << "\"}}";
        return jsonOk(ss.str());
    }

    ApiReply resetPassword(const std::string& body) {
        JsonValue j = JsonParser::parse(body);
        std::string token = trim(j.getString("token"));
        std::string newPass = j.getString("newPassword");
        if (token.empty() || newPass.size() < 8) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Valid reset token and a new password (min 8 chars) are required.");
        }
        std::string tokenHash = Security::sha256Hex(token);
        PgDatabase::Transaction tx(db_);
        PgResult r = db_.query(
            "SELECT id::text AS tid, user_id::text AS uid FROM password_reset_tokens "
            "WHERE token_hash = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP FOR UPDATE",
            {tokenHash}
        );
        if (r.rows() == 0) {
            return jsonError(400, "Bad Request", "INVALID_TOKEN", "Reset token is invalid or has expired.");
        }
        std::string tid = r.getByName(0, "tid");
        std::string uid = r.getByName(0, "uid");
        std::string newHash = Security::hashPassword(newPass);
        db_.query("UPDATE users SET password_hash = $1, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid", {newHash, uid});
        db_.query("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = $1::uuid", {tid});
        db_.query("DELETE FROM sessions WHERE user_id = $1::uuid", {uid});
        tx.commit();
        return jsonOk("{\"data\":{\"reset\":true}}");
    }

    ApiReply changePassword(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        JsonValue j = JsonParser::parse(body);
        std::string cur = j.getString("currentPassword");
        std::string next = j.getString("newPassword");
        if (cur.empty() || next.size() < 8) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Current password and a new password (minimum 8 characters) are required.");
        }
        PgResult r = db_.query("SELECT password_hash FROM users WHERE id = $1::uuid", {ctx.userId});
        if (r.rows() == 0 || !Security::verifyPassword(cur, r.getByName(0, "password_hash"))) {
            return jsonError(401, "Unauthorized", "INVALID_PASSWORD", "Current password is incorrect.");
        }
        db_.query("UPDATE users SET password_hash = $1, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid",
                  {Security::hashPassword(next), ctx.userId});
        logAudit(ctx, "PASSWORD_CHANGED", "USER", ctx.userId, "User updated password");
        return jsonOk("{\"data\":{\"changed\":true}}");
    }

    ApiReply updateOwnProfile(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        JsonValue j = JsonParser::parse(body);
        std::string phone = trim(j.getString("phone"));
        std::string fullName = trim(j.getString("fullName"));

        // Never allow changing role, accountStatus, or studentId via self profile
        if (ctx.roleCode == "STUDENT" || fullName.empty()) {
            db_.query("UPDATE users SET phone = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid", {phone, ctx.userId});
        } else {
            db_.query("UPDATE users SET full_name = $1, phone = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3::uuid", {fullName, phone, ctx.userId});
        }
        logAudit(ctx, "PROFILE_UPDATED", "USER", ctx.userId, "Updated own contact profile");
        return jsonOk("{\"data\":{\"updated\":true}}");
    }

    ApiReply getNotifications(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        PgResult res = db_.query(
            "SELECT id::text AS id, title, message, category, is_read, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at "
            "FROM notifications WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 40",
            {ctx.userId}
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\","
               << "\"title\":\"" << esc(res.getByName(i, "title")) << "\","
               << "\"message\":\"" << esc(res.getByName(i, "message")) << "\","
               << "\"category\":\"" << esc(res.getByName(i, "category")) << "\","
               << "\"isRead\":" << (res.getBool(i, "is_read") ? "true" : "false") << ","
               << "\"createdAt\":\"" << esc(res.getByName(i, "created_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply markNotificationRead(const AuthContext& ctx, const std::string& notifId) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        db_.query("UPDATE notifications SET is_read = TRUE WHERE id = $1::uuid AND user_id = $2::uuid", {notifId, ctx.userId});
        return jsonOk("{\"data\":{\"read\":true}}");
    }

    // ─── ADMIN ENDPOINTS ───
    ApiReply adminOverview(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        PgResult kpi = db_.query(
            "SELECT "
            "(SELECT COUNT(*) FROM books WHERE archived = FALSE) AS total_books, "
            "(SELECT COUNT(*) FROM students) AS total_students, "
            "(SELECT COUNT(*) FROM librarians) AS total_librarians, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE status IN ('ACTIVE','OVERDUE')) AS books_issued, "
            "(SELECT COUNT(*) FROM book_copies bc JOIN books b ON b.id = bc.book_id WHERE b.archived = FALSE AND bc.status = 'AVAILABLE') AS books_available, "
            "(SELECT COUNT(*) FROM reservations WHERE status IN ('QUEUED','HOLD_READY')) AS pending_reservations, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE status = 'OVERDUE' OR (status = 'ACTIVE' AND due_date < CURRENT_DATE)) AS overdue_books, "
            "(SELECT COALESCE(SUM(amount - paid_amount), 0) FROM fines WHERE status IN ('OUTSTANDING','PARTIAL')) AS total_fines"
        );

        PgResult catDist = db_.query(
            "SELECT category_code, COUNT(*) AS cnt FROM books WHERE archived = FALSE GROUP BY category_code ORDER BY cnt DESC"
        );
        PgResult recentAudit = db_.query(
            "SELECT actor_role, action, entity_type, entity_id, details, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS ts "
            "FROM audit_logs ORDER BY created_at DESC LIMIT 8"
        );

        std::ostringstream ss;
        ss << "{\"data\":{\"kpis\":{"
           << "\"totalBooks\":" << kpi.getInt(0, "total_books") << ","
           << "\"totalStudents\":" << kpi.getInt(0, "total_students") << ","
           << "\"totalLibrarians\":" << kpi.getInt(0, "total_librarians") << ","
           << "\"booksIssued\":" << kpi.getInt(0, "books_issued") << ","
           << "\"booksAvailable\":" << kpi.getInt(0, "books_available") << ","
           << "\"pendingReservations\":" << kpi.getInt(0, "pending_reservations") << ","
           << "\"overdueBooks\":" << kpi.getInt(0, "overdue_books") << ","
           << "\"totalOutstandingFines\":" << kpi.getDouble(0, "total_fines")
           << "},\"categoryDistribution\":[";
        for (int i = 0; i < catDist.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"category\":\"" << esc(catDist.getByName(i, "category_code")) << "\",\"count\":" << catDist.getInt(i, "cnt") << "}";
        }
        ss << "],\"recentActivity\":[";
        for (int i = 0; i < recentAudit.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"actorRole\":\"" << esc(recentAudit.getByName(i, "actor_role")) << "\","
               << "\"action\":\"" << esc(recentAudit.getByName(i, "action")) << "\","
               << "\"entityType\":\"" << esc(recentAudit.getByName(i, "entity_type")) << "\","
               << "\"entityId\":\"" << esc(recentAudit.getByName(i, "entity_id")) << "\","
               << "\"details\":\"" << esc(recentAudit.getByName(i, "details")) << "\","
               << "\"createdAt\":\"" << esc(recentAudit.getByName(i, "ts")) << "\"}";
        }
        ss << "]}}";
        return jsonOk(ss.str());
    }

    ApiReply adminCreateBook(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        JsonValue j = JsonParser::parse(body);
        std::string title = trim(j.getString("title"));
        std::string isbn = trim(j.getString("isbn"));
        std::string authors = trim(j.getString("authorNames", j.getString("author")));
        if (title.empty() || isbn.empty() || authors.empty()) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Title, ISBN, and Author(s) are required.");
        }
        std::string subtitle = trim(j.getString("subtitle"));
        std::string edition = trim(j.getString("edition", "1st Edition"));
        std::string publisher = trim(j.getString("publisher", "IIST Academic Press"));
        int year = j.getInt("publicationYear", j.getInt("year", 2026));
        int pages = std::max(200, j.getInt("pageCount", 220));
        std::string catCode = upperTrim(j.getString("categoryCode", j.getString("category", "CS")));
        std::string desc = trim(j.getString("description", "Academic collection volume."));
        std::string coverUrl = trim(j.getString("coverImageUrl"));
        std::string shelf = trim(j.getString("primaryShelf", catCode + "-A01"));
        std::string shelfPos = trim(j.getString("primaryShelfPosition", shelf + "-T1-S1"));
        int qty = std::max(1, std::min(50, j.getInt("quantity", 2)));

        PgDatabase::Transaction tx(db_);
        PgResult dup = db_.query("SELECT 1 FROM books WHERE isbn = $1", {isbn});
        if (dup.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_ISBN", "A book with ISBN '" + isbn + "' already exists.");

        PgResult bk = db_.query(
            "INSERT INTO books (isbn, title, subtitle, edition, publisher, publication_year, description, cover_image_url, page_count, category_code, author_names, primary_shelf, primary_shelf_position, digital_access) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, TRUE) RETURNING id::text AS id",
            {isbn, title, subtitle, edition, publisher, std::to_string(year), desc, coverUrl, std::to_string(pages), catCode, authors, shelf, shelfPos}
        );
        std::string bid = bk.getByName(0, "id");
        std::string shortTag = Security::randomHex(3);
        for (int i = 1; i <= qty; ++i) {
            std::string barcode = "LP-" + catCode + "-" + shortTag + "-" + std::to_string(i);
            std::string acc = "ACC-" + std::to_string(year) + "-" + shortTag + "-" + std::to_string(i);
            db_.query(
                "INSERT INTO book_copies (book_id, barcode, accession_number, status, condition, price) "
                "VALUES ($1::uuid, $2, $3, 'AVAILABLE', 'NEW', 3500.00)",
                {bid, barcode, acc}
            );
        }
        logAudit(ctx, "CREATE_BOOK", "BOOK", bid, "Added '" + title + "' (" + std::to_string(qty) + " copies)");
        tx.commit();
        return getBookById(bid);
    }

    ApiReply adminUpdateBook(const AuthContext& ctx, const std::string& bookId, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        JsonValue j = JsonParser::parse(body);
        PgDatabase::Transaction tx(db_);
        PgResult cur = db_.query("SELECT id::text AS id, title, isbn, category_code, publication_year FROM books WHERE id::text = $1 FOR UPDATE", {bookId});
        if (cur.rows() == 0) return jsonError(404, "Not Found", "BOOK_NOT_FOUND", "Book not found.");

        std::string title = trim(j.getString("title"));
        std::string subtitle = trim(j.getString("subtitle"));
        std::string authorNames = trim(j.getString("authorNames"));
        std::string publisher = trim(j.getString("publisher"));
        std::string catCode = upperTrim(j.getString("categoryCode"));
        std::string desc = trim(j.getString("description"));
        std::string coverUrl = trim(j.getString("coverImageUrl"));
        std::string shelf = trim(j.getString("primaryShelf"));
        int year = j.getInt("publicationYear", 0);
        int pages = j.getInt("pageCount", 0);

        if (!title.empty()) db_.query("UPDATE books SET title=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {title, bookId});
        if (j.has("subtitle")) db_.query("UPDATE books SET subtitle=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {subtitle, bookId});
        if (!authorNames.empty()) db_.query("UPDATE books SET author_names=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {authorNames, bookId});
        if (!publisher.empty()) db_.query("UPDATE books SET publisher=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {publisher, bookId});
        if (!catCode.empty()) db_.query("UPDATE books SET category_code=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {catCode, bookId});
        if (j.has("description")) db_.query("UPDATE books SET description=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {desc, bookId});
        if (j.has("coverImageUrl")) db_.query("UPDATE books SET cover_image_url=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {coverUrl, bookId});
        if (!shelf.empty()) db_.query("UPDATE books SET primary_shelf=$1, primary_shelf_position=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$3::uuid", {shelf, shelf + "-T1-S1", bookId});
        if (year > 1400) db_.query("UPDATE books SET publication_year=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {std::to_string(year), bookId});
        if (pages >= 200) db_.query("UPDATE books SET page_count=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {std::to_string(pages), bookId});

        if (j.has("quantity")) {
            int desired = std::max(0, std::min(50, j.getInt("quantity", 0)));
            PgResult cntR = db_.query("SELECT COUNT(*) AS c FROM book_copies WHERE book_id = $1::uuid", {bookId});
            int currentQty = cntR.getInt(0, "c", 0);
            std::string useCat = !catCode.empty() ? catCode : cur.getByName(0, "category_code");
            if (desired > currentQty) {
                std::string shortTag = Security::randomHex(3);
                for (int k = currentQty + 1; k <= desired; ++k) {
                    db_.query(
                        "INSERT INTO book_copies (book_id, barcode, accession_number, status, condition, price) "
                        "VALUES ($1::uuid, $2, $3, 'AVAILABLE', 'NEW', 3500.00)",
                        {bookId, "LP-" + useCat + "-" + shortTag + "-" + std::to_string(k), "ACC-2026-" + shortTag + "-" + std::to_string(k)}
                    );
                }
            }
        }
        logAudit(ctx, "UPDATE_BOOK", "BOOK", bookId, "Updated book metadata");
        tx.commit();
        return getBookById(bookId);
    }

    ApiReply adminArchiveBook(const AuthContext& ctx, const std::string& bookId) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        PgResult activeLoans = db_.query("SELECT COUNT(*) AS c FROM issue_transactions WHERE book_id = $1::uuid AND status IN ('ACTIVE','OVERDUE')", {bookId});
        if (activeLoans.getInt(0, "c", 0) > 0) {
            return jsonError(409, "Conflict", "ACTIVE_LOANS_EXIST", "Cannot archive a book with active or overdue loans.");
        }
        db_.query("UPDATE books SET archived = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $1::uuid", {bookId});
        logAudit(ctx, "ARCHIVE_BOOK", "BOOK", bookId, "Archived book from active catalog");
        return jsonOk("{\"data\":{\"archived\":true,\"id\":\"" + esc(bookId) + "\"}}");
    }

    // ─── ADMIN STUDENT MANAGEMENT & ATOMIC ID GENERATION ───
    ApiReply adminListStudents(const AuthContext& ctx, const std::string& q, const std::string& dept, const std::string& status) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") {
            return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        }

        PgResult res = db_.query(
            "SELECT st.id::text AS id, st.user_id::text AS user_id, st.student_id, st.admission_number, "
            "u.full_name, u.email, u.phone, u.account_status, u.must_change_password, "
            "st.department_code, st.department_name, st.course, st.academic_year, st.semester, "
            "to_char(st.date_of_joining, 'YYYY-MM-DD') AS doj, st.max_loans, "
            "(SELECT COUNT(*) FROM issue_transactions it WHERE it.student_id = st.id AND it.status IN ('ACTIVE','OVERDUE')) AS active_loans, "
            "(SELECT COALESCE(SUM(f.amount - f.paid_amount), 0) FROM fines f WHERE f.student_id = st.id AND f.status IN ('OUTSTANDING','PARTIAL')) AS outstanding_fines "
            "FROM students st JOIN users u ON u.id = st.user_id "
            "WHERE ($1 = '' OR LOWER(u.full_name) LIKE LOWER('%' || $1 || '%') OR LOWER(st.student_id) LIKE LOWER('%' || $1 || '%') OR LOWER(u.email) LIKE LOWER('%' || $1 || '%') OR LOWER(st.admission_number) LIKE LOWER('%' || $1 || '%')) "
            "AND ($2 = '' OR st.department_code = $2) "
            "AND ($3 = '' OR u.account_status = $3) "
            "ORDER BY st.created_at DESC",
            {q, dept, status}
        );

        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\","
               << "\"userId\":\"" << esc(res.getByName(i, "user_id")) << "\","
               << "\"studentId\":\"" << esc(res.getByName(i, "student_id")) << "\","
               << "\"admissionNumber\":\"" << esc(res.getByName(i, "admission_number")) << "\","
               << "\"fullName\":\"" << esc(res.getByName(i, "full_name")) << "\","
               << "\"email\":\"" << esc(res.getByName(i, "email")) << "\","
               << "\"phone\":\"" << esc(res.getByName(i, "phone")) << "\","
               << "\"accountStatus\":\"" << esc(res.getByName(i, "account_status")) << "\","
               << "\"mustChangePassword\":" << (res.getBool(i, "must_change_password") ? "true" : "false") << ","
               << "\"departmentCode\":\"" << esc(res.getByName(i, "department_code")) << "\","
               << "\"departmentName\":\"" << esc(res.getByName(i, "department_name")) << "\","
               << "\"course\":\"" << esc(res.getByName(i, "course")) << "\","
               << "\"academicYear\":\"" << esc(res.getByName(i, "academic_year")) << "\","
               << "\"semester\":" << res.getInt(i, "semester", 1) << ","
               << "\"dateOfJoining\":\"" << esc(res.getByName(i, "doj")) << "\","
               << "\"maxLoans\":" << res.getInt(i, "max_loans", 3) << ","
               << "\"activeLoans\":" << res.getInt(i, "active_loans", 0) << ","
               << "\"outstandingFines\":" << res.getDouble(i, "outstanding_fines", 0.0) << "}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply adminCreateStudent(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Only Administrators can create student accounts.");

        JsonValue j = JsonParser::parse(body);
        std::string fullName = trim(j.getString("fullName"));
        std::string email = trim(j.getString("email"));
        std::string phone = trim(j.getString("phone"));
        std::string deptCode = upperTrim(j.getString("departmentCode", "AI"));
        std::string deptName = trim(j.getString("departmentName", deptCode + " Department"));
        std::string course = trim(j.getString("course", "B.Tech"));
        std::string academicYear = trim(j.getString("academicYear", "26"));
        int semester = std::max(1, std::min(12, j.getInt("semester", 1)));
        std::string admissionNumber = trim(j.getString("admissionNumber"));
        std::string doj = trim(j.getString("dateOfJoining"));
        std::string accountStatus = upperTrim(j.getString("accountStatus", "ACTIVE"));
        std::string customStudentId = upperTrim(j.getString("studentId"));
        if (accountStatus != "ACTIVE" && accountStatus != "INACTIVE" && accountStatus != "PENDING_ACTIVATION") {
            accountStatus = "ACTIVE";
        }

        if (fullName.empty() || email.empty() || deptCode.empty() || admissionNumber.empty()) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Full name, email, department code, and admission number are required.");
        }

        PgDatabase::Transaction tx(db_);
        PgResult dupEmail = db_.query("SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)", {email});
        if (dupEmail.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_EMAIL", "Email '" + email + "' is already registered.");

        PgResult dupAdm = db_.query("SELECT 1 FROM students WHERE LOWER(admission_number) = LOWER($1)", {admissionNumber});
        if (dupAdm.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_ADMISSION", "Admission number '" + admissionNumber + "' is already registered.");

        std::string studentId;
        if (!customStudentId.empty()) {
            PgResult dupSid = db_.query("SELECT 1 FROM students WHERE LOWER(student_id) = LOWER($1)", {customStudentId});
            if (dupSid.rows() > 0) {
                return jsonError(409, "Conflict", "DUPLICATE_STUDENT_ID", "Student ID '" + customStudentId + "' already exists.");
            }
            studentId = customStudentId;
        } else {
            studentId = generateNextStudentIdLocked(academicYear, deptCode);
        }

        std::string tempPassword = Security::generateTempPassword();
        std::string passHash = Security::hashPassword(tempPassword);

        PgResult ru = db_.query(
            "INSERT INTO users (username, email, full_name, phone, password_hash, role_id, account_status, must_change_password) "
            "SELECT $1, $2, $3, $4, $5, id, $6, TRUE FROM roles WHERE code = 'STUDENT' RETURNING id::text AS id",
            {studentId, email, fullName, phone, passHash, accountStatus}
        );
        std::string uid = ru.getByName(0, "id");

        std::string yrShort = academicYear.size() > 2 ? academicYear.substr(academicYear.size() - 2) : academicYear;
        PgResult rs = db_.query(
            doj.empty()
                ? "INSERT INTO students (user_id, student_id, admission_number, department_code, department_name, course, academic_year, semester, created_by) "
                  "VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9::uuid) RETURNING id::text AS id"
                : "INSERT INTO students (user_id, student_id, admission_number, department_code, department_name, course, academic_year, semester, date_of_joining, created_by) "
                  "VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $10::date, $9::uuid) RETURNING id::text AS id",
            doj.empty()
                ? std::vector<std::string>{uid, studentId, admissionNumber, deptCode, deptName, course, yrShort, std::to_string(semester), ctx.userId}
                : std::vector<std::string>{uid, studentId, admissionNumber, deptCode, deptName, course, yrShort, std::to_string(semester), ctx.userId, doj}
        );
        std::string stId = rs.getByName(0, "id");

        createNotification(uid, "Welcome to LibraryPro — IIST Central Library",
            "Your Student ID is " + studentId + ". Please change your temporary password on first sign-in.", "ACCOUNT");
        logAudit(ctx, "CREATE_STUDENT", "STUDENT", studentId, "Created student account for " + fullName + " (" + email + ")");
        tx.commit();

        std::ostringstream ss;
        ss << "{\"data\":{"
           << "\"id\":\"" << esc(stId) << "\","
           << "\"userId\":\"" << esc(uid) << "\","
           << "\"studentId\":\"" << esc(studentId) << "\","
           << "\"fullName\":\"" << esc(fullName) << "\","
           << "\"email\":\"" << esc(email) << "\","
           << "\"departmentCode\":\"" << esc(deptCode) << "\","
           << "\"accountStatus\":\"" << esc(accountStatus) << "\","
           << "\"temporaryPassword\":\"" << esc(tempPassword) << "\""
           << "}}";
        return jsonOk(ss.str(), 201, "Created");
    }

    ApiReply adminUpdateStudent(const AuthContext& ctx, const std::string& studentPk, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        JsonValue j = JsonParser::parse(body);
        PgDatabase::Transaction tx(db_);
        PgResult cur = db_.query(
            "SELECT st.user_id::text AS uid, st.student_id FROM students st WHERE st.id::text = $1 FOR UPDATE",
            {studentPk}
        );
        if (cur.rows() == 0) return jsonError(404, "Not Found", "STUDENT_NOT_FOUND", "Student not found.");
        std::string uid = cur.getByName(0, "uid");

        if (j.has("fullName") && !trim(j.getString("fullName")).empty()) {
            db_.query("UPDATE users SET full_name=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {trim(j.getString("fullName")), uid});
        }
        if (j.has("email") && !trim(j.getString("email")).empty()) {
            db_.query("UPDATE users SET email=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {trim(j.getString("email")), uid});
        }
        if (j.has("phone")) {
            db_.query("UPDATE users SET phone=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {trim(j.getString("phone")), uid});
        }
        if (j.has("accountStatus")) {
            std::string st = upperTrim(j.getString("accountStatus"));
            if (st == "ACTIVE" || st == "INACTIVE" || st == "LOCKED") {
                db_.query("UPDATE users SET account_status=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {st, uid});
                if (st != "ACTIVE") db_.query("DELETE FROM sessions WHERE user_id=$1::uuid", {uid});
            }
        }
        if (j.has("studentId") && !upperTrim(j.getString("studentId")).empty()) {
            std::string newSid = upperTrim(j.getString("studentId"));
            if (newSid != cur.getByName(0, "student_id")) {
                PgResult dup = db_.query("SELECT 1 FROM students WHERE LOWER(student_id) = LOWER($1) AND id <> $2::uuid", {newSid, studentPk});
                if (dup.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_STUDENT_ID", "Student ID '" + newSid + "' already exists.");
                db_.query("UPDATE students SET student_id=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {newSid, studentPk});
                db_.query("UPDATE users SET username=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {newSid, uid});
            }
        }
        if (j.has("course") && !trim(j.getString("course")).empty()) {
            db_.query("UPDATE students SET course=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {trim(j.getString("course")), studentPk});
        }
        if (j.has("semester")) {
            int sem = std::max(1, std::min(12, j.getInt("semester", 1)));
            db_.query("UPDATE students SET semester=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid", {std::to_string(sem), studentPk});
        }
        logAudit(ctx, "UPDATE_STUDENT", "STUDENT", studentPk, "Updated student profile/status");
        tx.commit();
        return jsonOk("{\"data\":{\"updated\":true}}");
    }

    ApiReply adminResetStudentPassword(const AuthContext& ctx, const std::string& studentPk) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        PgResult cur = db_.query("SELECT user_id::text AS uid, student_id FROM students WHERE id::text = $1", {studentPk});
        if (cur.rows() == 0) return jsonError(404, "Not Found", "STUDENT_NOT_FOUND", "Student not found.");
        std::string uid = cur.getByName(0, "uid");
        std::string tempPass = Security::generateTempPassword();
        db_.query("UPDATE users SET password_hash=$1, must_change_password=TRUE, updated_at=CURRENT_TIMESTAMP WHERE id=$2::uuid",
                  {Security::hashPassword(tempPass), uid});
        db_.query("DELETE FROM sessions WHERE user_id=$1::uuid", {uid});
        logAudit(ctx, "RESET_STUDENT_PASSWORD", "STUDENT", cur.getByName(0, "student_id"), "Admin issued temporary password");
        return jsonOk("{\"data\":{\"studentId\":\"" + esc(cur.getByName(0, "student_id")) + "\",\"temporaryPassword\":\"" + esc(tempPass) + "\"}}");
    }

    ApiReply adminStudentHistory(const AuthContext& ctx, const std::string& studentPk) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");

        PgResult loans = db_.query(
            "SELECT it.loan_number, b.title AS book_title, bc.barcode, it.status, "
            "to_char(it.issue_date,'YYYY-MM-DD') AS issue_date, to_char(it.due_date,'YYYY-MM-DD') AS due_date, "
            "COALESCE(to_char(rt.return_date,'YYYY-MM-DD'), '') AS return_date, COALESCE(rt.fine_assessed, 0) AS fine_assessed "
            "FROM issue_transactions it "
            "JOIN books b ON b.id = it.book_id "
            "JOIN book_copies bc ON bc.id = it.copy_id "
            "LEFT JOIN return_transactions rt ON rt.issue_id = it.id "
            "WHERE it.student_id = $1::uuid ORDER BY it.created_at DESC",
            {studentPk}
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < loans.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"loanNumber\":\"" << esc(loans.getByName(i, "loan_number")) << "\","
               << "\"bookTitle\":\"" << esc(loans.getByName(i, "book_title")) << "\","
               << "\"copyBarcode\":\"" << esc(loans.getByName(i, "barcode")) << "\","
               << "\"status\":\"" << esc(loans.getByName(i, "status")) << "\","
               << "\"issueDate\":\"" << esc(loans.getByName(i, "issue_date")) << "\","
               << "\"dueDate\":\"" << esc(loans.getByName(i, "due_date")) << "\","
               << "\"returnDate\":\"" << esc(loans.getByName(i, "return_date")) << "\","
               << "\"fineAssessed\":" << loans.getDouble(i, "fine_assessed") << "}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    // ─── ADMIN LIBRARIAN MANAGEMENT ───
    ApiReply adminListLibrarians(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        PgResult res = db_.query(
            "SELECT lb.id::text AS id, lb.user_id::text AS user_id, lb.librarian_id, u.full_name, u.email, u.phone, "
            "u.account_status, lb.designation, lb.assigned_wing, lb.permissions_scope, "
            "(SELECT COUNT(*) FROM issue_transactions it WHERE it.issued_by = u.id) AS issues_processed, "
            "(SELECT COUNT(*) FROM return_transactions rt WHERE rt.returned_by_staff = u.id) AS returns_processed "
            "FROM librarians lb JOIN users u ON u.id = lb.user_id ORDER BY lb.created_at DESC"
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\","
               << "\"userId\":\"" << esc(res.getByName(i, "user_id")) << "\","
               << "\"librarianId\":\"" << esc(res.getByName(i, "librarian_id")) << "\","
               << "\"fullName\":\"" << esc(res.getByName(i, "full_name")) << "\","
               << "\"email\":\"" << esc(res.getByName(i, "email")) << "\","
               << "\"phone\":\"" << esc(res.getByName(i, "phone")) << "\","
               << "\"accountStatus\":\"" << esc(res.getByName(i, "account_status")) << "\","
               << "\"designation\":\"" << esc(res.getByName(i, "designation")) << "\","
               << "\"assignedWing\":\"" << esc(res.getByName(i, "assigned_wing")) << "\","
               << "\"permissionsScope\":\"" << esc(res.getByName(i, "permissions_scope")) << "\","
               << "\"issuesProcessed\":" << res.getInt(i, "issues_processed") << ","
               << "\"returnsProcessed\":" << res.getInt(i, "returns_processed") << "}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply adminCreateLibrarian(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        JsonValue j = JsonParser::parse(body);
        std::string fullName = trim(j.getString("fullName"));
        std::string email = trim(j.getString("email"));
        std::string phone = trim(j.getString("phone"));
        std::string designation = trim(j.getString("designation", "Assistant Librarian"));
        std::string wing = trim(j.getString("assignedWing", "Floor 01 Circulation Desk"));
        std::string scope = trim(j.getString("permissionsScope", "CIRCULATION,CATALOG_SEARCH,RESERVATIONS,FINES_COLLECT"));
        if (fullName.empty() || email.empty()) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Full name and email are required.");
        }

        PgDatabase::Transaction tx(db_);
        PgResult dup = db_.query("SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)", {email});
        if (dup.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_EMAIL", "Email already registered.");

        std::string libId = generateNextLibrarianIdLocked();
        std::string tempPass = Security::generateTempPassword();
        PgResult ru = db_.query(
            "INSERT INTO users (username, email, full_name, phone, password_hash, role_id, account_status, must_change_password) "
            "SELECT $1, $2, $3, $4, $5, id, 'ACTIVE', TRUE FROM roles WHERE code = 'LIBRARIAN' RETURNING id::text AS id",
            {libId, email, fullName, phone, Security::hashPassword(tempPass)}
        );
        std::string uid = ru.getByName(0, "id");
        PgResult rl = db_.query(
            "INSERT INTO librarians (user_id, librarian_id, designation, assigned_wing, permissions_scope, created_by) "
            "VALUES ($1::uuid, $2, $3, $4, $5, $6::uuid) RETURNING id::text AS id",
            {uid, libId, designation, wing, scope, ctx.userId}
        );
        logAudit(ctx, "CREATE_LIBRARIAN", "LIBRARIAN", libId, "Created librarian account for " + fullName);
        tx.commit();
        return jsonOk("{\"data\":{\"id\":\"" + esc(rl.getByName(0, "id")) + "\",\"librarianId\":\"" + esc(libId) + "\",\"fullName\":\"" + esc(fullName) + "\",\"email\":\"" + esc(email) + "\",\"temporaryPassword\":\"" + esc(tempPass) + "\"}}", 201, "Created");
    }

    ApiReply adminUpdateLibrarian(const AuthContext& ctx, const std::string& libPk, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");

        JsonValue j = JsonParser::parse(body);
        PgResult cur = db_.query("SELECT user_id::text AS uid, librarian_id FROM librarians WHERE id::text = $1", {libPk});
        if (cur.rows() == 0) return jsonError(404, "Not Found", "NOT_FOUND", "Librarian not found.");
        std::string uid = cur.getByName(0, "uid");

        if (j.has("fullName") && !trim(j.getString("fullName")).empty()) db_.query("UPDATE users SET full_name=$1 WHERE id=$2::uuid", {trim(j.getString("fullName")), uid});
        if (j.has("phone")) db_.query("UPDATE users SET phone=$1 WHERE id=$2::uuid", {trim(j.getString("phone")), uid});
        if (j.has("designation") && !trim(j.getString("designation")).empty()) db_.query("UPDATE librarians SET designation=$1 WHERE id=$2::uuid", {trim(j.getString("designation")), libPk});
        if (j.has("assignedWing") && !trim(j.getString("assignedWing")).empty()) db_.query("UPDATE librarians SET assigned_wing=$1 WHERE id=$2::uuid", {trim(j.getString("assignedWing")), libPk});
        if (j.has("permissionsScope")) db_.query("UPDATE librarians SET permissions_scope=$1 WHERE id=$2::uuid", {trim(j.getString("permissionsScope")), libPk});
        if (j.has("accountStatus")) {
            std::string st = upperTrim(j.getString("accountStatus"));
            if (st == "ACTIVE" || st == "INACTIVE") {
                db_.query("UPDATE users SET account_status=$1 WHERE id=$2::uuid", {st, uid});
                if (st != "ACTIVE") db_.query("DELETE FROM sessions WHERE user_id=$1::uuid", {uid});
            }
        }
        logAudit(ctx, "UPDATE_LIBRARIAN", "LIBRARIAN", cur.getByName(0, "librarian_id"), "Updated librarian details/permissions");
        return jsonOk("{\"data\":{\"updated\":true}}");
    }

    ApiReply adminResetLibrarianPassword(const AuthContext& ctx, const std::string& libPk) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");
        PgResult cur = db_.query("SELECT user_id::text AS uid, librarian_id FROM librarians WHERE id::text = $1", {libPk});
        if (cur.rows() == 0) return jsonError(404, "Not Found", "NOT_FOUND", "Librarian not found.");
        std::string tempPass = Security::generateTempPassword();
        std::string uid = cur.getByName(0, "uid");
        db_.query("UPDATE users SET password_hash=$1, must_change_password=TRUE WHERE id=$2::uuid", {Security::hashPassword(tempPass), uid});
        db_.query("DELETE FROM sessions WHERE user_id=$1::uuid", {uid});
        logAudit(ctx, "RESET_LIBRARIAN_PASSWORD", "LIBRARIAN", cur.getByName(0, "librarian_id"), "Issued temporary password");
        return jsonOk("{\"data\":{\"librarianId\":\"" + esc(cur.getByName(0, "librarian_id")) + "\",\"temporaryPassword\":\"" + esc(tempPass) + "\"}}");
    }

    // ─── ADMIN REPORTS, SETTINGS, AUDIT LOGS, BROADCAST NOTIFICATIONS ───
    ApiReply adminReports(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");

        PgResult inv = db_.query(
            "SELECT b.title, b.isbn, b.category_code, b.primary_shelf, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = b.id) AS total_copies, "
            "(SELECT COUNT(*) FROM book_copies bc WHERE bc.book_id = b.id AND bc.status='AVAILABLE') AS available_copies "
            "FROM books b WHERE b.archived = FALSE ORDER BY b.title ASC"
        );
        PgResult popular = db_.query(
            "SELECT b.title, b.category_code, COUNT(it.id) AS issue_count "
            "FROM books b LEFT JOIN issue_transactions it ON it.book_id = b.id "
            "WHERE b.archived = FALSE GROUP BY b.id, b.title, b.category_code ORDER BY issue_count DESC, b.title ASC LIMIT 10"
        );
        PgResult monthly = db_.query(
            "SELECT m.month, m.issues, "
            "COALESCE((SELECT COUNT(*) FROM return_transactions rt WHERE to_char(rt.return_date, 'YYYY-MM') = m.month), 0) AS returns "
            "FROM (SELECT to_char(issue_date, 'YYYY-MM') AS month, COUNT(*) AS issues FROM issue_transactions GROUP BY 1) m "
            "ORDER BY m.month DESC LIMIT 6"
        );
        PgResult stuAct = db_.query(
            "SELECT st.student_id, u.full_name, st.department_code, "
            "COUNT(it.id) AS total_borrows, "
            "COALESCE((SELECT SUM(f.amount - f.paid_amount) FROM fines f WHERE f.student_id = st.id AND f.status IN ('OUTSTANDING','PARTIAL')), 0) AS unpaid_fines "
            "FROM students st JOIN users u ON u.id = st.user_id "
            "LEFT JOIN issue_transactions it ON it.student_id = st.id "
            "GROUP BY st.id, st.student_id, u.full_name, st.department_code ORDER BY total_borrows DESC, st.student_id ASC"
        );
        PgResult fineSummary = db_.query(
            "SELECT COALESCE(SUM(amount),0) AS total_assessed, COALESCE(SUM(paid_amount),0) AS total_collected, "
            "COALESCE(SUM(CASE WHEN status='WAIVED' THEN amount ELSE 0 END),0) AS total_waived, "
            "COALESCE(SUM(CASE WHEN status IN ('OUTSTANDING','PARTIAL') THEN amount - paid_amount ELSE 0 END),0) AS total_outstanding "
            "FROM fines"
        );

        std::ostringstream ss;
        ss << "{\"data\":{\"inventory\":[";
        for (int i = 0; i < inv.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"title\":\"" << esc(inv.getByName(i, "title")) << "\",\"isbn\":\"" << esc(inv.getByName(i, "isbn"))
               << "\",\"category\":\"" << esc(inv.getByName(i, "category_code")) << "\",\"shelf\":\"" << esc(inv.getByName(i, "primary_shelf"))
               << "\",\"totalCopies\":" << inv.getInt(i, "total_copies") << ",\"availableCopies\":" << inv.getInt(i, "available_copies") << "}";
        }
        ss << "],\"popularBooks\":[";
        for (int i = 0; i < popular.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"title\":\"" << esc(popular.getByName(i, "title")) << "\",\"category\":\"" << esc(popular.getByName(i, "category_code"))
               << "\",\"issueCount\":" << popular.getInt(i, "issue_count") << "}";
        }
        ss << "],\"monthlyCirculation\":[";
        for (int i = 0; i < monthly.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"month\":\"" << esc(monthly.getByName(i, "month")) << "\",\"issues\":" << monthly.getInt(i, "issues")
               << ",\"returns\":" << monthly.getInt(i, "returns") << "}";
        }
        ss << "],\"studentActivity\":[";
        for (int i = 0; i < stuAct.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"studentId\":\"" << esc(stuAct.getByName(i, "student_id")) << "\",\"fullName\":\"" << esc(stuAct.getByName(i, "full_name"))
               << "\",\"department\":\"" << esc(stuAct.getByName(i, "department_code")) << "\",\"totalBorrows\":" << stuAct.getInt(i, "total_borrows")
               << ",\"unpaidFines\":" << stuAct.getDouble(i, "unpaid_fines") << "}";
        }
        ss << "],\"fineSummary\":{"
           << "\"assessed\":" << fineSummary.getDouble(0, "total_assessed") << ","
           << "\"collected\":" << fineSummary.getDouble(0, "total_collected") << ","
           << "\"waived\":" << fineSummary.getDouble(0, "total_waived") << ","
           << "\"outstanding\":" << fineSummary.getDouble(0, "total_outstanding")
           << "}}}";
        return jsonOk(ss.str());
    }

    ApiReply getSettings(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        PgResult r = db_.query("SELECT * FROM system_settings WHERE id = 1");
        std::ostringstream ss;
        ss << "{\"data\":{"
           << "\"collegeName\":\"" << esc(r.getByName(0, "college_name")) << "\","
           << "\"collegeCode\":\"" << esc(r.getByName(0, "college_code")) << "\","
           << "\"loanPeriodDays\":" << r.getInt(0, "loan_period_days", 14) << ","
           << "\"maxActiveLoans\":" << r.getInt(0, "max_active_loans", 3) << ","
           << "\"finePerDay\":" << r.getDouble(0, "fine_per_day", 5.0) << ","
           << "\"maxRenewals\":" << r.getInt(0, "max_renewals", 1) << ","
           << "\"renewalDays\":" << r.getInt(0, "renewal_days", 7) << ","
           << "\"maxReservations\":" << r.getInt(0, "max_reservations", 3) << ","
           << "\"holdExpiryDays\":" << r.getInt(0, "hold_expiry_days", 3)
           << "}}";
        return jsonOk(ss.str());
    }

    ApiReply updateSettings(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Only Administrators can modify system settings.");
        JsonValue j = JsonParser::parse(body);
        PgResult cur = db_.query("SELECT * FROM system_settings WHERE id = 1");
        std::string cname = trim(j.getString("collegeName", cur.getByName(0, "college_name")));
        std::string ccode = trim(j.getString("collegeCode", cur.getByName(0, "college_code")));
        int loanDays = std::max(1, j.getInt("loanPeriodDays", cur.getInt(0, "loan_period_days", 14)));
        int maxLoans = std::max(1, j.getInt("maxActiveLoans", cur.getInt(0, "max_active_loans", 3)));
        double fineDay = std::max(0.0, j.getDouble("finePerDay", cur.getDouble(0, "fine_per_day", 5.0)));
        int maxRen = std::max(0, j.getInt("maxRenewals", cur.getInt(0, "max_renewals", 1)));
        int renDays = std::max(1, j.getInt("renewalDays", cur.getInt(0, "renewal_days", 7)));
        int maxRes = std::max(1, j.getInt("maxReservations", cur.getInt(0, "max_reservations", 3)));

        db_.query(
            "UPDATE system_settings SET college_name=$1, college_code=$2, loan_period_days=$3, max_active_loans=$4, "
            "fine_per_day=$5, max_renewals=$6, renewal_days=$7, max_reservations=$8, updated_at=CURRENT_TIMESTAMP WHERE id=1",
            {cname, ccode, std::to_string(loanDays), std::to_string(maxLoans), std::to_string(fineDay),
             std::to_string(maxRen), std::to_string(renDays), std::to_string(maxRes)}
        );
        logAudit(ctx, "UPDATE_SETTINGS", "SYSTEM_SETTINGS", "1", "Updated borrowing policy and institution settings");
        return getSettings(ctx);
    }

    ApiReply adminAuditLogs(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Only Administrators can view audit logs.");
        PgResult res = db_.query(
            "SELECT al.id::text AS id, COALESCE(u.full_name, 'System') AS actor_name, al.actor_role, al.action, "
            "al.entity_type, al.entity_id, al.details, to_char(al.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at "
            "FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id ORDER BY al.created_at DESC LIMIT 100"
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\","
               << "\"actorName\":\"" << esc(res.getByName(i, "actor_name")) << "\","
               << "\"actorRole\":\"" << esc(res.getByName(i, "actor_role")) << "\","
               << "\"action\":\"" << esc(res.getByName(i, "action")) << "\","
               << "\"entityType\":\"" << esc(res.getByName(i, "entity_type")) << "\","
               << "\"entityId\":\"" << esc(res.getByName(i, "entity_id")) << "\","
               << "\"details\":\"" << esc(res.getByName(i, "details")) << "\","
               << "\"createdAt\":\"" << esc(res.getByName(i, "created_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply adminSendNotification(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN") return jsonError(403, "Forbidden", "ADMIN_REQUIRED", "Administrator privileges required.");
        JsonValue j = JsonParser::parse(body);
        std::string targetRole = upperTrim(j.getString("targetRole", "ALL"));
        std::string title = trim(j.getString("title"));
        std::string message = trim(j.getString("message"));
        if (title.empty() || message.empty()) return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Title and message are required.");

        PgResult users = db_.query(
            "SELECT u.id::text AS uid FROM users u JOIN roles r ON r.id = u.role_id "
            "WHERE u.account_status = 'ACTIVE' AND ($1 = 'ALL' OR r.code = $1)",
            {targetRole}
        );
        for (int i = 0; i < users.rows(); ++i) {
            createNotification(users.getByName(i, "uid"), title, message, "ANNOUNCEMENT");
        }
        logAudit(ctx, "BROADCAST_NOTIFICATION", "NOTIFICATION", targetRole, title);
        return jsonOk("{\"data\":{\"sentCount\":" + std::to_string(users.rows()) + "}}");
    }

    // ─── LIBRARIAN & CIRCULATION ENDPOINTS ───
    ApiReply librarianOverview(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Librarian or Admin privileges required.");

        PgResult kpi = db_.query(
            "SELECT "
            "(SELECT COUNT(*) FROM books WHERE archived = FALSE) AS total_books, "
            "(SELECT COUNT(*) FROM book_copies bc JOIN books b ON b.id = bc.book_id WHERE b.archived = FALSE AND bc.status = 'AVAILABLE') AS available_books, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE status IN ('ACTIVE','OVERDUE')) AS issued_books, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE issue_date = CURRENT_DATE) AS todays_issues, "
            "(SELECT COUNT(*) FROM return_transactions WHERE return_date = CURRENT_DATE) AS todays_returns, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE status = 'OVERDUE' OR (status = 'ACTIVE' AND due_date < CURRENT_DATE)) AS overdue_books, "
            "(SELECT COUNT(*) FROM reservations WHERE status IN ('QUEUED','HOLD_READY')) AS pending_reservations"
        );

        std::ostringstream ss;
        ss << "{\"data\":{\"kpis\":{"
           << "\"totalBooks\":" << kpi.getInt(0, "total_books") << ","
           << "\"availableBooks\":" << kpi.getInt(0, "available_books") << ","
           << "\"issuedBooks\":" << kpi.getInt(0, "issued_books") << ","
           << "\"todaysIssues\":" << kpi.getInt(0, "todays_issues") << ","
           << "\"todaysReturns\":" << kpi.getInt(0, "todays_returns") << ","
           << "\"overdueBooks\":" << kpi.getInt(0, "overdue_books") << ","
           << "\"pendingReservations\":" << kpi.getInt(0, "pending_reservations")
           << "}}}";
        return jsonOk(ss.str());
    }

    ApiReply staffListLoans(const AuthContext& ctx, const std::string& q, const std::string& status) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");

        // Automatically sync overdue status where due_date < CURRENT_DATE
        db_.query("UPDATE issue_transactions SET status = 'OVERDUE' WHERE status = 'ACTIVE' AND due_date < CURRENT_DATE");

        PgResult res = db_.query(
            "SELECT it.id::text AS id, it.loan_number, b.id::text AS book_id, b.title AS book_title, b.isbn, "
            "bc.id::text AS copy_id, bc.barcode AS copy_barcode, st.id::text AS student_pk, st.student_id, "
            "u.full_name AS student_name, st.department_code, "
            "to_char(it.issue_date, 'YYYY-MM-DD') AS issue_date, to_char(it.due_date, 'YYYY-MM-DD') AS due_date, "
            "GREATEST(0, (CURRENT_DATE - it.due_date)) AS overdue_days, "
            "it.renewal_count, it.status, "
            "COALESCE(to_char(rt.return_date, 'YYYY-MM-DD'), '') AS return_date, "
            "COALESCE(rt.condition_on_return, '') AS condition_on_return, "
            "COALESCE(rt.fine_assessed, 0) AS fine_assessed "
            "FROM issue_transactions it "
            "JOIN books b ON b.id = it.book_id "
            "JOIN book_copies bc ON bc.id = it.copy_id "
            "JOIN students st ON st.id = it.student_id "
            "JOIN users u ON u.id = st.user_id "
            "LEFT JOIN return_transactions rt ON rt.issue_id = it.id "
            "WHERE ($1 = '' OR LOWER(st.student_id) LIKE LOWER('%'||$1||'%') OR LOWER(u.full_name) LIKE LOWER('%'||$1||'%') OR LOWER(b.title) LIKE LOWER('%'||$1||'%') OR LOWER(bc.barcode) LIKE LOWER('%'||$1||'%') OR LOWER(it.loan_number) LIKE LOWER('%'||$1||'%')) "
            "AND ($2 = '' OR it.status = $2) "
            "ORDER BY it.created_at DESC",
            {q, status}
        );

        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\","
               << "\"loanNumber\":\"" << esc(res.getByName(i, "loan_number")) << "\","
               << "\"bookId\":\"" << esc(res.getByName(i, "book_id")) << "\","
               << "\"bookTitle\":\"" << esc(res.getByName(i, "book_title")) << "\","
               << "\"isbn\":\"" << esc(res.getByName(i, "isbn")) << "\","
               << "\"copyId\":\"" << esc(res.getByName(i, "copy_id")) << "\","
               << "\"copyBarcode\":\"" << esc(res.getByName(i, "copy_barcode")) << "\","
               << "\"studentPk\":\"" << esc(res.getByName(i, "student_pk")) << "\","
               << "\"studentId\":\"" << esc(res.getByName(i, "student_id")) << "\","
               << "\"studentName\":\"" << esc(res.getByName(i, "student_name")) << "\","
               << "\"departmentCode\":\"" << esc(res.getByName(i, "department_code")) << "\","
               << "\"issueDate\":\"" << esc(res.getByName(i, "issue_date")) << "\","
               << "\"dueDate\":\"" << esc(res.getByName(i, "due_date")) << "\","
               << "\"overdueDays\":" << res.getInt(i, "overdue_days") << ","
               << "\"renewalCount\":" << res.getInt(i, "renewal_count") << ","
               << "\"status\":\"" << esc(res.getByName(i, "status")) << "\","
               << "\"returnDate\":\"" << esc(res.getByName(i, "return_date")) << "\","
               << "\"conditionOnReturn\":\"" << esc(res.getByName(i, "condition_on_return")) << "\","
               << "\"fineAssessed\":" << res.getDouble(i, "fine_assessed") << "}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply staffIssueBook(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");

        JsonValue j = JsonParser::parse(body);
        std::string studentId = upperTrim(j.getString("studentId"));
        std::string bookId = trim(j.getString("bookId"));
        std::string copyBarcode = trim(j.getString("copyBarcode"));

        if (studentId.empty() || (bookId.empty() && copyBarcode.empty())) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Student ID and Book/Copy selection are required.");
        }

        PgDatabase::Transaction tx(db_);
        PgResult pol = db_.query("SELECT loan_period_days, max_active_loans FROM system_settings WHERE id = 1");
        int loanDays = pol.getInt(0, "loan_period_days", 14);
        int maxLoans = pol.getInt(0, "max_active_loans", 3);

        PgResult st = db_.query(
            "SELECT st.id::text AS spk, st.user_id::text AS suid, st.student_id, u.full_name, u.account_status, st.max_loans "
            "FROM students st JOIN users u ON u.id = st.user_id WHERE LOWER(st.student_id) = LOWER($1) FOR UPDATE",
            {studentId}
        );
        if (st.rows() == 0) return jsonError(404, "Not Found", "STUDENT_NOT_FOUND", "Student ID '" + studentId + "' not found.");
        if (st.getByName(0, "account_status") != "ACTIVE") {
            return jsonError(403, "Forbidden", "STUDENT_INACTIVE", "Student account is " + st.getByName(0, "account_status") + ".");
        }
        std::string studentPk = st.getByName(0, "spk");
        std::string studentUid = st.getByName(0, "suid");
        std::string studentName = st.getByName(0, "full_name");
        int allowedLoans = std::min(maxLoans, st.getInt(0, "max_loans", maxLoans));

        PgResult activeCnt = db_.query("SELECT COUNT(*) AS c FROM issue_transactions WHERE student_id = $1::uuid AND status IN ('ACTIVE','OVERDUE')", {studentPk});
        if (activeCnt.getInt(0, "c", 0) >= allowedLoans) {
            return jsonError(409, "Conflict", "LOAN_LIMIT_REACHED", "Student already has maximum active loans (" + std::to_string(allowedLoans) + ").");
        }
        PgResult overdueCnt = db_.query("SELECT COUNT(*) AS c FROM issue_transactions WHERE student_id = $1::uuid AND (status = 'OVERDUE' OR (status = 'ACTIVE' AND due_date < CURRENT_DATE))", {studentPk});
        if (overdueCnt.getInt(0, "c", 0) > 0) {
            return jsonError(409, "Conflict", "OVERDUE_BLOCK", "Cannot issue new books while student has overdue items.");
        }

        PgResult cp = !copyBarcode.empty()
            ? db_.query("SELECT bc.id::text AS cid, bc.book_id::text AS bid, bc.barcode, bc.status::text AS status, b.title, b.archived "
                        "FROM book_copies bc JOIN books b ON b.id = bc.book_id WHERE bc.barcode = $1 FOR UPDATE", {copyBarcode})
            : db_.query("SELECT bc.id::text AS cid, bc.book_id::text AS bid, bc.barcode, bc.status::text AS status, b.title, b.archived "
                        "FROM book_copies bc JOIN books b ON b.id = bc.book_id WHERE bc.book_id = $1::uuid AND bc.status = 'AVAILABLE' ORDER BY bc.barcode ASC LIMIT 1 FOR UPDATE", {bookId});

        if (cp.rows() == 0) {
            return jsonError(409, "Conflict", "NO_AVAILABLE_COPY", "No available physical copy found for the requested book.");
        }
        if (cp.getBool(0, "archived")) {
            return jsonError(409, "Conflict", "BOOK_ARCHIVED", "Archived books cannot be issued.");
        }
        if (cp.getByName(0, "status") != "AVAILABLE") {
            return jsonError(409, "Conflict", "COPY_UNAVAILABLE", "Copy " + cp.getByName(0, "barcode") + " is currently " + cp.getByName(0, "status") + ".");
        }

        std::string copyId = cp.getByName(0, "cid");
        std::string realBookId = cp.getByName(0, "bid");
        std::string realBarcode = cp.getByName(0, "barcode");
        std::string bookTitle = cp.getByName(0, "title");
        std::string loanNo = "LN-2026-" + Security::randomHex(3);

        PgResult iss = db_.query(
            "INSERT INTO issue_transactions (loan_number, book_id, copy_id, student_id, issued_by, issue_date, due_date, status) "
            "VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5::uuid, CURRENT_DATE, CURRENT_DATE + ($6 || ' days')::interval, 'ACTIVE') "
            "RETURNING id::text AS id, to_char(issue_date, 'YYYY-MM-DD') AS idate, to_char(due_date, 'YYYY-MM-DD') AS ddate",
            {loanNo, realBookId, copyId, studentPk, ctx.userId, std::to_string(loanDays)}
        );
        db_.query("UPDATE book_copies SET status = 'LOANED', updated_at = CURRENT_TIMESTAMP WHERE id = $1::uuid", {copyId});
        db_.query("UPDATE reservations SET status = 'FULFILLED', handled_by = $1::uuid WHERE student_id = $2::uuid AND book_id = $3::uuid AND status IN ('QUEUED','HOLD_READY')",
                  {ctx.userId, studentPk, realBookId});

        std::string dueDate = iss.getByName(0, "ddate");
        createNotification(studentUid, "Book Issued: " + bookTitle,
            "Issued copy " + realBarcode + " (" + loanNo + "). Due back on " + dueDate + ".", "CIRCULATION");
        logAudit(ctx, "ISSUE_BOOK", "ISSUE_TRANSACTION", loanNo, "Issued '" + bookTitle + "' (" + realBarcode + ") to " + studentId);
        tx.commit();

        std::ostringstream ss;
        ss << "{\"data\":{\"id\":\"" << esc(iss.getByName(0, "id")) << "\","
           << "\"loanNumber\":\"" << esc(loanNo) << "\","
           << "\"studentId\":\"" << esc(st.getByName(0, "student_id")) << "\","
           << "\"studentName\":\"" << esc(studentName) << "\","
           << "\"bookTitle\":\"" << esc(bookTitle) << "\","
           << "\"copyBarcode\":\"" << esc(realBarcode) << "\","
           << "\"issueDate\":\"" << esc(iss.getByName(0, "idate")) << "\","
           << "\"dueDate\":\"" << esc(dueDate) << "\"}}";
        return jsonOk(ss.str(), 201, "Created");
    }

    ApiReply staffReturnBook(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");

        JsonValue j = JsonParser::parse(body);
        std::string issueId = trim(j.getString("issueId"));
        std::string loanNumber = trim(j.getString("loanNumber"));
        std::string copyBarcode = trim(j.getString("copyBarcode"));
        std::string condition = upperTrim(j.getString("condition", "GOOD"));
        std::string notes = trim(j.getString("notes"));
        int overrideOverdue = j.has("overdueDays") ? std::max(0, j.getInt("overdueDays", 0)) : -1;

        if (issueId.empty() && loanNumber.empty() && copyBarcode.empty()) {
            return jsonError(400, "Bad Request", "VALIDATION_ERROR", "Select a loan or enter copy barcode / loan number.");
        }

        PgDatabase::Transaction tx(db_);
        PgResult pol = db_.query("SELECT fine_per_day FROM system_settings WHERE id = 1");
        double fineRate = pol.getDouble(0, "fine_per_day", 5.0);

        PgResult iss = !issueId.empty()
            ? db_.query("SELECT it.id::text AS id, it.loan_number, it.copy_id::text AS copy_id, it.student_id::text AS student_pk, "
                        "st.user_id::text AS suid, st.student_id, b.title, bc.barcode, it.status, GREATEST(0, (CURRENT_DATE - it.due_date)) AS calc_overdue "
                        "FROM issue_transactions it JOIN books b ON b.id = it.book_id JOIN book_copies bc ON bc.id = it.copy_id "
                        "JOIN students st ON st.id = it.student_id WHERE it.id::text = $1 FOR UPDATE", {issueId})
            : db_.query("SELECT it.id::text AS id, it.loan_number, it.copy_id::text AS copy_id, it.student_id::text AS student_pk, "
                        "st.user_id::text AS suid, st.student_id, b.title, bc.barcode, it.status, GREATEST(0, (CURRENT_DATE - it.due_date)) AS calc_overdue "
                        "FROM issue_transactions it JOIN books b ON b.id = it.book_id JOIN book_copies bc ON bc.id = it.copy_id "
                        "JOIN students st ON st.id = it.student_id "
                        "WHERE (it.loan_number = $1 OR bc.barcode = $2) AND it.status IN ('ACTIVE','OVERDUE') LIMIT 1 FOR UPDATE",
                        {loanNumber, copyBarcode});

        if (iss.rows() == 0) return jsonError(404, "Not Found", "LOAN_NOT_FOUND", "Active loan transaction not found.");
        if (iss.getByName(0, "status") == "RETURNED") {
            return jsonError(409, "Conflict", "ALREADY_RETURNED", "This transaction has already been returned.");
        }

        std::string realIssueId = iss.getByName(0, "id");
        std::string copyId = iss.getByName(0, "copy_id");
        std::string studentPk = iss.getByName(0, "student_pk");
        std::string studentUid = iss.getByName(0, "suid");
        std::string realLoanNo = iss.getByName(0, "loan_number");
        std::string title = iss.getByName(0, "title");
        int overdueDays = overrideOverdue >= 0 ? overrideOverdue : iss.getInt(0, "calc_overdue", 0);
        double fineAmount = overdueDays * fineRate;

        PgResult ret = db_.query(
            "INSERT INTO return_transactions (issue_id, returned_by_staff, return_date, condition_on_return, overdue_days, fine_assessed, notes) "
            "VALUES ($1::uuid, $2::uuid, CURRENT_DATE, $3, $4, $5, $6) RETURNING id::text AS id, to_char(return_date,'YYYY-MM-DD') AS rdate",
            {realIssueId, ctx.userId, condition, std::to_string(overdueDays), std::to_string(fineAmount), notes}
        );
        std::string retId = ret.getByName(0, "id");

        db_.query("UPDATE issue_transactions SET status = 'RETURNED' WHERE id = $1::uuid", {realIssueId});
        std::string nextCopyStatus = (condition == "DAMAGED") ? "INSPECTION" : "AVAILABLE";
        db_.query("UPDATE book_copies SET status = $1::copy_status, updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid", {nextCopyStatus, copyId});

        if (fineAmount > 0.0) {
            // Avoid duplicate fine if an overdue fine was already seeded/generated for this issue
            PgResult existingFine = db_.query("SELECT id::text AS fid FROM fines WHERE issue_id = $1::uuid", {realIssueId});
            if (existingFine.rows() == 0) {
                db_.query(
                    "INSERT INTO fines (issue_id, return_id, student_id, overdue_days, amount, status) "
                    "VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'OUTSTANDING')",
                    {realIssueId, retId, studentPk, std::to_string(overdueDays), std::to_string(fineAmount)}
                );
            } else {
                db_.query("UPDATE fines SET return_id=$1::uuid, overdue_days=$2, amount=$3, updated_at=CURRENT_TIMESTAMP WHERE id=$4::uuid",
                          {retId, std::to_string(overdueDays), std::to_string(fineAmount), existingFine.getByName(0, "fid")});
            }
        }

        createNotification(studentUid, "Book Returned: " + title,
            "Returned " + realLoanNo + (fineAmount > 0 ? (" with overdue fine INR " + std::to_string((int)fineAmount)) : " on time."), "CIRCULATION");
        logAudit(ctx, "RETURN_BOOK", "RETURN_TRANSACTION", realLoanNo, "Returned '" + title + "' (" + condition + ", overdue " + std::to_string(overdueDays) + "d)");
        tx.commit();

        return jsonOk("{\"data\":{\"returnId\":\"" + esc(retId) + "\",\"loanNumber\":\"" + esc(realLoanNo) + "\",\"overdueDays\":" + std::to_string(overdueDays) + ",\"fineAssessed\":" + std::to_string(fineAmount) + ",\"copyStatus\":\"" + nextCopyStatus + "\"}}");
    }

    ApiReply staffRenewLoan(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        JsonValue j = JsonParser::parse(body);
        std::string loanNo = trim(j.getString("loanNumber"));
        PgResult pol = db_.query("SELECT max_renewals, renewal_days FROM system_settings WHERE id = 1");
        int maxRen = pol.getInt(0, "max_renewals", 1);
        int renDays = pol.getInt(0, "renewal_days", 7);

        PgResult iss = db_.query("SELECT id::text AS id, status, renewal_count FROM issue_transactions WHERE loan_number = $1", {loanNo});
        if (iss.rows() == 0) return jsonError(404, "Not Found", "LOAN_NOT_FOUND", "Loan not found.");
        if (iss.getByName(0, "status") != "ACTIVE") return jsonError(409, "Conflict", "NOT_ACTIVE", "Only active loans can be renewed.");
        if (iss.getInt(0, "renewal_count") >= maxRen) return jsonError(409, "Conflict", "RENEWAL_LIMIT", "Maximum renewals reached.");

        PgResult upd = db_.query(
            "UPDATE issue_transactions SET renewal_count = renewal_count + 1, due_date = due_date + ($1 || ' days')::interval "
            "WHERE id = $2::uuid RETURNING to_char(due_date,'YYYY-MM-DD') AS ddate",
            {std::to_string(renDays), iss.getByName(0, "id")}
        );
        logAudit(ctx, "RENEW_LOAN", "ISSUE_TRANSACTION", loanNo, "Extended due date to " + upd.getByName(0, "ddate"));
        return jsonOk("{\"data\":{\"loanNumber\":\"" + esc(loanNo) + "\",\"dueDate\":\"" + esc(upd.getByName(0, "ddate")) + "\"}}");
    }

    ApiReply staffListReservations(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        PgResult res = db_.query(
            "SELECT r.id::text AS id, b.id::text AS book_id, b.title AS book_title, st.student_id, u.full_name AS student_name, "
            "r.status, to_char(r.queue_date,'YYYY-MM-DD') AS queue_date, COALESCE(to_char(r.hold_expires_at,'YYYY-MM-DD'),'') AS hold_expires_at "
            "FROM reservations r JOIN books b ON b.id = r.book_id JOIN students st ON st.id = r.student_id JOIN users u ON u.id = st.user_id "
            "ORDER BY r.created_at DESC"
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\",\"bookId\":\"" << esc(res.getByName(i, "book_id"))
               << "\",\"bookTitle\":\"" << esc(res.getByName(i, "book_title")) << "\",\"studentId\":\"" << esc(res.getByName(i, "student_id"))
               << "\",\"studentName\":\"" << esc(res.getByName(i, "student_name")) << "\",\"status\":\"" << esc(res.getByName(i, "status"))
               << "\",\"queueDate\":\"" << esc(res.getByName(i, "queue_date")) << "\",\"holdExpiresAt\":\"" << esc(res.getByName(i, "hold_expires_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply staffManageReservation(const AuthContext& ctx, const std::string& resId, const std::string& action) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        if (action == "allocate") {
            db_.query("UPDATE reservations SET status = 'HOLD_READY', hold_expires_at = CURRENT_DATE + 3, handled_by = $1::uuid WHERE id = $2::uuid", {ctx.userId, resId});
        } else {
            db_.query("UPDATE reservations SET status = 'CANCELLED', handled_by = $1::uuid WHERE id = $2::uuid", {ctx.userId, resId});
        }
        logAudit(ctx, action == "allocate" ? "HOLD_RESERVATION" : "CANCEL_RESERVATION", "RESERVATION", resId, "Updated reservation state");
        return jsonOk("{\"data\":{\"updated\":true}}");
    }

    ApiReply staffListFines(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        PgResult res = db_.query(
            "SELECT f.id::text AS id, it.loan_number, b.title AS book_title, st.student_id, u.full_name AS student_name, "
            "f.overdue_days, f.amount, f.paid_amount, f.status, f.waiver_reason, to_char(f.created_at,'YYYY-MM-DD') AS created_at "
            "FROM fines f JOIN issue_transactions it ON it.id = f.issue_id JOIN books b ON b.id = it.book_id "
            "JOIN students st ON st.id = f.student_id JOIN users u ON u.id = st.user_id ORDER BY f.created_at DESC"
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\",\"loanNumber\":\"" << esc(res.getByName(i, "loan_number"))
               << "\",\"bookTitle\":\"" << esc(res.getByName(i, "book_title")) << "\",\"studentId\":\"" << esc(res.getByName(i, "student_id"))
               << "\",\"studentName\":\"" << esc(res.getByName(i, "student_name")) << "\",\"overdueDays\":" << res.getInt(i, "overdue_days")
               << ",\"amount\":" << res.getDouble(i, "amount") << ",\"paidAmount\":" << res.getDouble(i, "paid_amount")
               << ",\"status\":\"" << esc(res.getByName(i, "status")) << "\",\"waiverReason\":\"" << esc(res.getByName(i, "waiver_reason"))
               << "\",\"createdAt\":\"" << esc(res.getByName(i, "created_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply staffPayFine(const AuthContext& ctx, const std::string& fineId, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        JsonValue j = JsonParser::parse(body);
        std::string method = upperTrim(j.getString("paymentMethod", "DESK_CASH"));
        PgDatabase::Transaction tx(db_);
        PgResult f = db_.query("SELECT id::text AS id, student_id::text AS spk, amount, paid_amount, status FROM fines WHERE id = $1::uuid FOR UPDATE", {fineId});
        if (f.rows() == 0) return jsonError(404, "Not Found", "FINE_NOT_FOUND", "Fine record not found.");
        double remaining = f.getDouble(0, "amount") - f.getDouble(0, "paid_amount");
        if (remaining <= 0) return jsonError(409, "Conflict", "ALREADY_SETTLED", "Fine is already settled.");
        double payAmt = j.has("amount") ? std::min(remaining, std::max(0.01, j.getDouble("amount", remaining))) : remaining;
        std::string ref = "PAY-" + Security::randomHex(3);

        db_.query(
            "INSERT INTO payments (fine_id, student_id, amount, payment_method, reference_code, received_by) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid)",
            {fineId, f.getByName(0, "spk"), std::to_string(payAmt), method, ref, ctx.userId}
        );
        std::string nextStatus = (payAmt >= remaining - 0.001) ? "PAID" : "PARTIAL";
        db_.query("UPDATE fines SET paid_amount = paid_amount + $1, status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3::uuid",
                  {std::to_string(payAmt), nextStatus, fineId});
        logAudit(ctx, "COLLECT_FINE", "PAYMENT", ref, "Collected INR " + std::to_string((int)payAmt));
        tx.commit();
        return jsonOk("{\"data\":{\"referenceCode\":\"" + esc(ref) + "\",\"status\":\"" + nextStatus + "\"}}");
    }

    ApiReply staffWaiveFine(const AuthContext& ctx, const std::string& fineId, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "ADMIN" && ctx.roleCode != "LIBRARIAN") return jsonError(403, "Forbidden", "STAFF_REQUIRED", "Staff privileges required.");
        JsonValue j = JsonParser::parse(body);
        std::string reason = trim(j.getString("reason", "Approved academic waiver"));
        db_.query("UPDATE fines SET status = 'WAIVED', waiver_reason = $1, waived_by = $2::uuid, updated_at = CURRENT_TIMESTAMP WHERE id = $3::uuid",
                  {reason, ctx.userId, fineId});
        logAudit(ctx, "WAIVE_FINE", "FINE", fineId, reason);
        return jsonOk("{\"data\":{\"waived\":true}}");
    }

    // ─── STUDENT ENDPOINTS (Strictly Ownership-Scoped!) ───
    ApiReply studentOverview(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Student portal access only.");

        db_.query("UPDATE issue_transactions SET status = 'OVERDUE' WHERE status = 'ACTIVE' AND due_date < CURRENT_DATE AND student_id = $1::uuid", {ctx.studentPk});

        PgResult kpi = db_.query(
            "SELECT "
            "(SELECT COUNT(*) FROM issue_transactions WHERE student_id = $1::uuid AND status IN ('ACTIVE','OVERDUE')) AS borrowed_count, "
            "(SELECT COUNT(*) FROM issue_transactions WHERE student_id = $1::uuid AND status = 'OVERDUE') AS overdue_count, "
            "(SELECT COUNT(*) FROM reservations WHERE student_id = $1::uuid AND status IN ('QUEUED','HOLD_READY')) AS reservations_count, "
            "(SELECT COALESCE(SUM(amount - paid_amount), 0) FROM fines WHERE student_id = $1::uuid AND status IN ('OUTSTANDING','PARTIAL')) AS outstanding_fines, "
            "(SELECT COUNT(*) FROM reading_progress WHERE user_id = $2::uuid AND completed = TRUE) AS books_completed, "
            "(SELECT COUNT(*) FROM reading_progress WHERE user_id = $2::uuid) AS books_started, "
            "(SELECT COALESCE(ROUND(AVG(LEAST(100.0, (max_page::numeric / GREATEST(1, total_pages)) * 100.0))), 0) FROM reading_progress WHERE user_id = $2::uuid) AS avg_progress, "
            "(SELECT COUNT(*) FROM bookmarks WHERE user_id = $2::uuid) AS bookmark_count",
            {ctx.studentPk, ctx.userId}
        );

        PgResult dueSoon = db_.query(
            "SELECT it.loan_number, b.title, to_char(it.due_date,'YYYY-MM-DD') AS due_date, it.status, (it.due_date - CURRENT_DATE) AS days_left "
            "FROM issue_transactions it JOIN books b ON b.id = it.book_id "
            "WHERE it.student_id = $1::uuid AND it.status IN ('ACTIVE','OVERDUE') ORDER BY it.due_date ASC",
            {ctx.studentPk}
        );

        std::ostringstream ss;
        ss << "{\"data\":{\"kpis\":{"
           << "\"borrowedBooks\":" << kpi.getInt(0, "borrowed_count") << ","
           << "\"overdueBooks\":" << kpi.getInt(0, "overdue_count") << ","
           << "\"activeReservations\":" << kpi.getInt(0, "reservations_count") << ","
           << "\"outstandingFines\":" << kpi.getDouble(0, "outstanding_fines") << ","
           << "\"booksCompleted\":" << kpi.getInt(0, "books_completed") << ","
           << "\"booksStarted\":" << kpi.getInt(0, "books_started") << ","
           << "\"avgReadingProgress\":" << kpi.getInt(0, "avg_progress") << ","
           << "\"bookmarkCount\":" << kpi.getInt(0, "bookmark_count")
           << "},\"upcomingDueDates\":[";
        for (int i = 0; i < dueSoon.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"loanNumber\":\"" << esc(dueSoon.getByName(i, "loan_number")) << "\","
               << "\"bookTitle\":\"" << esc(dueSoon.getByName(i, "title")) << "\","
               << "\"dueDate\":\"" << esc(dueSoon.getByName(i, "due_date")) << "\","
               << "\"status\":\"" << esc(dueSoon.getByName(i, "status")) << "\","
               << "\"daysLeft\":" << dueSoon.getInt(i, "days_left") << "}";
        }
        ss << "]}}";
        return jsonOk(ss.str());
    }

    ApiReply studentLoans(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Student portal access only.");

        PgResult res = db_.query(
            "SELECT it.id::text AS id, it.loan_number, b.id::text AS book_id, b.title, bc.barcode, "
            "to_char(it.issue_date,'YYYY-MM-DD') AS issue_date, to_char(it.due_date,'YYYY-MM-DD') AS due_date, "
            "COALESCE(to_char(rt.return_date,'YYYY-MM-DD'),'') AS return_date, it.status, COALESCE(rt.fine_assessed, 0) AS fine_assessed "
            "FROM issue_transactions it JOIN books b ON b.id = it.book_id JOIN book_copies bc ON bc.id = it.copy_id "
            "LEFT JOIN return_transactions rt ON rt.issue_id = it.id "
            "WHERE it.student_id = $1::uuid ORDER BY it.created_at DESC",
            {ctx.studentPk}
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\",\"loanNumber\":\"" << esc(res.getByName(i, "loan_number"))
               << "\",\"bookId\":\"" << esc(res.getByName(i, "book_id")) << "\",\"bookTitle\":\"" << esc(res.getByName(i, "title"))
               << "\",\"copyBarcode\":\"" << esc(res.getByName(i, "barcode")) << "\",\"issueDate\":\"" << esc(res.getByName(i, "issue_date"))
               << "\",\"dueDate\":\"" << esc(res.getByName(i, "due_date")) << "\",\"returnDate\":\"" << esc(res.getByName(i, "return_date"))
               << "\",\"status\":\"" << esc(res.getByName(i, "status")) << "\",\"fineAssessed\":" << res.getDouble(i, "fine_assessed") << "}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply studentReservations(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Student portal access only.");
        PgResult res = db_.query(
            "SELECT r.id::text AS id, b.id::text AS book_id, b.title, r.status, to_char(r.queue_date,'YYYY-MM-DD') AS queue_date, "
            "COALESCE(to_char(r.hold_expires_at,'YYYY-MM-DD'),'') AS hold_expires_at "
            "FROM reservations r JOIN books b ON b.id = r.book_id WHERE r.student_id = $1::uuid ORDER BY r.created_at DESC",
            {ctx.studentPk}
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\",\"bookId\":\"" << esc(res.getByName(i, "book_id"))
               << "\",\"bookTitle\":\"" << esc(res.getByName(i, "title")) << "\",\"status\":\"" << esc(res.getByName(i, "status"))
               << "\",\"queueDate\":\"" << esc(res.getByName(i, "queue_date")) << "\",\"holdExpiresAt\":\"" << esc(res.getByName(i, "hold_expires_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply studentCreateReservation(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Only students can request student reservations.");
        JsonValue j = JsonParser::parse(body);
        std::string bookId = trim(j.getString("bookId"));
        if (bookId.empty()) return jsonError(400, "Bad Request", "VALIDATION_ERROR", "bookId is required.");

        PgResult pol = db_.query("SELECT max_reservations FROM system_settings WHERE id = 1");
        int maxRes = pol.getInt(0, "max_reservations", 3);
        PgResult cnt = db_.query("SELECT COUNT(*) AS c FROM reservations WHERE student_id = $1::uuid AND status IN ('QUEUED','HOLD_READY')", {ctx.studentPk});
        if (cnt.getInt(0, "c", 0) >= maxRes) {
            return jsonError(409, "Conflict", "RESERVATION_LIMIT", "Maximum active reservations (" + std::to_string(maxRes) + ") reached.");
        }
        PgResult dup = db_.query("SELECT 1 FROM reservations WHERE student_id = $1::uuid AND book_id = $2::uuid AND status IN ('QUEUED','HOLD_READY')", {ctx.studentPk, bookId});
        if (dup.rows() > 0) return jsonError(409, "Conflict", "DUPLICATE_RESERVATION", "You already have an active reservation for this title.");

        PgResult bk = db_.query("SELECT title FROM books WHERE id = $1::uuid AND archived = FALSE", {bookId});
        if (bk.rows() == 0) return jsonError(404, "Not Found", "BOOK_NOT_FOUND", "Book not found.");

        PgResult ins = db_.query(
            "INSERT INTO reservations (book_id, student_id, status, queue_date) VALUES ($1::uuid, $2::uuid, 'QUEUED', CURRENT_DATE) RETURNING id::text AS id",
            {bookId, ctx.studentPk}
        );
        logAudit(ctx, "REQUEST_RESERVATION", "RESERVATION", ins.getByName(0, "id"), "Student requested '" + bk.getByName(0, "title") + "'");
        return jsonOk("{\"data\":{\"id\":\"" + esc(ins.getByName(0, "id")) + "\",\"bookTitle\":\"" + esc(bk.getByName(0, "title")) + "\",\"status\":\"QUEUED\"}}", 201, "Created");
    }

    ApiReply studentCancelReservation(const AuthContext& ctx, const std::string& resId) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Student access only.");
        PgResult upd = db_.query("UPDATE reservations SET status = 'CANCELLED' WHERE id = $1::uuid AND student_id = $2::uuid RETURNING id::text AS id", {resId, ctx.studentPk});
        if (upd.rows() == 0) return jsonError(404, "Not Found", "NOT_FOUND", "Reservation not found for your account.");
        return jsonOk("{\"data\":{\"cancelled\":true}}");
    }

    ApiReply studentFines(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        if (ctx.roleCode != "STUDENT" || ctx.studentPk.empty()) return jsonError(403, "Forbidden", "STUDENT_REQUIRED", "Student access only.");
        PgResult res = db_.query(
            "SELECT f.id::text AS id, it.loan_number, b.title AS book_title, f.overdue_days, f.amount, f.paid_amount, f.status, "
            "f.waiver_reason, to_char(f.created_at,'YYYY-MM-DD') AS created_at "
            "FROM fines f JOIN issue_transactions it ON it.id = f.issue_id JOIN books b ON b.id = it.book_id "
            "WHERE f.student_id = $1::uuid ORDER BY f.created_at DESC",
            {ctx.studentPk}
        );
        std::ostringstream ss;
        ss << "{\"data\":[";
        for (int i = 0; i < res.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(res.getByName(i, "id")) << "\",\"loanNumber\":\"" << esc(res.getByName(i, "loan_number"))
               << "\",\"bookTitle\":\"" << esc(res.getByName(i, "book_title")) << "\",\"overdueDays\":" << res.getInt(i, "overdue_days")
               << ",\"amount\":" << res.getDouble(i, "amount") << ",\"paidAmount\":" << res.getDouble(i, "paid_amount")
               << ",\"status\":\"" << esc(res.getByName(i, "status")) << "\",\"waiverReason\":\"" << esc(res.getByName(i, "waiver_reason"))
               << "\",\"createdAt\":\"" << esc(res.getByName(i, "created_at")) << "\"}";
        }
        ss << "]}";
        return jsonOk(ss.str());
    }

    ApiReply getReadingState(const AuthContext& ctx) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        PgResult prog = db_.query(
            "SELECT rp.book_id::text AS book_id, b.title, b.author_names, rp.last_page, rp.max_page, rp.total_pages, rp.completed, "
            "to_char(rp.updated_at,'YYYY-MM-DD HH24:MI') AS updated_at "
            "FROM reading_progress rp JOIN books b ON b.id = rp.book_id WHERE rp.user_id = $1::uuid ORDER BY rp.updated_at DESC",
            {ctx.userId}
        );
        PgResult bms = db_.query(
            "SELECT bm.id::text AS id, bm.book_id::text AS book_id, b.title, bm.page_number, bm.label, to_char(bm.created_at,'YYYY-MM-DD HH24:MI') AS created_at "
            "FROM bookmarks bm JOIN books b ON b.id = bm.book_id WHERE bm.user_id = $1::uuid ORDER BY bm.created_at DESC",
            {ctx.userId}
        );
        std::ostringstream ss;
        ss << "{\"data\":{\"progress\":[";
        for (int i = 0; i < prog.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"bookId\":\"" << esc(prog.getByName(i, "book_id")) << "\",\"title\":\"" << esc(prog.getByName(i, "title"))
               << "\",\"authorNames\":\"" << esc(prog.getByName(i, "author_names")) << "\",\"lastPage\":" << prog.getInt(i, "last_page")
               << ",\"maxPage\":" << prog.getInt(i, "max_page") << ",\"totalPages\":" << prog.getInt(i, "total_pages")
               << ",\"completed\":" << (prog.getBool(i, "completed") ? "true" : "false")
               << ",\"updatedAt\":\"" << esc(prog.getByName(i, "updated_at")) << "\"}";
        }
        ss << "],\"bookmarks\":[";
        for (int i = 0; i < bms.rows(); ++i) {
            if (i > 0) ss << ",";
            ss << "{\"id\":\"" << esc(bms.getByName(i, "id")) << "\",\"bookId\":\"" << esc(bms.getByName(i, "book_id"))
               << "\",\"title\":\"" << esc(bms.getByName(i, "title")) << "\",\"pageNumber\":" << bms.getInt(i, "page_number")
               << ",\"label\":\"" << esc(bms.getByName(i, "label")) << "\",\"createdAt\":\"" << esc(bms.getByName(i, "created_at")) << "\"}";
        }
        ss << "]}}";
        return jsonOk(ss.str());
    }

    ApiReply saveReadingProgress(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        JsonValue j = JsonParser::parse(body);
        std::string bookId = trim(j.getString("bookId"));
        int lastPage = std::max(1, j.getInt("lastPage", 1));
        int totalPages = std::max(200, j.getInt("totalPages", 220));
        bool completed = j.getBool("completed", false) || lastPage >= totalPages;

        PgResult chk = db_.query("SELECT digital_access FROM books WHERE id = $1::uuid", {bookId});
        if (chk.rows() == 0) return jsonError(404, "Not Found", "BOOK_NOT_FOUND", "Book not found.");
        if (!chk.getBool(0, "digital_access")) return jsonError(403, "Forbidden", "DIGITAL_ACCESS_DENIED", "Digital reading is not enabled for this title.");

        db_.query(
            "INSERT INTO reading_progress (user_id, book_id, last_page, max_page, total_pages, completed, updated_at) "
            "VALUES ($1::uuid, $2::uuid, $3, $3, $4, $5, CURRENT_TIMESTAMP) "
            "ON CONFLICT (user_id, book_id) DO UPDATE SET "
            "last_page = EXCLUDED.last_page, "
            "max_page = GREATEST(reading_progress.max_page, EXCLUDED.last_page), "
            "total_pages = EXCLUDED.total_pages, "
            "completed = reading_progress.completed OR EXCLUDED.completed, "
            "updated_at = CURRENT_TIMESTAMP",
            {ctx.userId, bookId, std::to_string(lastPage), std::to_string(totalPages), completed ? "true" : "false"}
        );
        return jsonOk("{\"data\":{\"saved\":true}}");
    }

    ApiReply toggleBookmark(const AuthContext& ctx, const std::string& body) {
        if (!ctx.authenticated) return jsonError(401, "Unauthorized", "UNAUTHENTICATED", "Login required.");
        JsonValue j = JsonParser::parse(body);
        std::string bookId = trim(j.getString("bookId"));
        int pageNumber = std::max(1, j.getInt("pageNumber", 1));
        std::string label = trim(j.getString("label", "Page " + std::to_string(pageNumber)));

        PgResult existing = db_.query("SELECT id::text AS id FROM bookmarks WHERE user_id = $1::uuid AND book_id = $2::uuid AND page_number = $3",
                                     {ctx.userId, bookId, std::to_string(pageNumber)});
        if (existing.rows() > 0) {
            db_.query("DELETE FROM bookmarks WHERE id = $1::uuid", {existing.getByName(0, "id")});
            return jsonOk("{\"data\":{\"added\":false}}");
        }
        db_.query("INSERT INTO bookmarks (user_id, book_id, page_number, label) VALUES ($1::uuid, $2::uuid, $3, $4)",
                  {ctx.userId, bookId, std::to_string(pageNumber), label});
        return jsonOk("{\"data\":{\"added\":true}}");
    }
};

} // namespace librarypro::services

