#pragma once

#include <string>
#include <chrono>

namespace librarypro::domain {

enum class MemberCategory {
    UNDERGRADUATE,
    POSTGRADUATE,
    RESEARCH_SCHOLAR,
    FACULTY,
    STAFF
};

enum class MemberStatus {
    PENDING_APPROVAL,
    ACTIVE,
    SUSPENDED,
    EXPIRED
};

[[nodiscard]] inline std::string memberCategoryToString(MemberCategory cat) {
    switch (cat) {
        case MemberCategory::UNDERGRADUATE: return "UNDERGRADUATE";
        case MemberCategory::POSTGRADUATE: return "POSTGRADUATE";
        case MemberCategory::RESEARCH_SCHOLAR: return "RESEARCH_SCHOLAR";
        case MemberCategory::FACULTY: return "FACULTY";
        case MemberCategory::STAFF: return "STAFF";
    }
    return "UNDERGRADUATE";
}

[[nodiscard]] inline MemberCategory stringToMemberCategory(const std::string& str) {
    if (str == "POSTGRADUATE") return MemberCategory::POSTGRADUATE;
    if (str == "RESEARCH_SCHOLAR") return MemberCategory::RESEARCH_SCHOLAR;
    if (str == "FACULTY") return MemberCategory::FACULTY;
    if (str == "STAFF") return MemberCategory::STAFF;
    return MemberCategory::UNDERGRADUATE;
}

[[nodiscard]] inline std::string memberStatusToString(MemberStatus status) {
    switch (status) {
        case MemberStatus::PENDING_APPROVAL: return "PENDING_APPROVAL";
        case MemberStatus::ACTIVE: return "ACTIVE";
        case MemberStatus::SUSPENDED: return "SUSPENDED";
        case MemberStatus::EXPIRED: return "EXPIRED";
    }
    return "PENDING_APPROVAL";
}

[[nodiscard]] inline MemberStatus stringToMemberStatus(const std::string& str) {
    if (str == "ACTIVE") return MemberStatus::ACTIVE;
    if (str == "SUSPENDED") return MemberStatus::SUSPENDED;
    if (str == "EXPIRED") return MemberStatus::EXPIRED;
    return MemberStatus::PENDING_APPROVAL;
}

class Member {
private:
    std::string id_;
    std::string regNumber_;
    std::string barcode_;
    std::string fullName_;
    std::string email_;
    std::string department_;
    MemberCategory category_{MemberCategory::UNDERGRADUATE};
    MemberStatus status_{MemberStatus::PENDING_APPROVAL};
    std::string validUntil_;
    std::string createdByUserId_;
    std::string approvedByUserId_;
    int activeLoansCount_{0};
    int totalLoansHistorical_{0};

public:
    Member() = default;

    Member(std::string id, std::string regNumber, std::string barcode,
           std::string fullName, std::string email, std::string department,
           MemberCategory category, MemberStatus status, std::string validUntil,
           std::string createdByUserId = "", std::string approvedByUserId = "")
        : id_(std::move(id)), regNumber_(std::move(regNumber)),
          barcode_(std::move(barcode)), fullName_(std::move(fullName)),
          email_(std::move(email)), department_(std::move(department)),
          category_(category), status_(status), validUntil_(std::move(validUntil)),
          createdByUserId_(std::move(createdByUserId)),
          approvedByUserId_(std::move(approvedByUserId)) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getRegNumber() const noexcept { return regNumber_; }
    [[nodiscard]] const std::string& getBarcode() const noexcept { return barcode_; }
    [[nodiscard]] const std::string& getFullName() const noexcept { return fullName_; }
    [[nodiscard]] const std::string& getEmail() const noexcept { return email_; }
    [[nodiscard]] const std::string& getDepartment() const noexcept { return department_; }
    [[nodiscard]] MemberCategory getCategory() const noexcept { return category_; }
    [[nodiscard]] MemberStatus getStatus() const noexcept { return status_; }
    [[nodiscard]] const std::string& getValidUntil() const noexcept { return validUntil_; }
    [[nodiscard]] const std::string& getCreatedByUserId() const noexcept { return createdByUserId_; }
    [[nodiscard]] const std::string& getApprovedByUserId() const noexcept { return approvedByUserId_; }
    [[nodiscard]] int getActiveLoansCount() const noexcept { return activeLoansCount_; }
    [[nodiscard]] int getTotalLoansHistorical() const noexcept { return totalLoansHistorical_; }

    void setStatus(MemberStatus status) noexcept { status_ = status; }
    void setApprovedByUserId(std::string approverId) noexcept { approvedByUserId_ = std::move(approverId); }
    void setValidUntil(std::string validUntil) noexcept { validUntil_ = std::move(validUntil); }
    void setActiveLoansCount(int c) noexcept { activeLoansCount_ = c; }
    void incrementActiveLoans() noexcept { activeLoansCount_++; totalLoansHistorical_++; }
    void decrementActiveLoans() noexcept { if (activeLoansCount_ > 0) activeLoansCount_--; }
};

} // namespace librarypro::domain

