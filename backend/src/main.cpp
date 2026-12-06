#include <iostream>
#include <fstream>
#include <string>
#include <vector>
#include <memory>
#include <sstream>
#include <thread>
#include <unordered_map>
#include <algorithm>
#include <cctype>
#include <filesystem>
#include <mutex>
#include <chrono>
#include <deque>
#include <cstdlib>
#include <atomic>
#include <charconv>
#include <string_view>
#include <optional>

#ifdef _WIN32
  #ifndef WIN32_LEAN_AND_MEAN
  #define WIN32_LEAN_AND_MEAN
  #endif
  #include <winsock2.h>
  #include <ws2tcpip.h>
  using socket_length_t = int;
  using socket_t = SOCKET;
  #define ISVALIDSOCKET(s) ((s) != INVALID_SOCKET)
  #define CLOSESOCKET(s) closesocket(s)
#else
  #include <sys/types.h>
  #include <sys/socket.h>
  #include <sys/time.h>
  #include <netinet/in.h>
  #include <arpa/inet.h>
  #include <csignal>
  #include <unistd.h>
  using socket_length_t = socklen_t;
  constexpr int INVALID_SOCKET = -1;
  using socket_t = int;
  #define ISVALIDSOCKET(s) ((s) >= 0)
  #define CLOSESOCKET(s) close(s)
#endif

#include "../include/services/EnterpriseBackend.hpp"

namespace librarypro::http {

struct HttpRequest {
    std::string method;
    std::string path;
    std::string body;
    std::unordered_map<std::string, std::string> headers;
    std::unordered_map<std::string, std::string> queryParams;

    std::string getHeaderCI(const std::string& lowerName) const {
        const auto it = headers.find(lowerName);
        return it == headers.end() ? "" : it->second;
    }

    std::string getSessionToken() const {
        std::string auth = getHeaderCI("authorization");
        if (auth.rfind("Bearer ", 0) == 0 || auth.rfind("bearer ", 0) == 0) {
            return auth.substr(7);
        }
        std::istringstream cookies(getHeaderCI("cookie"));
        std::string cookie;
        while (std::getline(cookies, cookie, ';')) {
            const auto begin = cookie.find_first_not_of(" \t");
            if (begin != std::string::npos && cookie.compare(begin, 11, "lp_session=") == 0) {
                const auto end = cookie.find_last_not_of(" \t");
                return cookie.substr(begin + 11, end - begin - 10);
            }
        }
        return "";
    }
};

struct HttpResponse {
    int statusCode{200};
    std::string statusText{"OK"};
    std::vector<std::pair<std::string, std::string>> headers;
    std::string body;

    void setHeader(const std::string& k, const std::string& v) {
        for (auto& pair : headers) {
            if (pair.first == k) { pair.second = v; return; }
        }
        headers.emplace_back(k, v);
    }

    void addHeader(const std::string& k, const std::string& v) {
        headers.emplace_back(k, v);
    }

    [[nodiscard]] std::string toString(bool headOnly) const {
        std::ostringstream ss;
        ss << "HTTP/1.1 " << statusCode << " " << statusText << "\r\n";
        for (const auto& [k, v] : headers) {
            ss << k << ": " << v << "\r\n";
        }
        ss << "Content-Length: " << body.size() << "\r\n";
        ss << "Connection: close\r\n";
        ss << "\r\n";
        if (!headOnly) ss << body;
        return ss.str();
    }
};

static std::string urlDecode(const std::string& s, bool form = false) {
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        if (form && s[i] == '+') out.push_back(' ');
        else if (s[i] == '%' && i + 2 < s.size() &&
                 std::isxdigit(static_cast<unsigned char>(s[i + 1])) &&
                 std::isxdigit(static_cast<unsigned char>(s[i + 2]))) {
            try {
                int v = std::stoi(s.substr(i + 1, 2), nullptr, 16);
                out.push_back(static_cast<char>(v));
                i += 2;
            } catch (...) {
                out.push_back(s[i]);
            }
        } else {
            out.push_back(s[i]);
        }
    }
    return out;
}

class PortalServer {
private:
    struct RateBucket {
        std::deque<std::chrono::steady_clock::time_point> hits;
    };
    int port_;
    socket_t serverSocket_{INVALID_SOCKET};
    std::shared_ptr<services::EnterpriseBackend> backend_;
    std::string publicDir_;
    std::atomic_size_t activeClients_{0};
    bool production_;
    std::vector<std::string> allowedOrigins_;
    std::mutex rateMutex_;
    std::unordered_map<std::string, RateBucket> rateBuckets_;

    bool allowAuthAttempt(const std::string& action, const HttpRequest& req, size_t maxHits) {
        auto json = infra::JsonParser::parse(req.body);
        auto identifier = json.getString("identifier");
        if (identifier.empty()) identifier = json.getString("email");
        if (identifier.empty()) identifier = json.getString("username");
        auto start = identifier.find_first_not_of(" \t\r\n");
        if (start == std::string::npos) identifier.clear();
        else identifier = identifier.substr(start, identifier.find_last_not_of(" \t\r\n") - start + 1);
        for (auto& c : identifier) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        const auto key = action + ":" + infra::Security::sha256Hex(identifier);
        std::lock_guard lock(rateMutex_);
        const auto now = std::chrono::steady_clock::now();
        const auto cutoff = now - std::chrono::minutes(5);
        if (rateBuckets_.size() >= 8192 && !rateBuckets_.contains(key)) {
            std::erase_if(rateBuckets_, [&](const auto& entry) { return entry.second.hits.back() <= cutoff; });
            if (rateBuckets_.size() >= 8192) return false;
        }
        auto& hits = rateBuckets_[key].hits;
        while (!hits.empty() && hits.front() <= cutoff) hits.pop_front();
        if (hits.size() >= maxHits) return false;
        hits.push_back(now);
        return true;
    }

    bool validMutation(const HttpRequest& req) const {
        // Browsers cannot send this header from another origin without a CORS preflight.
        if (req.getHeaderCI("x-librarypro-request") != "1") return false;
        const auto site = req.getHeaderCI("sec-fetch-site");
        if (!site.empty() && site != "same-origin" && site != "none") return false;
        const auto origin = req.getHeaderCI("origin");
        if (origin.empty()) return true;
        if (!allowedOrigins_.empty()) {
            return std::find(allowedOrigins_.begin(), allowedOrigins_.end(), origin) != allowedOrigins_.end();
        }
        const auto host = req.getHeaderCI("host");
        return origin == "http://" + host || origin == "https://" + host;
    }

    void applySecurityHeaders(HttpResponse& res, const HttpRequest& req) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        res.setHeader("Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com data:; "
            "img-src 'self' data: blob: https:; "
            "connect-src 'self'; "
            "frame-ancestors 'self'; "
            "base-uri 'self'; "
            "form-action 'self'");

        const char* forceSecure = std::getenv("LP_COOKIE_SECURE");
        bool isHttps = production_ || (forceSecure && std::string(forceSecure) == "true") ||
                       req.getHeaderCI("x-forwarded-proto") == "https";
        if (isHttps) {
            for (auto& [hk, hv] : res.headers) {
                if (hk == "Set-Cookie" && hv.find("; Secure") == std::string::npos) {
                    hv += "; Secure";
                }
            }
        }
    }

    HttpResponse toHttpResponse(const services::ApiReply& r) {
        HttpResponse res;
        res.statusCode = r.status;
        res.statusText = r.statusText;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        for (const auto& [hk, hv] : r.extraHeaders) {
            res.addHeader(hk, hv);
        }
        res.body = r.body;
        return res;
    }

    static bool isPortalRoute(const std::string& p) {
        return p == "/login" || p == "/dashboard" ||
               p == "/admin/dashboard" || p == "/librarian/dashboard" || p == "/student/dashboard";
    }

    static bool isHomepageRoute(const std::string& p) {
        return p == "/" || p == "/index.html" || p == "/home" || p == "/collection" || p == "/intro" ||
               p == "/catalog" || p == "/members" || p == "/issue" || p == "/return" || p == "/renewals" ||
               p == "/reservations" || p == "/fines" || p == "/inventory" || p == "/reports" || p == "/settings";
    }

    HttpResponse serveStaticFile(const HttpRequest& req) {
        HttpResponse res;
        const std::string& path = req.path;

        // Path traversal guard (raw + decoded)
        if (path.find("..") != std::string::npos || path.find('\\') != std::string::npos || path.find('\0') != std::string::npos) {
            res.statusCode = 403;
            res.statusText = "Forbidden";
            res.setHeader("Content-Type", "text/plain");
            res.body = "Forbidden";
            return res;
        }
        if (path == "/favicon.ico") {
            res.statusCode = 204;
            res.statusText = "No Content";
            return res;
        }

        std::string filePath = publicDir_;
        if (isPortalRoute(path)) {
            filePath += "/portal.html";
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
        } else if (isHomepageRoute(path)) {
            filePath += "/index.html";
            res.setHeader("Content-Type", "text/html; charset=utf-8");
        } else {
            std::error_code ec;
            auto baseCanon = std::filesystem::weakly_canonical(publicDir_, ec);
            auto targetCanon = std::filesystem::weakly_canonical(publicDir_ + path, ec);
            auto baseStr = baseCanon.generic_string();
            auto targetStr = targetCanon.generic_string();
            if (ec || targetStr.rfind(baseStr + "/", 0) != 0) {
                res.statusCode = 403;
                res.statusText = "Forbidden";
                res.setHeader("Content-Type", "text/plain");
                res.body = "Forbidden";
                return res;
            }
            filePath = targetCanon.string();
            if (path.ends_with(".css")) res.setHeader("Content-Type", "text/css; charset=utf-8");
            else if (path.ends_with(".js")) res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            else if (path.ends_with(".html")) res.setHeader("Content-Type", "text/html; charset=utf-8");
            else if (path.ends_with(".svg")) res.setHeader("Content-Type", "image/svg+xml");
            else if (path.ends_with(".json")) res.setHeader("Content-Type", "application/json; charset=utf-8");
            else if (path.ends_with(".mp4")) res.setHeader("Content-Type", "video/mp4");
            else if (path.ends_with(".webm")) res.setHeader("Content-Type", "video/webm");
            else if (path.ends_with(".png")) res.setHeader("Content-Type", "image/png");
            else if (path.ends_with(".jpg") || path.ends_with(".jpeg")) res.setHeader("Content-Type", "image/jpeg");
            else res.setHeader("Content-Type", "text/plain; charset=utf-8");
        }

        std::ifstream file(filePath, std::ios::binary | std::ios::ate);
        if (!file.is_open()) {
            res.statusCode = 404;
            res.statusText = "Not Found";
            res.setHeader("Content-Type", "text/plain");
            res.body = "File Not Found";
            return res;
        }

        std::streamsize fileSize = file.tellg();
        if (fileSize < 0) {
            res.statusCode = 404;
            res.statusText = "Not Found";
            return res;
        }
        res.setHeader("Accept-Ranges", "bytes");
        std::string rangeHeader = req.getHeaderCI("range");

        if (!rangeHeader.empty() && rangeHeader.rfind("bytes=", 0) == 0) {
            std::string spec = rangeHeader.substr(6);
            size_t dashPos = spec.find('-');
            if (dashPos != std::string::npos) {
                long long start = 0;
                long long end = fileSize - 1;
                std::string sStart = spec.substr(0, dashPos);
                std::string sEnd = spec.substr(dashPos + 1);
                if (!sStart.empty()) { try { start = std::stoll(sStart); } catch (...) { start = 0; } }
                if (!sEnd.empty()) { try { end = std::stoll(sEnd); } catch (...) { end = fileSize - 1; } }
                if (start < 0) start = 0;
                if (end >= fileSize) end = fileSize - 1;
                if (start <= end) {
                    long long length = end - start + 1;
                    file.seekg(start, std::ios::beg);
                    res.body.resize(static_cast<size_t>(length));
                    file.read(&res.body[0], length);
                    res.statusCode = 206;
                    res.statusText = "Partial Content";
                    res.setHeader("Content-Range", "bytes " + std::to_string(start) + "-" + std::to_string(end) + "/" + std::to_string(fileSize));
                    return res;
                }
            }
        }

        file.seekg(0, std::ios::beg);
        res.body.resize(static_cast<size_t>(fileSize));
        file.read(&res.body[0], fileSize);
        return res;
    }

    static std::string routeId(const std::string& path, size_t prefix, size_t suffix) {
        if (path.size() <= prefix + suffix) return "";
        return path.substr(prefix, path.size() - prefix - suffix);
    }

    HttpResponse routeRequest(const HttpRequest& req) {
        try {
            const std::string& p = req.path;
            const auto m = req.method == "HEAD" ? "GET" : req.method;
            const bool isApi = p == "/api" || p.starts_with("/api/");
            if (isApi && m != "GET" && !validMutation(req)) {
                return toHttpResponse({403, "Forbidden", R"({"error":{"code":"CSRF_REJECTED","message":"Request origin or API header is invalid."}})", {}});
            }
            std::string token = req.getSessionToken();
            auto qp = [&](const std::string& key) -> std::string {
                auto it = req.queryParams.find(key);
                return it != req.queryParams.end() ? it->second : "";
            };

            if (p == "/api/v1/health" && m == "GET") {
                return toHttpResponse({200, "OK", R"({"status":"UP","engine":"LibraryPro C++20"})", {}});
            }
            if (p == "/api/v1/ready" && m == "GET") {
                if (!backend_->databaseReady()) {
                    return toHttpResponse({503, "Service Unavailable", R"({"status":"DOWN","database":"unavailable"})", {}});
                }
                return toHttpResponse({200, "OK", R"({"status":"UP","database":"ready"})", {}});
            }
            if (p == "/api/v1/library/floors/1/scene" && m == "GET") {
                return toHttpResponse(services::ApiReply{200, "OK", R"({"floor":{"id":"f0000001-0000-0000-0000-000000000001","number":1,"name":"Floor 01 — Engineering & Science Commons","sections":[{"code":"CS","name":"Computer Science & Programming Wing","color":"#233b2e","shelves":["CS-A01","CS-A02","CS-A03","CS-A04"]},{"code":"AI","name":"Artificial Intelligence & ML Gallery","color":"#3a3454","shelves":["AI-B01","AI-B02"]},{"code":"DM","name":"Data Science & Mathematics Gallery","color":"#2f4552","shelves":["DM-C01","DM-C02","ME-B01"]},{"code":"SE","name":"Software Engineering & Technology Wing","color":"#5b4b25","shelves":["SE-D01","SE-D02"]}]}})", {}});
            }

            // Public catalog endpoints
            if (p == "/api/v1/books" && m == "GET") {
                bool incArch = qp("includeArchived") == "true";
                if (incArch) {
                    auto ctx = backend_->authenticate(token);
                    incArch = ctx.authenticated && ctx.roleCode == "ADMIN";
                }
                return toHttpResponse(backend_->getBooks(qp("q"), qp("category"), incArch));
            }
            if (p.rfind("/api/v1/books/", 0) == 0 && m == "GET") {
                return toHttpResponse(backend_->getBookById(p.substr(std::string_view("/api/v1/books/").size())));
            }

            // Auth endpoints with sliding-window brute-force protection
            if (p == "/api/v1/auth/login" && m == "POST") {
                if (!allowAuthAttempt("login", req, 10)) {
                    HttpResponse r = toHttpResponse(services::ApiReply{429, "Too Many Requests",
                        "{\"error\":{\"code\":\"RATE_LIMITED\",\"message\":\"Too many sign-in attempts. Please wait 5 minutes and try again.\"}}", {}});
                    r.setHeader("Retry-After", "300");
                    return r;
                }
                return toHttpResponse(backend_->login(req.body));
            }
            if (p == "/api/v1/auth/logout" && m == "POST") return toHttpResponse(backend_->logout(token));
            if (p == "/api/v1/auth/forgot-password" && m == "POST") {
                if (!allowAuthAttempt("forgot", req, 5)) {
                    HttpResponse r = toHttpResponse(services::ApiReply{429, "Too Many Requests",
                        "{\"error\":{\"code\":\"RATE_LIMITED\",\"message\":\"Too many password reset requests. Please wait 5 minutes and try again.\"}}", {}});
                    r.setHeader("Retry-After", "300");
                    return r;
                }
                return toHttpResponse(backend_->forgotPassword(req.body));
            }
            if (p == "/api/v1/auth/reset-password" && m == "POST") return toHttpResponse(backend_->resetPassword(req.body));

            // Authenticated Context
            services::AuthContext ctx = backend_->authenticate(token);
            if (p == "/api/v1/auth/me" && m == "GET") return toHttpResponse(backend_->getMe(ctx));
            if (p == "/api/v1/auth/change-password" && m == "POST") return toHttpResponse(backend_->changePassword(ctx, req.body));
            if (p == "/api/v1/profile" && m == "PATCH") return toHttpResponse(backend_->updateOwnProfile(ctx, req.body));
            if (p == "/api/v1/notifications" && m == "GET") return toHttpResponse(backend_->getNotifications(ctx));
            if (p.rfind("/api/v1/notifications/", 0) == 0 && p.ends_with("/read") && m == "POST") {
                std::string nid = routeId(p, std::string_view("/api/v1/notifications/").size(), std::string_view("/read").size());
                return toHttpResponse(backend_->markNotificationRead(ctx, nid));
            }

            // Reading Progress & Bookmarks (authenticated user / student)
            if (p == "/api/v1/reader/state" && m == "GET") return toHttpResponse(backend_->getReadingState(ctx));
            if (p == "/api/v1/reader/progress" && m == "POST") return toHttpResponse(backend_->saveReadingProgress(ctx, req.body));
            if (p == "/api/v1/reader/bookmarks" && m == "POST") return toHttpResponse(backend_->toggleBookmark(ctx, req.body));

            // Admin routes
            if (p == "/api/v1/admin/overview" && m == "GET") return toHttpResponse(backend_->adminOverview(ctx));
            if (p == "/api/v1/admin/books" && m == "POST") return toHttpResponse(backend_->adminCreateBook(ctx, req.body));
            if (p.rfind("/api/v1/admin/books/", 0) == 0) {
                std::string bid = p.substr(std::string_view("/api/v1/admin/books/").size());
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateBook(ctx, bid, req.body));
                if (m == "DELETE") return toHttpResponse(backend_->adminArchiveBook(ctx, bid));
            }
            if (p == "/api/v1/admin/students" && m == "GET") return toHttpResponse(backend_->adminListStudents(ctx, qp("q"), qp("dept"), qp("status")));
            if (p == "/api/v1/admin/students" && m == "POST") return toHttpResponse(backend_->adminCreateStudent(ctx, req.body));
            if (p.rfind("/api/v1/admin/students/", 0) == 0) {
                if (p.ends_with("/reset-password") && m == "POST") {
                    std::string sid = routeId(p, std::string_view("/api/v1/admin/students/").size(), std::string_view("/reset-password").size());
                    return toHttpResponse(backend_->adminResetStudentPassword(ctx, sid));
                }
                if (p.ends_with("/history") && m == "GET") {
                    std::string sid = routeId(p, std::string_view("/api/v1/admin/students/").size(), std::string_view("/history").size());
                    return toHttpResponse(backend_->adminStudentHistory(ctx, sid));
                }
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateStudent(ctx, p.substr(std::string_view("/api/v1/admin/students/").size()), req.body));
            }
            if (p == "/api/v1/admin/librarians" && m == "GET") return toHttpResponse(backend_->adminListLibrarians(ctx));
            if (p == "/api/v1/admin/librarians" && m == "POST") return toHttpResponse(backend_->adminCreateLibrarian(ctx, req.body));
            if (p.rfind("/api/v1/admin/librarians/", 0) == 0) {
                if (p.ends_with("/reset-password") && m == "POST") {
                    std::string lid = routeId(p, std::string_view("/api/v1/admin/librarians/").size(), std::string_view("/reset-password").size());
                    return toHttpResponse(backend_->adminResetLibrarianPassword(ctx, lid));
                }
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateLibrarian(ctx, p.substr(std::string_view("/api/v1/admin/librarians/").size()), req.body));
            }
            if (p == "/api/v1/admin/reports" && m == "GET") return toHttpResponse(backend_->adminReports(ctx));
            if (p == "/api/v1/admin/settings" && m == "GET") return toHttpResponse(backend_->getSettings(ctx));
            if (p == "/api/v1/admin/settings" && m == "POST") return toHttpResponse(backend_->updateSettings(ctx, req.body));
            if (p == "/api/v1/admin/audit-logs" && m == "GET") return toHttpResponse(backend_->adminAuditLogs(ctx));
            if (p == "/api/v1/admin/notifications" && m == "POST") return toHttpResponse(backend_->adminSendNotification(ctx, req.body));

            // Librarian / Staff Circulation routes
            if (p == "/api/v1/librarian/overview" && m == "GET") return toHttpResponse(backend_->librarianOverview(ctx));
            if (p == "/api/v1/librarian/students" && m == "GET") return toHttpResponse(backend_->adminListStudents(ctx, qp("q"), qp("dept"), qp("status")));
            if (p == "/api/v1/librarian/loans" && m == "GET") return toHttpResponse(backend_->staffListLoans(ctx, qp("q"), qp("status")));
            if (p == "/api/v1/librarian/issue" && m == "POST") return toHttpResponse(backend_->staffIssueBook(ctx, req.body));
            if (p == "/api/v1/librarian/return" && m == "POST") return toHttpResponse(backend_->staffReturnBook(ctx, req.body));
            if (p == "/api/v1/librarian/renew" && m == "POST") return toHttpResponse(backend_->staffRenewLoan(ctx, req.body));
            if (p == "/api/v1/librarian/reservations" && m == "GET") return toHttpResponse(backend_->staffListReservations(ctx));
            if (p.rfind("/api/v1/librarian/reservations/", 0) == 0 && m == "POST") {
                if (p.ends_with("/allocate")) {
                    std::string rid = routeId(p, std::string_view("/api/v1/librarian/reservations/").size(), std::string_view("/allocate").size());
                    return toHttpResponse(backend_->staffManageReservation(ctx, rid, "allocate"));
                }
                if (p.ends_with("/cancel")) {
                    std::string rid = routeId(p, std::string_view("/api/v1/librarian/reservations/").size(), std::string_view("/cancel").size());
                    return toHttpResponse(backend_->staffManageReservation(ctx, rid, "cancel"));
                }
            }
            if (p == "/api/v1/librarian/fines" && m == "GET") return toHttpResponse(backend_->staffListFines(ctx));
            if (p.rfind("/api/v1/librarian/fines/", 0) == 0 && m == "POST") {
                if (p.ends_with("/pay")) {
                    std::string fid = routeId(p, std::string_view("/api/v1/librarian/fines/").size(), std::string_view("/pay").size());
                    return toHttpResponse(backend_->staffPayFine(ctx, fid, req.body));
                }
                if (p.ends_with("/waive")) {
                    std::string fid = routeId(p, std::string_view("/api/v1/librarian/fines/").size(), std::string_view("/waive").size());
                    return toHttpResponse(backend_->staffWaiveFine(ctx, fid, req.body));
                }
            }

            // Student Portal routes
            if (p == "/api/v1/student/overview" && m == "GET") return toHttpResponse(backend_->studentOverview(ctx));
            if (p == "/api/v1/student/loans" && m == "GET") return toHttpResponse(backend_->studentLoans(ctx));
            if (p == "/api/v1/student/reservations" && m == "GET") return toHttpResponse(backend_->studentReservations(ctx));
            if (p == "/api/v1/student/reservations" && m == "POST") return toHttpResponse(backend_->studentCreateReservation(ctx, req.body));
            if (p.rfind("/api/v1/student/reservations/", 0) == 0 && p.ends_with("/cancel") && m == "POST") {
                std::string rid = routeId(p, std::string_view("/api/v1/student/reservations/").size(), std::string_view("/cancel").size());
                return toHttpResponse(backend_->studentCancelReservation(ctx, rid));
            }
            if (p == "/api/v1/student/fines" && m == "GET") return toHttpResponse(backend_->studentFines(ctx));

            if (isApi) {
                return toHttpResponse(services::ApiReply{404, "Not Found", "{\"error\":{\"code\":\"ENDPOINT_NOT_FOUND\",\"message\":\"Unknown API route\"}}", {}});
            }

            if (isPortalRoute(p)) {
                auto portalRedirect = [](const std::string& location) {
                    HttpResponse r;
                    r.statusCode = 302;
                    r.statusText = "Found";
                    r.setHeader("Location", location);
                    r.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
                    r.setHeader("Pragma", "no-cache");
                    r.setHeader("Expires", "0");
                    return r;
                };
                auto truePortalForRole = [](const std::string& role) -> std::string {
                    if (role == "ADMIN") return "/admin/dashboard";
                    if (role == "LIBRARIAN") return "/librarian/dashboard";
                    return "/student/dashboard";
                };
                if (!ctx.authenticated && p != "/login") {
                    return portalRedirect("/login");
                }
                if (ctx.authenticated) {
                    std::string trueDest = truePortalForRole(ctx.roleCode);
                    if (p == "/login" || p == "/dashboard") {
                        return portalRedirect(trueDest);
                    }
                    if ((p == "/admin/dashboard" && ctx.roleCode != "ADMIN") ||
                        (p == "/librarian/dashboard" && ctx.roleCode != "LIBRARIAN") ||
                        (p == "/student/dashboard" && ctx.roleCode != "STUDENT")) {
                        return portalRedirect(trueDest + "?denied=1");
                    }
                }
            }

            return serveStaticFile(req);
        } catch (const infra::PgUnavailable&) {
            return toHttpResponse({503, "Service Unavailable", R"({"error":{"code":"DATABASE_UNAVAILABLE","message":"Database temporarily unavailable."}})", {}});
        } catch (const infra::PgQueryError& ex) {
            std::cerr << "PostgreSQL query failed (SQLSTATE " << ex.what() << ")\n";
        } catch (const std::exception&) {
            std::cerr << "Request processing failed\n";
        }
        return toHttpResponse({500, "Internal Server Error", R"({"error":{"code":"INTERNAL_ERROR","message":"Request processing failed."}})", {}});
    }

    static std::optional<HttpRequest> readRequest(socket_t client) {
        constexpr size_t maxHeader = 32768;
        constexpr size_t maxBody = 4 * 1024 * 1024;
        const auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(15);
        std::string raw;
        char buf[8192];
        auto receive = [&]() {
            if (std::chrono::steady_clock::now() >= deadline) return false;
            const auto n = recv(client, buf, sizeof(buf), 0);
            if (n <= 0) return false;
            raw.append(buf, static_cast<size_t>(n));
            return true;
        };

        size_t headerEnd;
        while ((headerEnd = raw.find("\r\n\r\n")) == std::string::npos) {
            if (raw.size() >= maxHeader || !receive()) return std::nullopt;
        }
        if (headerEnd > maxHeader) return std::nullopt;

        HttpRequest req;
        std::istringstream headers(raw.substr(0, headerEnd));
        std::string line, target, version, extra;
        std::getline(headers, line);
        std::istringstream requestLine(line);
        if (!(requestLine >> req.method >> target >> version) || !target.starts_with('/') ||
            (version != "HTTP/1.1" && version != "HTTP/1.0") || requestLine >> extra) {
            return std::nullopt;
        }
        const auto q = target.find('?');
        req.path = urlDecode(target.substr(0, q));
        if (req.path.size() > 1 && req.path.ends_with('/')) req.path.pop_back();
        if (q != std::string::npos) {
            std::istringstream query(target.substr(q + 1));
            while (std::getline(query, line, '&')) {
                const auto eq = line.find('=');
                if (eq != std::string::npos) {
                    req.queryParams[urlDecode(line.substr(0, eq), true)] = urlDecode(line.substr(eq + 1), true);
                }
            }
        }
        while (std::getline(headers, line)) {
            const auto colon = line.find(':');
            if (colon == std::string::npos || colon == 0) return std::nullopt;
            std::string key = line.substr(0, colon);
            for (auto& c : key) {
                if (std::isspace(static_cast<unsigned char>(c))) return std::nullopt;
                c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
            }
            const auto begin = line.find_first_not_of(" \t\r", colon + 1);
            const auto end = line.find_last_not_of(" \t\r");
            const auto value = begin == std::string::npos ? "" : line.substr(begin, end - begin + 1);
            const auto [it, added] = req.headers.try_emplace(key, value);
            if (!added) {
                if (key == "cookie") it->second += "; " + value;
                else if (key == "content-length" || key == "origin" || key == "host" ||
                         key == "authorization" || key == "x-librarypro-request") return std::nullopt;
            }
        }

        if (req.headers.contains("transfer-encoding")) return std::nullopt;
        size_t contentLength = 0;
        if (auto it = req.headers.find("content-length"); it != req.headers.end()) {
            const auto& value = it->second;
            const auto [end, error] = std::from_chars(value.data(), value.data() + value.size(), contentLength);
            if (error != std::errc() || end != value.data() + value.size() || contentLength > maxBody) return std::nullopt;
        }
        const auto bodyStart = headerEnd + 4;
        while (raw.size() < bodyStart + contentLength) {
            if (!receive()) return std::nullopt;
        }
        req.body = raw.substr(bodyStart, contentLength);
        return req;
    }

    void handleClient(socket_t clientSocket) {
#ifdef _WIN32
        const DWORD timeout = 5000;
#else
        const timeval timeout{5, 0};
#endif
        setsockopt(clientSocket, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
        setsockopt(clientSocket, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));

        auto request = readRequest(clientSocket);
        HttpRequest req = request ? std::move(*request) : HttpRequest{};
        HttpResponse res;
        if (!request) {
            res = toHttpResponse({400, "Bad Request", R"({"error":{"code":"BAD_REQUEST","message":"Invalid HTTP request."}})", {}});
        } else if (req.method == "OPTIONS") {
            res.statusCode = 204;
            res.statusText = "No Content";
        } else {
            res = routeRequest(req);
        }
        applySecurityHeaders(res, req);

        const auto response = res.toString(req.method == "HEAD");
        size_t totalSent = 0;
        while (totalSent < response.size()) {
            const auto chunk = static_cast<int>(std::min<size_t>(response.size() - totalSent, 65536));
            const auto sent = send(clientSocket, response.data() + totalSent, chunk, 0);
            if (sent <= 0) break;
            totalSent += static_cast<size_t>(sent);
        }
    }

public:
    PortalServer(int port, std::shared_ptr<services::EnterpriseBackend> backend, std::string publicDir, bool production)
        : port_(port), backend_(std::move(backend)), publicDir_(std::move(publicDir)), production_(production) {
        if (const char* origins = std::getenv("LP_ALLOWED_ORIGINS")) {
            std::istringstream entries(origins);
            std::string origin;
            while (std::getline(entries, origin, ',')) {
                if (origin.empty()) continue;
                const auto authority = origin.find("://") + 3;
                if (!(origin.starts_with("https://") || (!production_ && origin.starts_with("http://"))) ||
                    authority >= origin.size() || origin.find_first_of("/ \t\r\n?#*@", authority) != std::string::npos) {
                    throw std::runtime_error("Invalid LP_ALLOWED_ORIGINS entry");
                }
                allowedOrigins_.push_back(origin);
            }
        }
        if (production_ && allowedOrigins_.empty()) throw std::runtime_error("LP_ALLOWED_ORIGINS is required");
#ifndef _WIN32
        std::signal(SIGPIPE, SIG_IGN);
#endif
#ifdef _WIN32
        WSADATA wsa;
        if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) throw std::runtime_error("WSAStartup failed");
#endif
    }

    ~PortalServer() {
        if (ISVALIDSOCKET(serverSocket_)) CLOSESOCKET(serverSocket_);
#ifdef _WIN32
        WSACleanup();
#endif
    }

    void start() {
        serverSocket_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (!ISVALIDSOCKET(serverSocket_)) throw std::runtime_error("Failed to create socket");
        int opt = 1;
#ifdef _WIN32
        setsockopt(serverSocket_, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, (const char*)&opt, sizeof(opt));
#else
        setsockopt(serverSocket_, SOL_SOCKET, SO_REUSEADDR, (const char*)&opt, sizeof(opt));
#endif

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = INADDR_ANY;
        addr.sin_port = htons(port_);
        if (bind(serverSocket_, (sockaddr*)&addr, sizeof(addr)) != 0) {
            throw std::runtime_error("Failed to bind port " + std::to_string(port_));
        }
        if (listen(serverSocket_, SOMAXCONN) != 0) {
            throw std::runtime_error("Failed to listen on port " + std::to_string(port_));
        }

        std::cout << "LibraryPro listening on 0.0.0.0:" << port_ << std::endl;
        while (true) {
            sockaddr_in clientAddr{};
            socket_length_t clientLen = sizeof(clientAddr);
            socket_t clientSocket = accept(serverSocket_, (sockaddr*)&clientAddr, &clientLen);
            if (!ISVALIDSOCKET(clientSocket)) continue;
            if (activeClients_ >= 64) {
                CLOSESOCKET(clientSocket);
                continue;
            }
            ++activeClients_;
            try {
                std::thread([this, clientSocket]() {
                    try { handleClient(clientSocket); }
                    catch (const std::exception&) { std::cerr << "HTTP connection failed\n"; }
                    CLOSESOCKET(clientSocket);
                    --activeClients_;
                }).detach();
            } catch (const std::system_error&) {
                CLOSESOCKET(clientSocket);
                --activeClients_;
            }
        }
    }
};

} // namespace librarypro::http

int main(int argc, char* argv[]) {
    try {
        const char* configuredPort = std::getenv("PORT");
        const std::string_view value = configuredPort ? configuredPort : (argc > 1 ? argv[1] : "8080");
        int port;
        const auto [end, error] = std::from_chars(value.data(), value.data() + value.size(), port);
        if (error != std::errc() || end != value.data() + value.size() || port < 1 || port > 65535) {
            throw std::runtime_error("PORT must be an integer from 1 to 65535");
        }
        const char* env = std::getenv("LP_PRODUCTION");
        const bool production = env && std::string_view(env) == "true";
        std::string publicDir = "public";
        std::ifstream testRoot("public/index.html");
        if (!testRoot.is_open()) {
            std::ifstream testBackend("backend/public/index.html");
            if (testBackend.is_open()) publicDir = "backend/public";
        }
        auto backend = std::make_shared<librarypro::services::EnterpriseBackend>(production);
        backend->bootstrapAdministrator();
        librarypro::http::PortalServer server(port, backend, publicDir, production);
        server.start();
    } catch (const std::exception& ex) {
        std::cerr << "[CRITICAL ERROR] " << ex.what() << std::endl;
        return 1;
    }
    return 0;
}
