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

#ifdef _WIN32
  #ifndef WIN32_LEAN_AND_MEAN
  #define WIN32_LEAN_AND_MEAN
  #endif
  #include <winsock2.h>
  #include <ws2tcpip.h>
  #pragma comment(lib, "ws2_32.lib")
  using socket_t = SOCKET;
  #define ISVALIDSOCKET(s) ((s) != INVALID_SOCKET)
  #define CLOSESOCKET(s) closesocket(s)
#else
  #include <sys/types.h>
  #include <sys/socket.h>
  #include <netinet/in.h>
  #include <unistd.h>
  using socket_t = int;
  #define ISVALIDSOCKET(s) ((s) >= 0)
  #define CLOSESOCKET(s) close(s)
#endif

#include "../include/services/EnterpriseBackend.hpp"

namespace librarypro::http {

struct HttpRequest {
    std::string method;
    std::string path;
    std::string query;
    std::string body;
    std::string clientIp{"127.0.0.1"};
    std::unordered_map<std::string, std::string> headers;
    std::unordered_map<std::string, std::string> queryParams;

    std::string getHeaderCI(const std::string& lowerName) const {
        for (const auto& [k, v] : headers) {
            std::string lk = k;
            for (auto& c : lk) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
            if (lk == lowerName) return v;
        }
        return "";
    }

    std::string getSessionToken() const {
        std::string auth = getHeaderCI("authorization");
        if (auth.rfind("Bearer ", 0) == 0 || auth.rfind("bearer ", 0) == 0) {
            return auth.substr(7);
        }
        std::string cookie = getHeaderCI("cookie");
        size_t pos = cookie.find("lp_session=");
        if (pos != std::string::npos) {
            pos += 11;
            size_t end = cookie.find(';', pos);
            std::string val = (end == std::string::npos) ? cookie.substr(pos) : cookie.substr(pos, end - pos);
            while (!val.empty() && val.back() == ' ') val.pop_back();
            return val;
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

    [[nodiscard]] std::string toString() const {
        std::ostringstream ss;
        ss << "HTTP/1.1 " << statusCode << " " << statusText << "\r\n";
        for (const auto& [k, v] : headers) {
            ss << k << ": " << v << "\r\n";
        }
        ss << "Content-Length: " << body.size() << "\r\n";
        ss << "Connection: close\r\n";
        ss << "\r\n";
        ss << body;
        return ss.str();
    }
};

static std::string urlDecode(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '+') out.push_back(' ');
        else if (s[i] == '%' && i + 2 < s.size()) {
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
    bool running_{false};
    std::mutex rateMutex_;
    std::unordered_map<std::string, RateBucket> rateBuckets_;

    bool isRateLimited(const std::string& key, size_t maxHits, int windowSeconds) {
        std::lock_guard<std::mutex> lock(rateMutex_);
        auto now = std::chrono::steady_clock::now();
        auto cutoff = now - std::chrono::seconds(windowSeconds);
        auto& q = rateBuckets_[key].hits;
        while (!q.empty() && q.front() < cutoff) q.pop_front();
        return q.size() >= maxHits;
    }

    void recordRateHit(const std::string& key) {
        std::lock_guard<std::mutex> lock(rateMutex_);
        rateBuckets_[key].hits.push_back(std::chrono::steady_clock::now());
    }

    void clearRateHits(const std::string& key) {
        std::lock_guard<std::mutex> lock(rateMutex_);
        rateBuckets_.erase(key);
    }

    static void applySecurityHeaders(HttpResponse& res, const HttpRequest& req) {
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
        bool isHttps = (forceSecure && std::string(forceSecure) == "true") ||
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
            if (ec || targetStr.rfind(baseStr, 0) != 0) {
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

    HttpResponse routeRequest(const HttpRequest& req) {
        try {
            const std::string& p = req.path;
            const std::string& m = req.method;
            std::string token = req.getSessionToken();
            auto qp = [&](const std::string& key) -> std::string {
                auto it = req.queryParams.find(key);
                return it != req.queryParams.end() ? it->second : "";
            };

            if (p == "/api/v1/health") {
                return toHttpResponse(services::ApiReply{200, "OK", "{\"status\":\"UP\",\"database\":\"PostgreSQL 18\",\"engine\":\"LibraryPro C++20\"}", {}});
            }
            if (p == "/api/v1/library/floors/1/scene") {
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
                return toHttpResponse(backend_->getBookById(p.substr(14)));
            }

            // Auth endpoints with sliding-window brute-force protection
            if (p == "/api/v1/auth/login" && m == "POST") {
                std::string rlKey = "login:" + req.clientIp;
                if (isRateLimited(rlKey, 10, 300)) {
                    HttpResponse r = toHttpResponse(services::ApiReply{429, "Too Many Requests",
                        "{\"error\":{\"code\":\"RATE_LIMITED\",\"message\":\"Too many failed sign-in attempts. Please wait 5 minutes and try again.\"}}", {}});
                    r.setHeader("Retry-After", "300");
                    return r;
                }
                auto reply = backend_->login(req.body);
                if (reply.status == 200) clearRateHits(rlKey);
                else if (reply.status == 401 || reply.status == 403) recordRateHit(rlKey);
                return toHttpResponse(reply);
            }
            if (p == "/api/v1/auth/logout" && m == "POST") return toHttpResponse(backend_->logout(token));
            if (p == "/api/v1/auth/forgot-password" && m == "POST") {
                std::string rlKey = "forgot:" + req.clientIp;
                if (isRateLimited(rlKey, 5, 300)) {
                    HttpResponse r = toHttpResponse(services::ApiReply{429, "Too Many Requests",
                        "{\"error\":{\"code\":\"RATE_LIMITED\",\"message\":\"Too many password reset requests. Please wait 5 minutes and try again.\"}}", {}});
                    r.setHeader("Retry-After", "300");
                    return r;
                }
                recordRateHit(rlKey);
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
                std::string nid = p.substr(22, p.size() - 22 - 5);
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
                std::string bid = p.substr(20);
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateBook(ctx, bid, req.body));
                if (m == "DELETE") return toHttpResponse(backend_->adminArchiveBook(ctx, bid));
            }
            if (p == "/api/v1/admin/students" && m == "GET") return toHttpResponse(backend_->adminListStudents(ctx, qp("q"), qp("dept"), qp("status")));
            if (p == "/api/v1/admin/students" && m == "POST") return toHttpResponse(backend_->adminCreateStudent(ctx, req.body));
            if (p.rfind("/api/v1/admin/students/", 0) == 0) {
                if (p.ends_with("/reset-password") && m == "POST") {
                    std::string sid = p.substr(23, p.size() - 23 - 15);
                    return toHttpResponse(backend_->adminResetStudentPassword(ctx, sid));
                }
                if (p.ends_with("/history") && m == "GET") {
                    std::string sid = p.substr(23, p.size() - 23 - 8);
                    return toHttpResponse(backend_->adminStudentHistory(ctx, sid));
                }
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateStudent(ctx, p.substr(23), req.body));
            }
            if (p == "/api/v1/admin/librarians" && m == "GET") return toHttpResponse(backend_->adminListLibrarians(ctx));
            if (p == "/api/v1/admin/librarians" && m == "POST") return toHttpResponse(backend_->adminCreateLibrarian(ctx, req.body));
            if (p.rfind("/api/v1/admin/librarians/", 0) == 0) {
                if (p.ends_with("/reset-password") && m == "POST") {
                    std::string lid = p.substr(25, p.size() - 25 - 15);
                    return toHttpResponse(backend_->adminResetLibrarianPassword(ctx, lid));
                }
                if (m == "PATCH") return toHttpResponse(backend_->adminUpdateLibrarian(ctx, p.substr(25), req.body));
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
                    std::string rid = p.substr(31, p.size() - 31 - 9);
                    return toHttpResponse(backend_->staffManageReservation(ctx, rid, "allocate"));
                }
                if (p.ends_with("/cancel")) {
                    std::string rid = p.substr(31, p.size() - 31 - 7);
                    return toHttpResponse(backend_->staffManageReservation(ctx, rid, "cancel"));
                }
            }
            if (p == "/api/v1/librarian/fines" && m == "GET") return toHttpResponse(backend_->staffListFines(ctx));
            if (p.rfind("/api/v1/librarian/fines/", 0) == 0 && m == "POST") {
                if (p.ends_with("/pay")) {
                    std::string fid = p.substr(24, p.size() - 24 - 4);
                    return toHttpResponse(backend_->staffPayFine(ctx, fid, req.body));
                }
                if (p.ends_with("/waive")) {
                    std::string fid = p.substr(24, p.size() - 24 - 6);
                    return toHttpResponse(backend_->staffWaiveFine(ctx, fid, req.body));
                }
            }

            // Student Portal routes
            if (p == "/api/v1/student/overview" && m == "GET") return toHttpResponse(backend_->studentOverview(ctx));
            if (p == "/api/v1/student/loans" && m == "GET") return toHttpResponse(backend_->studentLoans(ctx));
            if (p == "/api/v1/student/reservations" && m == "GET") return toHttpResponse(backend_->studentReservations(ctx));
            if (p == "/api/v1/student/reservations" && m == "POST") return toHttpResponse(backend_->studentCreateReservation(ctx, req.body));
            if (p.rfind("/api/v1/student/reservations/", 0) == 0 && p.ends_with("/cancel") && m == "POST") {
                std::string rid = p.substr(29, p.size() - 29 - 7);
                return toHttpResponse(backend_->studentCancelReservation(ctx, rid));
            }
            if (p == "/api/v1/student/fines" && m == "GET") return toHttpResponse(backend_->studentFines(ctx));

            if (p.rfind("/api/", 0) == 0) {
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
        } catch (const std::exception& ex) {
            HttpResponse err;
            err.statusCode = 500;
            err.statusText = "Internal Server Error";
            err.setHeader("Content-Type", "application/json; charset=utf-8");
            err.body = "{\"error\":{\"code\":\"INTERNAL_ERROR\",\"message\":\"" + infra::JsonParser::escape(ex.what()) + "\"}}";
            return err;
        }
    }

    void handleClient(socket_t clientSocket) {
        std::string raw;
        char buf[8192];
        size_t headerEnd = std::string::npos;
        size_t contentLength = 0;

        while (raw.size() < 4 * 1024 * 1024) {
            int n = recv(clientSocket, buf, sizeof(buf), 0);
            if (n <= 0) break;
            raw.append(buf, n);
            if (headerEnd == std::string::npos) {
                headerEnd = raw.find("\r\n\r\n");
                if (headerEnd != std::string::npos) {
                    std::string headLower = raw.substr(0, headerEnd);
                    for (auto& c : headLower) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
                    size_t clPos = headLower.find("content-length:");
                    if (clPos != std::string::npos) {
                        size_t lineEnd = headLower.find("\r\n", clPos);
                        std::string val = headLower.substr(clPos + 15, lineEnd == std::string::npos ? std::string::npos : lineEnd - (clPos + 15));
                        try { contentLength = std::stoull(val); } catch (...) { contentLength = 0; }
                    }
                }
            }
            if (headerEnd != std::string::npos && raw.size() >= headerEnd + 4 + contentLength) {
                break;
            }
        }

        if (raw.empty()) {
            CLOSESOCKET(clientSocket);
            return;
        }

        HttpRequest req = parseRequest(raw, headerEnd, contentLength);
        sockaddr_in peer{};
        int peerLen = sizeof(peer);
        if (getpeername(clientSocket, (sockaddr*)&peer, (socklen_t*)&peerLen) == 0) {
            char ipBuf[INET_ADDRSTRLEN] = {};
            if (inet_ntop(AF_INET, &peer.sin_addr, ipBuf, sizeof(ipBuf))) {
                req.clientIp = ipBuf;
            }
        }
        std::string xff = req.getHeaderCI("x-forwarded-for");
        if (!xff.empty()) {
            size_t comma = xff.find(',');
            req.clientIp = (comma == std::string::npos) ? xff : xff.substr(0, comma);
        }
        HttpResponse res;
        if (req.method == "OPTIONS") {
            res.statusCode = 204;
            res.statusText = "No Content";
        } else {
            res = routeRequest(req);
        }
        applySecurityHeaders(res, req);

        std::string responseStr = res.toString();
        size_t totalSent = 0;
        while (totalSent < responseStr.size()) {
            int chunk = static_cast<int>(std::min<size_t>(responseStr.size() - totalSent, 65536));
            int sent = send(clientSocket, responseStr.data() + totalSent, chunk, 0);
            if (sent <= 0) break;
            totalSent += sent;
        }
        CLOSESOCKET(clientSocket);
    }

    HttpRequest parseRequest(const std::string& raw, size_t headerEnd, size_t contentLength) {
        HttpRequest req;
        std::string head = (headerEnd == std::string::npos) ? raw : raw.substr(0, headerEnd);
        std::istringstream stream(head);
        std::string line;
        if (std::getline(stream, line)) {
            std::istringstream lineStream(line);
            std::string fullPath;
            lineStream >> req.method >> fullPath;
            size_t qPos = fullPath.find('?');
            if (qPos != std::string::npos) {
                req.path = urlDecode(fullPath.substr(0, qPos));
                req.query = fullPath.substr(qPos + 1);
                std::istringstream qStream(req.query);
                std::string param;
                while (std::getline(qStream, param, '&')) {
                    size_t eqPos = param.find('=');
                    if (eqPos != std::string::npos) {
                        req.queryParams[urlDecode(param.substr(0, eqPos))] = urlDecode(param.substr(eqPos + 1));
                    }
                }
            } else {
                req.path = urlDecode(fullPath);
            }
        }
        while (std::getline(stream, line) && line != "\r" && !line.empty()) {
            size_t colon = line.find(':');
            if (colon != std::string::npos) {
                std::string k = line.substr(0, colon);
                std::string v = line.substr(colon + 1);
                while (!v.empty() && (v.front() == ' ' || v.front() == '\t')) v.erase(0, 1);
                while (!v.empty() && (v.back() == '\r' || v.back() == ' ')) v.pop_back();
                req.headers[k] = v;
            }
        }
        if (headerEnd != std::string::npos && raw.size() > headerEnd + 4) {
            size_t avail = raw.size() - (headerEnd + 4);
            req.body = raw.substr(headerEnd + 4, contentLength > 0 ? std::min(avail, contentLength) : avail);
        }
        return req;
    }

public:
    PortalServer(int port, std::shared_ptr<services::EnterpriseBackend> backend, std::string publicDir)
        : port_(port), backend_(std::move(backend)), publicDir_(std::move(publicDir)) {
#ifdef _WIN32
        WSADATA wsa;
        if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) throw std::runtime_error("WSAStartup failed");
#endif
    }

    ~PortalServer() {
        stop();
#ifdef _WIN32
        WSACleanup();
#endif
    }

    void start() {
        serverSocket_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (!ISVALIDSOCKET(serverSocket_)) throw std::runtime_error("Failed to create socket");
        int opt = 1;
        setsockopt(serverSocket_, SOL_SOCKET, SO_REUSEADDR, (const char*)&opt, sizeof(opt));

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = INADDR_ANY;
        addr.sin_port = htons(port_);
        if (bind(serverSocket_, (sockaddr*)&addr, sizeof(addr)) != 0) {
            CLOSESOCKET(serverSocket_);
            throw std::runtime_error("Failed to bind port " + std::to_string(port_));
        }
        if (listen(serverSocket_, SOMAXCONN) != 0) {
            CLOSESOCKET(serverSocket_);
            throw std::runtime_error("Failed to listen on port " + std::to_string(port_));
        }

        running_ = true;
        std::cout << "=========================================================\n";
        std::cout << "  LIBRARYPRO C++20 ENTERPRISE & DIGITAL LIBRARY SERVER\n";
        std::cout << "  Database: PostgreSQL 18 (librarypro) + OpenSSL PBKDF2\n";
        std::cout << "  Listening on: http://localhost:" << port_ << "\n";
        std::cout << "  Portals: /  |  /login  |  /admin/dashboard  |  /librarian/dashboard  |  /student/dashboard\n";
        std::cout << "=========================================================\n" << std::flush;

        while (running_) {
            sockaddr_in clientAddr{};
            int clientLen = sizeof(clientAddr);
            socket_t clientSocket = accept(serverSocket_, (sockaddr*)&clientAddr, (socklen_t*)&clientLen);
            if (!ISVALIDSOCKET(clientSocket)) {
                if (!running_) break;
                continue;
            }
            std::thread([this, clientSocket]() { handleClient(clientSocket); }).detach();
        }
    }

    void stop() {
        running_ = false;
        if (ISVALIDSOCKET(serverSocket_)) {
            CLOSESOCKET(serverSocket_);
            serverSocket_ = INVALID_SOCKET;
        }
    }
};

} // namespace librarypro::http

int main(int argc, char* argv[]) {
    int port = 8080;
    if (argc > 1) {
        try { port = std::stoi(argv[1]); } catch (...) {}
    }
    try {
        std::string publicDir = "public";
        std::ifstream testRoot("public/index.html");
        if (!testRoot.is_open()) {
            std::ifstream testBackend("backend/public/index.html");
            if (testBackend.is_open()) publicDir = "backend/public";
        }
        auto backend = std::make_shared<librarypro::services::EnterpriseBackend>();
        librarypro::http::PortalServer server(port, backend, publicDir);
        server.start();
    } catch (const std::exception& ex) {
        std::cerr << "[CRITICAL ERROR] " << ex.what() << std::endl;
        return 1;
    }
    return 0;
}
