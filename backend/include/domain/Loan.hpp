#pragma once

#include <string>
#include <chrono>

namespace librarypro::domain {

enum class LoanStatus {
    ACTIVE,
    RETURNED,
    OVERDUE
};

[[nodiscard]] inline std::string loanStatusToString(LoanStatus s) {
    switch (s) {
        case LoanStatus::ACTIVE: return "ACTIVE";
        case LoanStatus::RETURNED: return "RETURNED";
        case LoanStatus::OVERDUE: return "OVERDUE";
    }
    return "ACTIVE";
}

[[nodiscard]] inline LoanStatus stringToLoanStatus(const std::string& str) {
    if (str == "RETURNED") return LoanStatus::RETURNED;
    if (str == "OVERDUE") return LoanStatus::OVERDUE;
    return LoanStatus::ACTIVE;
}

class Loan {
private:
    std::string id_;
    std::string loanNumber_;
    std::string memberId_;
    std::string memberName_;
    std::string memberBarcode_;
    std::string copyId_;
    std::string copyBarcode_;
    std::string bookId_;
    std::string bookTitle_;
    std::string issueDate_;
    std::string dueDate_;
    std::string returnDate_;
    int renewalCount_{0};
    LoanStatus status_{LoanStatus::ACTIVE};
    double fineAmount_{0.0};
    std::string conditionOnReturn_;

public:
    Loan() = default;

    Loan(std::string id, std::string loanNumber, std::string memberId,
         std::string memberName, std::string memberBarcode, std::string copyId,
         std::string copyBarcode, std::string bookId, std::string bookTitle,
         std::string issueDate, std::string dueDate, int renewalCount = 0,
         LoanStatus status = LoanStatus::ACTIVE, double fineAmount = 0.0)
        : id_(std::move(id)), loanNumber_(std::move(loanNumber)),
          memberId_(std::move(memberId)), memberName_(std::move(memberName)),
          memberBarcode_(std::move(memberBarcode)), copyId_(std::move(copyId)),
          copyBarcode_(std::move(copyBarcode)), bookId_(std::move(bookId)),
          bookTitle_(std::move(bookTitle)), issueDate_(std::move(issueDate)),
          dueDate_(std::move(dueDate)), renewalCount_(renewalCount),
          status_(status), fineAmount_(fineAmount) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getLoanNumber() const noexcept { return loanNumber_; }
    [[nodiscard]] const std::string& getMemberId() const noexcept { return memberId_; }
    [[nodiscard]] const std::string& getMemberName() const noexcept { return memberName_; }
    [[nodiscard]] const std::string& getMemberBarcode() const noexcept { return memberBarcode_; }
    [[nodiscard]] const std::string& getCopyId() const noexcept { return copyId_; }
    [[nodiscard]] const std::string& getCopyBarcode() const noexcept { return copyBarcode_; }
    [[nodiscard]] const std::string& getBookId() const noexcept { return bookId_; }
    [[nodiscard]] const std::string& getBookTitle() const noexcept { return bookTitle_; }
    [[nodiscard]] const std::string& getIssueDate() const noexcept { return issueDate_; }
    [[nodiscard]] const std::string& getDueDate() const noexcept { return dueDate_; }
    [[nodiscard]] const std::string& getReturnDate() const noexcept { return returnDate_; }
    [[nodiscard]] int getRenewalCount() const noexcept { return renewalCount_; }
    [[nodiscard]] LoanStatus getStatus() const noexcept { return status_; }
    [[nodiscard]] double getFineAmount() const noexcept { return fineAmount_; }
    [[nodiscard]] const std::string& getConditionOnReturn() const noexcept { return conditionOnReturn_; }

    void setDueDate(std::string newDue) noexcept { dueDate_ = std::move(newDue); }
    void setReturnDate(std::string ret) noexcept { returnDate_ = std::move(ret); }
    void incrementRenewal() noexcept { renewalCount_++; }
    void setStatus(LoanStatus st) noexcept { status_ = st; }
    void setFineAmount(double amt) noexcept { fineAmount_ = amt; }
    void setConditionOnReturn(std::string c) noexcept { conditionOnReturn_ = std::move(c); }
};

} // namespace librarypro::domain

