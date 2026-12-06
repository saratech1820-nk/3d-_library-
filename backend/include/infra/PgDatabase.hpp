#pragma once

#include <string>
#include <vector>
#include <mutex>
#include <stdexcept>
#include <cstdlib>
#include <libpq-fe.h>

namespace librarypro::infra {

struct PgUnavailable : std::runtime_error {
    PgUnavailable() : std::runtime_error("PostgreSQL connection unavailable") {}
};

struct PgQueryError : std::runtime_error {
    explicit PgQueryError(const char* state)
        : std::runtime_error(state ? state : "unknown") {}
};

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
    bool production_;
    bool inTransaction_{false};
    PGconn* conn_{nullptr};
    std::recursive_mutex mutex_;

    void ensureConnectedLocked() {
        if (conn_ && PQstatus(conn_) == CONNECTION_OK) return;
        if (inTransaction_) throw PgUnavailable();
        if (conn_) {
            PQfinish(conn_);
            conn_ = nullptr;
        }
        const char* keywords[] = {"host", "user", "dbname", "connect_timeout", "sslmode", "gssencmode", nullptr};
        const char* values[] = {
            std::getenv("PGHOST") ? nullptr : "127.0.0.1",
            std::getenv("PGUSER") ? nullptr : "postgres",
            connInfo_.empty() && !std::getenv("PGDATABASE") ? "librarypro" : connInfo_.c_str(),
            "5", production_ ? "verify-full" : nullptr, production_ ? "disable" : nullptr, nullptr
        };
        conn_ = PQconnectdbParams(keywords, values, 1);
        if (!conn_ || PQstatus(conn_) != CONNECTION_OK) {
            if (conn_) { PQfinish(conn_); conn_ = nullptr; }
            throw PgUnavailable();
        }
        PgResult timeout(PQexec(conn_, "SET statement_timeout = '5s'"));
        if (!timeout.res || PQresultStatus(timeout.res) != PGRES_COMMAND_OK) {
            PQfinish(conn_);
            conn_ = nullptr;
            throw PgUnavailable();
        }
    }

public:
    explicit PgDatabase(bool production) : production_(production) {
        if (const char* url = std::getenv("DATABASE_URL")) connInfo_ = url;
        if (production_ && !connInfo_.starts_with("postgresql://") && !connInfo_.starts_with("postgres://")) {
            throw std::runtime_error("A PostgreSQL DATABASE_URL is required");
        }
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

        PgResult result(PQexecParams(
            conn_, sql.c_str(),
            static_cast<int>(params.size()),
            nullptr,
            params.empty() ? nullptr : ptrs.data(),
            nullptr, nullptr, 0
        ));
        if (!result.res || PQstatus(conn_) != CONNECTION_OK) throw PgUnavailable();
        ExecStatusType st = PQresultStatus(result.res);
        if (st != PGRES_TUPLES_OK && st != PGRES_COMMAND_OK) {
            throw PgQueryError(PQresultErrorField(result.res, PG_DIAG_SQLSTATE));
        }
        return result;
    }

    void exec(const std::string& sql) {
        query(sql);
    }

    class Transaction {
        PgDatabase& db_;
        std::unique_lock<std::recursive_mutex> lock_;
        bool committed_{false};
    public:
        explicit Transaction(PgDatabase& db) : db_(db), lock_(db.mutex()) {
            db_.exec("BEGIN");
            db_.inTransaction_ = true;
        }
        ~Transaction() {
            if (!committed_) {
                try { db_.exec("ROLLBACK"); } catch (...) {}
            }
            db_.inTransaction_ = false;
        }
        void commit() {
            db_.exec("COMMIT");
            committed_ = true;
        }
    };
};

} // namespace librarypro::infra

