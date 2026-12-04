#pragma once

#include <string>

namespace librarypro::domain {

enum class UserRole {
    ADMIN,
    LIBRARIAN,
    MEMBER
};

[[nodiscard]] inline std::string userRoleToString(UserRole role) {
    switch (role) {
        case UserRole::ADMIN: return "ADMIN";
        case UserRole::LIBRARIAN: return "LIBRARIAN";
        case UserRole::MEMBER: return "MEMBER";
    }
    return "MEMBER";
}

[[nodiscard]] inline UserRole stringToUserRole(const std::string& str) {
    if (str == "ADMIN") return UserRole::ADMIN;
    if (str == "LIBRARIAN") return UserRole::LIBRARIAN;
    return UserRole::MEMBER;
}

class UserAccount {
private:
    std::string id_;
    std::string username_;
    std::string fullName_;
    std::string email_;
    UserRole role_{UserRole::MEMBER};
    std::string passwordHash_;
    std::string memberId_;

public:
    UserAccount() = default;

    UserAccount(std::string id, std::string username, std::string fullName,
                std::string email, UserRole role, std::string passwordHash,
                std::string memberId = "")
        : id_(std::move(id)), username_(std::move(username)),
          fullName_(std::move(fullName)), email_(std::move(email)),
          role_(role), passwordHash_(std::move(passwordHash)),
          memberId_(std::move(memberId)) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getUsername() const noexcept { return username_; }
    [[nodiscard]] const std::string& getFullName() const noexcept { return fullName_; }
    [[nodiscard]] const std::string& getEmail() const noexcept { return email_; }
    [[nodiscard]] UserRole getRole() const noexcept { return role_; }
    [[nodiscard]] const std::string& getPasswordHash() const noexcept { return passwordHash_; }
    [[nodiscard]] const std::string& getMemberId() const noexcept { return memberId_; }
};

} // namespace librarypro::domain
