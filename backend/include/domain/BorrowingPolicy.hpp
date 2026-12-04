#pragma once

#include <string>

namespace librarypro::domain {

class BorrowingPolicy {
private:
    int version_{1};
    int loanPeriodDays_{14};
    int maxActiveLoans_{3};
    double finePerDay_{5.0};
    int gracePeriodDays_{0};
    int maxRenewals_{1};
    int renewalExtensionDays_{7};
    int maxActiveReservations_{3};
    int reservationPickupHoldDays_{7};
    std::string collegeName_{"Imperial Institute of Science & Technology"};
    std::string collegeCode_{"IIST-CENTRAL"};

public:
    BorrowingPolicy() = default;

    BorrowingPolicy(int version, int loanPeriodDays, int maxActiveLoans,
                    double finePerDay, int gracePeriodDays, int maxRenewals,
                    int renewalExtensionDays, int maxActiveReservations,
                    int reservationPickupHoldDays, std::string collegeName,
                    std::string collegeCode)
        : version_(version), loanPeriodDays_(loanPeriodDays),
          maxActiveLoans_(maxActiveLoans), finePerDay_(finePerDay),
          gracePeriodDays_(gracePeriodDays), maxRenewals_(maxRenewals),
          renewalExtensionDays_(renewalExtensionDays),
          maxActiveReservations_(maxActiveReservations),
          reservationPickupHoldDays_(reservationPickupHoldDays),
          collegeName_(std::move(collegeName)),
          collegeCode_(std::move(collegeCode)) {}

    [[nodiscard]] int getVersion() const noexcept { return version_; }
    [[nodiscard]] int getLoanPeriodDays() const noexcept { return loanPeriodDays_; }
    [[nodiscard]] int getMaxActiveLoans() const noexcept { return maxActiveLoans_; }
    [[nodiscard]] double getFinePerDay() const noexcept { return finePerDay_; }
    [[nodiscard]] int getGracePeriodDays() const noexcept { return gracePeriodDays_; }
    [[nodiscard]] int getMaxRenewals() const noexcept { return maxRenewals_; }
    [[nodiscard]] int getRenewalExtensionDays() const noexcept { return renewalExtensionDays_; }
    [[nodiscard]] int getMaxActiveReservations() const noexcept { return maxActiveReservations_; }
    [[nodiscard]] int getReservationPickupHoldDays() const noexcept { return reservationPickupHoldDays_; }
    [[nodiscard]] const std::string& getCollegeName() const noexcept { return collegeName_; }
    [[nodiscard]] const std::string& getCollegeCode() const noexcept { return collegeCode_; }

    void setLoanPeriodDays(int d) noexcept { loanPeriodDays_ = d; }
    void setMaxActiveLoans(int m) noexcept { maxActiveLoans_ = m; }
    void setFinePerDay(double f) noexcept { finePerDay_ = f; }
    void setMaxRenewals(int r) noexcept { maxRenewals_ = r; }
    void setCollegeName(std::string name) noexcept { collegeName_ = std::move(name); }
    void setCollegeCode(std::string code) noexcept { collegeCode_ = std::move(code); }
    void incrementVersion() noexcept { version_++; }
};

} // namespace librarypro::domain

