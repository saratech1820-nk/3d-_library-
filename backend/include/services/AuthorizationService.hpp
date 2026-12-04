#pragma once

#include <string>
#include <vector>
#include <unordered_map>
#include <optional>
#include <mutex>
#include "../domain/UserAccount.hpp"
#include "../domain/Exceptions.hpp"

namespace librarypro::services {

class AuthorizationService {
private:
    std::vector<domain::UserAccount> users_;
    std::unordered_map<std::string, domain::UserAccount> activeSessions_; // token -> user
    mutable std::mutex mutex_;

public:
    AuthorizationService() {
        seedUsers();
    }

    std::optional<std::string> login(const std::string& username, const std::string& password) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& u : users_) {
            if (u.getUsername() == username && u.getPasswordHash() == password) {
                std::string token = "sess_" + username + "_" + std::to_string(activeSessions_.size() + 100);
                activeSessions_[token] = u;
                return token;
            }
        }
        return std::nullopt;
    }

    void logout(const std::string& token) {
        std::lock_guard<std::mutex> lock(mutex_);
        activeSessions_.erase(token);
    }

    std::optional<domain::UserAccount> getUserByToken(const std::string& token) {
        std::lock_guard<std::mutex> lock(mutex_);
        auto it = activeSessions_.find(token);
        if (it != activeSessions_.end()) {
            return it->second;
        }
        return std::nullopt;
    }

    [[nodiscard]] domain::UserAccount getDefaultUser(domain::UserRole role) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& u : users_) {
            if (u.getRole() == role) return u;
        }
        return users_.front();
    }

private:
    void seedUsers() {
        users_.emplace_back("u1", "admin", "System Administrator", "admin@iist.edu",
                            domain::UserRole::ADMIN, "admin123", "");
        users_.emplace_back("u2", "librarian", "Chief Librarian (Dr. Meera Sen)", "librarian@iist.edu",
                            domain::UserRole::LIBRARIAN, "lib123", "");
        users_.emplace_back("u3", "student", "Aarav Sharma (Student)", "aarav.sharma@iist.edu",
                            domain::UserRole::MEMBER, "student123", "m1");
    }
};

} // namespace librarypro::services

