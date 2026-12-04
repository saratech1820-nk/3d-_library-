#pragma once

#include <string>

namespace librarypro::domain {

enum class FineStatus {
    OUTSTANDING,
    PAID,
    WAIVED
};

[[nodiscard]] inline std::string fineStatusToString(FineStatus s) {
    switch (s) {
        case FineStatus::OUTSTANDING: return "OUTSTANDING";
        case FineStatus::PAID: return "PAID";
        case FineStatus::WAIVED: return "WAIVED";
    }
    return "OUTSTANDING";
}

[[nodiscard]] inline FineStatus stringToFineStatus(const std::string& str) {
    if (str == "PAID") return FineStatus::PAID;
    if (str == "WAIVED") return FineStatus::WAIVED;
    return FineStatus::OUTSTANDING;
}

class FineRecord {
private:
    std::string id_;
    std::string loanId_;
    std::string memberId_;
    std::string memberName_;
    std::string bookTitle_;
    int overdueDays_{0};
    double amount_{0.0};
    FineStatus status_{FineStatus::OUTSTANDING};
    std::string createdAt_;
    std::string waiverReason_;
    std::string waivedByUserId_;

public:
    FineRecord() = default;

    FineRecord(std::string id, std::string loanId, std::string memberId,
               std::string memberName, std::string bookTitle, int overdueDays,
               double amount, FineStatus status = FineStatus::OUTSTANDING,
               std::string createdAt = "")
        : id_(std::move(id)), loanId_(std::move(loanId)),
          memberId_(std::move(memberId)), memberName_(std::move(memberName)),
          bookTitle_(std::move(bookTitle)), overdueDays_(overdueDays),
          amount_(amount), status_(status), createdAt_(std::move(createdAt)) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getLoanId() const noexcept { return loanId_; }
    [[nodiscard]] const std::string& getMemberId() const noexcept { return memberId_; }
    [[nodiscard]] const std::string& getMemberName() const noexcept { return memberName_; }
    [[nodiscard]] const std::string& getBookTitle() const noexcept { return bookTitle_; }
    [[nodiscard]] int getOverdueDays() const noexcept { return overdueDays_; }
    [[nodiscard]] double getAmount() const noexcept { return amount_; }
    [[nodiscard]] FineStatus getStatus() const noexcept { return status_; }
    [[nodiscard]] const std::string& getCreatedAt() const noexcept { return createdAt_; }
    [[nodiscard]] const std::string& getWaiverReason() const noexcept { return waiverReason_; }
    [[nodiscard]] const std::string& getWaivedByUserId() const noexcept { return waivedByUserId_; }

    void waive(std::string reason, std::string waivedBy) noexcept {
        status_ = FineStatus::WAIVED;
        waiverReason_ = std::move(reason);
        waivedByUserId_ = std::move(waivedBy);
    }

    void markPaid() noexcept {
        status_ = FineStatus::PAID;
    }
};

} // namespace librarypro::domain

