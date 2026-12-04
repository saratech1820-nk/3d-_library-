#pragma once

#include <string>
#include <vector>
#include <mutex>
#include <stdexcept>
#include <cstdlib>
#include <libpq-fe.h>

namespace librarypro::infra {

struct PgResult {
    PGresult* res{nullptr};
    PgResult() = default;
    explicit PgResult(PGresult* r) : res(r) {}
    ~PgResult() { if (res) PQclear(res); }
    PgResult(const PgResult&) = delete;
    PgResult& operator=(const PgResult&) = delete;
    PgResult(PgResult&& other) noexcept : res(other.res) { other.res = nullptr; }
    PgResult& operator=(PgResult&& other) noexcept {
        if (this != &other) {
            if (res) PQclear(res);
            res = other.res;
            other.res = nullptr;
        }
        return *this;
    }

    int rows() const { return res ? PQntuples(res) : 0; }
    int cols() const { return res ? PQnfields(res) : 0; }
    bool isNull(int r, int c) const { return !res || PQgetisnull(res, r, c) != 0; }
    std::string get(int r, int c) const {
        if (!res || isNull(r, c)) return "";
        return std::string(PQgetvalue(res, r, c));
    }
    std::string getByName(int r, const char* colName) const {
        if (!res) return "";
        int c = PQfnumber(res, colName);
        if (c < 0 || isNull(r, c)) return "";
        return std::string(PQgetvalue(res, r, c));
    }
    bool getBool(int r, const char* colName) const {
        std::string v = getByName(r, colName);
        return v == "t" || v == "true" || v == "1";
    }
    int getInt(int r, const char* colName, int def = 0) const {
        std::string v = getByName(r, colName);
        if (v.empty()) return def;
        try { return std::stoi(v); } catch (...) { return def; }
    }
    double getDouble(int r, const char* colName, double def = 0.0) const {
        std::string v = getByName(r, colName);
        if (v.empty()) return def;
        try { return std::stod(v); } catch (...) { return def; }
    }
};

class PgDatabase {
private:
    std::string connInfo_;
    PGconn* conn_{nullptr};
    std::recursive_mutex mutex_;

    void ensureConnectedLocked() {
        if (conn_ && PQstatus(conn_) == CONNECTION_OK) return;
        if (conn_) {
            PQfinish(conn_);
            conn_ = nullptr;
        }
        conn_ = PQconnectdb(connInfo_.c_str());
        if (!conn_ || PQstatus(conn_) != CONNECTION_OK) {
            std::string err = conn_ ? PQerrorMessage(conn_) : "PQconnectdb returned null";
            if (conn_) { PQfinish(conn_); conn_ = nullptr; }
            throw std::runtime_error("PostgreSQL connection error: " + err);
        }
    }

public:
    static std::string buildDefaultConnInfo() {
        if (const char* url = std::getenv("DATABASE_URL"); url && *url) {
            return std::string(url);
        }
        auto envOr = [](const char* name, const char* fallback) -> std::string {
            const char* val = std::getenv(name);
            return (val && *val) ? std::string(val) : std::string(fallback);
        };
        std::string info = "host=" + envOr("PGHOST", "127.0.0.1") +
                           " port=" + envOr("PGPORT", "5432") +
                           " dbname=" + envOr("PGDATABASE", "librarypro") +
                           " user=" + envOr("PGUSER", "postgres");
        if (const char* pw = std::getenv("PGPASSWORD"); pw && *pw) {
            info += " password=" + std::string(pw);
        }
        return info;
    }

    explicit PgDatabase(std::string connInfo = "")
        : connInfo_(connInfo.empty() ? buildDefaultConnInfo() : std::move(connInfo)) {
        std::lock_guard<std::recursive_mutex> lock(mutex_);
        ensureConnectedLocked();
    }

    ~PgDatabase() {
        if (conn_) PQfinish(conn_);
    }

    std::recursive_mutex& mutex() { return mutex_; }

    PgResult query(const std::string& sql, const std::vector<std::string>& params = {}) {
        std::lock_guard<std::recursive_mutex> lock(mutex_);
        ensureConnectedLocked();
        std::vector<const char*> ptrs;
        ptrs.reserve(params.size());
        for (const auto& p : params) ptrs.push_back(p.c_str());

        PGresult* raw = PQexecParams(
            conn_, sql.c_str(),
            static_cast<int>(params.size()),
            nullptr,
            params.empty() ? nullptr : ptrs.data(),
            nullptr, nullptr, 0
        );
        if (!raw) {
            throw std::runtime_error("PostgreSQL query returned null");
        }
        ExecStatusType st = PQresultStatus(raw);
        if (st != PGRES_TUPLES_OK && st != PGRES_COMMAND_OK) {
            std::string msg = PQresultErrorMessage(raw);
            PQclear(raw);
            throw std::runtime_error(msg);
        }
        return PgResult(raw);
    }

    void exec(const std::string& sql) {
        std::lock_guard<std::recursive_mutex> lock(mutex_);
        ensureConnectedLocked();
        PGresult* raw = PQexec(conn_, sql.c_str());
        if (!raw) throw std::runtime_error("PQexec returned null");
        ExecStatusType st = PQresultStatus(raw);
        if (st != PGRES_COMMAND_OK && st != PGRES_TUPLES_OK) {
            std::string msg = PQresultErrorMessage(raw);
            PQclear(raw);
            throw std::runtime_error(msg);
        }
        PQclear(raw);
    }

    class Transaction {
        PgDatabase& db_;
        std::unique_lock<std::recursive_mutex> lock_;
        bool committed_{false};
    public:
        explicit Transaction(PgDatabase& db) : db_(db), lock_(db.mutex()) {
            db_.exec("BEGIN");
        }
        ~Transaction() {
            if (!committed_) {
                try { db_.exec("ROLLBACK"); } catch (...) {}
            }
        }
        void commit() {
            db_.exec("COMMIT");
            committed_ = true;
        }
    };
};

} // namespace librarypro::infra

