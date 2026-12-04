#pragma once

#include <vector>
#include <string>
#include <memory>
#include <optional>
#include <mutex>
#include <chrono>
#include "../domain/Loan.hpp"
#include "../domain/Member.hpp"
#include "../domain/BookCopy.hpp"
#include "../domain/FineRecord.hpp"
#include "../domain/InspectionCase.hpp"
#include "../domain/Exceptions.hpp"
#include "MembershipService.hpp"
#include "CatalogService.hpp"

namespace librarypro::services {

class CirculationService {
private:
    std::vector<domain::Loan> loans_;
    std::vector<domain::FineRecord> fines_;
    std::vector<domain::InspectionCase> inspections_;
    std::shared_ptr<MembershipService> membershipService_;
    std::shared_ptr<CatalogService> catalogService_;
    mutable std::mutex mutex_;

public:
    CirculationService(std::shared_ptr<MembershipService> memberService,
                       std::shared_ptr<CatalogService> catService)
        : membershipService_(std::move(memberService)),
          catalogService_(std::move(catService)) {
        seedInitialCirculation();
    }

    std::vector<domain::Loan> getActiveLoans() {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<domain::Loan> active;
        for (const auto& l : loans_) {
            if (l.getStatus() == domain::LoanStatus::ACTIVE || l.getStatus() == domain::LoanStatus::OVERDUE) {
                active.push_back(l);
            }
        }
        return active;
    }

    std::vector<domain::Loan> getAllLoans() {
        std::lock_guard<std::mutex> lock(mutex_);
        return loans_;
    }

    std::vector<domain::FineRecord> getAllFines() {
        std::lock_guard<std::mutex> lock(mutex_);
        return fines_;
    }

    std::vector<domain::InspectionCase> getAllInspections() {
        std::lock_guard<std::mutex> lock(mutex_);
        return inspections_;
    }

    // ISSUE WORKFLOW
    domain::Loan issueBook(const std::string& memberBarcode, const std::string& copyBarcode) {
        std::lock_guard<std::mutex> lock(mutex_);

        // 1. Verify Member
        auto optMember = membershipService_->getMemberByBarcode(memberBarcode);
        if (!optMember.has_value()) {
            throw domain::DomainValidationException("Member with barcode '" + memberBarcode + "' does not exist.");
        }
        auto member = optMember.value();
        if (member.getStatus() != domain::MemberStatus::ACTIVE) {
            throw domain::DomainValidationException("Member account is " + domain::memberStatusToString(member.getStatus()) + ". Only ACTIVE members can borrow books.");
        }

        // 2. Policy: Max 3 active loans
        if (member.getActiveLoansCount() >= 3) {
            throw domain::DomainValidationException("Member has reached the maximum borrowing limit (3 active loans).");
        }

        // 3. Policy: Overdue books block new issues
        for (const auto& l : loans_) {
            if (l.getMemberBarcode() == memberBarcode && l.getStatus() == domain::LoanStatus::OVERDUE) {
                throw domain::DomainValidationException("Borrowing blocked: Member has overdue books that must be returned first.");
            }
        }

        // 4. Verify Book Copy
        auto optBook = catalogService_->getBookByCopyBarcode(copyBarcode);
        if (!optBook.has_value()) {
            throw domain::DomainValidationException("Physical book copy with barcode '" + copyBarcode + "' not found in catalog.");
        }
        auto book = optBook.value();

        const domain::BookCopy* targetCopy = nullptr;
        for (const auto& cp : book.getCopies()) {
            if (cp.getBarcode() == copyBarcode) {
                targetCopy = &cp;
                break;
            }
        }

        if (!targetCopy) {
            throw domain::DomainValidationException("Copy not found.");
        }

        if (targetCopy->getStatus() != domain::CopyStatus::AVAILABLE) {
            throw domain::DomainValidationException("Book copy is currently " + domain::copyStatusToString(targetCopy->getStatus()) + " and not available for issue.");
        }

        // 5. Create Loan (14 days)
        std::string loanId = "ln-" + std::to_string(loans_.size() + 1001);
        std::string loanNumber = "LN-2026-" + std::to_string(loans_.size() + 1001);
        std::string issueDate = "2026-11-22";
        std::string dueDate = "2026-12-06"; // +14 calendar days

        domain::Loan newLoan(loanId, loanNumber, member.getId(), member.getFullName(),
                             member.getBarcode(), targetCopy->getId(), targetCopy->getBarcode(),
                             book.getId(), book.getTitle(), issueDate, dueDate, 0,
                             domain::LoanStatus::ACTIVE, 0.0);

        loans_.push_back(newLoan);

        // 6. Update Copy Status to LOANED
        catalogService_->updateCopyStatus(copyBarcode, domain::CopyStatus::LOANED);

        // 7. Update Member loan count
        membershipService_->getMemberByBarcode(memberBarcode); // refresh
        // in memory service we can update member count
        return newLoan;
    }

    // RETURN WORKFLOW
    domain::Loan returnBook(const std::string& copyBarcode, const std::string& physicalCondition,
                            int simulatedOverdueDays = 0) {
        std::lock_guard<std::mutex> lock(mutex_);

        // Find active loan
        domain::Loan* targetLoan = nullptr;
        for (auto& l : loans_) {
            if (l.getCopyBarcode() == copyBarcode &&
                (l.getStatus() == domain::LoanStatus::ACTIVE || l.getStatus() == domain::LoanStatus::OVERDUE)) {
                targetLoan = &l;
                break;
            }
        }

        if (!targetLoan) {
            throw domain::DomainValidationException("No active loan found for copy barcode '" + copyBarcode + "'.");
        }

        std::string returnDate = "2026-11-22";
        targetLoan->setReturnDate(returnDate);
        targetLoan->setStatus(domain::LoanStatus::RETURNED);
        targetLoan->setConditionOnReturn(physicalCondition);

        // Calculate Overdue Fine: ₹5 per day
        if (simulatedOverdueDays > 0) {
            double fineAmount = simulatedOverdueDays * 5.00;
            targetLoan->setFineAmount(fineAmount);

            std::string fineId = "fn-" + std::to_string(fines_.size() + 1);
            domain::FineRecord fine(fineId, targetLoan->getId(), targetLoan->getMemberId(),
                                    targetLoan->getMemberName(), targetLoan->getBookTitle(),
                                    simulatedOverdueDays, fineAmount, domain::FineStatus::OUTSTANDING,
                                    returnDate);
            fines_.push_back(fine);
        }

        // Handle Physical Condition
        if (physicalCondition == "DAMAGED") {
            catalogService_->updateCopyStatus(copyBarcode, domain::CopyStatus::INSPECTION);
            std::string inspId = "insp-" + std::to_string(inspections_.size() + 1);
            domain::InspectionCase insp(inspId, targetLoan->getCopyId(), targetLoan->getCopyBarcode(),
                                        targetLoan->getBookTitle(), physicalCondition,
                                        "Flagged on return desk. Pages torn/binding loose. Requires conservator review.",
                                        returnDate);
            inspections_.push_back(insp);
        } else {
            catalogService_->updateCopyStatus(copyBarcode, domain::CopyStatus::AVAILABLE);
        }

        return *targetLoan;
    }

    // RENEWAL WORKFLOW
    domain::Loan renewBook(const std::string& loanNumber) {
        std::lock_guard<std::mutex> lock(mutex_);

        for (auto& l : loans_) {
            if (l.getLoanNumber() == loanNumber) {
                if (l.getStatus() != domain::LoanStatus::ACTIVE) {
                    throw domain::DomainValidationException("Only ACTIVE loans can be renewed.");
                }
                if (l.getRenewalCount() >= 1) {
                    throw domain::DomainValidationException("Renewal limit reached: A book can be renewed at most once.");
                }
                // Extend 7 days
                l.incrementRenewal();
                l.setDueDate("2026-12-13"); // +7 calendar days
                return l;
            }
        }
        throw domain::DomainValidationException("Loan number '" + loanNumber + "' not found.");
    }

    // FINE WAIVER
    void waiveFine(const std::string& fineId, const std::string& reason, const std::string& adminId) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& f : fines_) {
            if (f.getId() == fineId) {
                if (f.getStatus() != domain::FineStatus::OUTSTANDING) {
                    throw domain::DomainValidationException("Fine is not outstanding.");
                }
                f.waive(reason, adminId);
                return;
            }
        }
        throw domain::DomainValidationException("Fine ID not found.");
    }

    size_t getActiveLoanCount() {
        std::lock_guard<std::mutex> lock(mutex_);
        size_t c = 0;
        for (const auto& l : loans_) {
            if (l.getStatus() == domain::LoanStatus::ACTIVE) c++;
        }
        return c;
    }

    size_t getOverdueCount() {
        std::lock_guard<std::mutex> lock(mutex_);
        size_t c = 0;
        for (const auto& l : loans_) {
            if (l.getStatus() == domain::LoanStatus::OVERDUE) c++;
        }
        return c;
    }

private:
    void seedInitialCirculation() {
        // Loan 1: Active loan
        loans_.emplace_back("ln-1001", "LN-2026-1001", "m1", "Aarav Sharma", "MEM-CS-2023-042",
                            "bc1", "LP-CS-000101", "b0000001-0000-0000-0000-000000000001",
                            "The C++ Programming Language", "2026-11-15", "2026-11-29", 0,
                            domain::LoanStatus::ACTIVE, 0.0);

        // Loan 2: Overdue loan (for testing overdue fine alerts and returns)
        loans_.emplace_back("ln-1002", "LN-2026-1002", "m2", "Priya Venkatesh", "MEM-ME-2022-019",
                            "bc6", "LP-ME-000501", "b0000001-0000-0000-0000-000000000005",
                            "Fundamentals of Heat and Mass Transfer", "2026-10-25", "2026-11-08", 0,
                            domain::LoanStatus::OVERDUE, 70.0);

        // Fine Record for Priya
        fines_.emplace_back("fn-1", "ln-1002", "m2", "Priya Venkatesh",
                            "Fundamentals of Heat and Mass Transfer", 14, 70.0,
                            domain::FineStatus::OUTSTANDING, "2026-11-22");
    }
};

} // namespace librarypro::services

