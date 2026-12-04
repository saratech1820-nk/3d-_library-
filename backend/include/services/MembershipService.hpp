#pragma once

#include <vector>
#include <string>
#include <memory>
#include <optional>
#include <mutex>
#include "../domain/Member.hpp"
#include "../domain/Exceptions.hpp"

namespace librarypro::services {

class MembershipService {
private:
    std::vector<domain::Member> members_;
    mutable std::mutex mutex_;

public:
    MembershipService() {
        seedInitialMembers();
    }

    std::vector<domain::Member> getAllMembers(const std::string& query = "",
                                              const std::string& statusFilter = "") {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<domain::Member> result;
        for (const auto& m : members_) {
            bool matchesQuery = query.empty() ||
                (m.getFullName().find(query) != std::string::npos) ||
                (m.getBarcode().find(query) != std::string::npos) ||
                (m.getRegNumber().find(query) != std::string::npos) ||
                (m.getEmail().find(query) != std::string::npos);

            bool matchesStatus = statusFilter.empty() || (domain::memberStatusToString(m.getStatus()) == statusFilter);

            if (matchesQuery && matchesStatus) {
                result.push_back(m);
            }
        }
        return result;
    }

    std::optional<domain::Member> getMemberById(const std::string& id) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& m : members_) {
            if (m.getId() == id) return m;
        }
        return std::nullopt;
    }

    std::optional<domain::Member> getMemberByBarcode(const std::string& barcode) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& m : members_) {
            if (m.getBarcode() == barcode) return m;
        }
        return std::nullopt;
    }

    domain::Member registerMember(const std::string& regNum, const std::string& fullName,
                                  const std::string& email, const std::string& department,
                                  domain::MemberCategory category, const std::string& creatorStaffId) {
        std::lock_guard<std::mutex> lock(mutex_);

        // Ensure registration number and email uniqueness
        for (const auto& m : members_) {
            if (m.getRegNumber() == regNum) {
                throw domain::DomainValidationException("Registration number '" + regNum + "' already registered.");
            }
            if (m.getEmail() == email) {
                throw domain::DomainValidationException("Email address '" + email + "' already registered.");
            }
        }

        std::string newId = "m0000001-" + std::to_string(members_.size() + 1);
        std::string barcode = "MEM-" + regNum;
        std::string validUntil = "2027-11-22";

        domain::Member newMember(newId, regNum, barcode, fullName, email,
                                 department, category, domain::MemberStatus::PENDING_APPROVAL,
                                 validUntil, creatorStaffId);
        members_.push_back(newMember);
        return newMember;
    }

    // CRITICAL BUSINESS RULE: Creator must NEVER approve their own registration!
    void approveMember(const std::string& memberId, const std::string& approverStaffId) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& m : members_) {
            if (m.getId() == memberId) {
                if (m.getStatus() != domain::MemberStatus::PENDING_APPROVAL) {
                    throw domain::DomainValidationException("Member is not in PENDING_APPROVAL status.");
                }
                if (!m.getCreatedByUserId().empty() && m.getCreatedByUserId() == approverStaffId) {
                    throw domain::DomainValidationException("INDEPENDENT APPROVAL RULE VIOLATION: The creator of a membership cannot approve their own registration. A different authorized staff member must approve.");
                }
                m.setStatus(domain::MemberStatus::ACTIVE);
                m.setApprovedByUserId(approverStaffId);
                return;
            }
        }
        throw domain::DomainValidationException("Member ID not found.");
    }

    void suspendMember(const std::string& memberId, const std::string& adminId) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& m : members_) {
            if (m.getId() == memberId) {
                m.setStatus(domain::MemberStatus::SUSPENDED);
                return;
            }
        }
        throw domain::DomainValidationException("Member ID not found.");
    }

    void renewMembership(const std::string& memberId, const std::string& staffId) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& m : members_) {
            if (m.getId() == memberId) {
                if (m.getStatus() == domain::MemberStatus::SUSPENDED) {
                    throw domain::DomainValidationException("Cannot renew a suspended membership.");
                }
                m.setStatus(domain::MemberStatus::ACTIVE);
                m.setValidUntil("2028-11-22");
                return;
            }
        }
        throw domain::DomainValidationException("Member ID not found.");
    }

    size_t getPendingApprovalCount() {
        std::lock_guard<std::mutex> lock(mutex_);
        size_t count = 0;
        for (const auto& m : members_) {
            if (m.getStatus() == domain::MemberStatus::PENDING_APPROVAL) count++;
        }
        return count;
    }

private:
    void seedInitialMembers() {
        members_.emplace_back("m1", "CS-2023-042", "MEM-CS-2023-042", "Aarav Sharma",
                             "aarav.sharma@iist.edu", "Computer Science & Engineering",
                             domain::MemberCategory::UNDERGRADUATE, domain::MemberStatus::ACTIVE,
                             "2027-08-31", "staff-librarian", "admin-root");
        members_.back().setActiveLoansCount(1);

        members_.emplace_back("m2", "ME-2022-019", "MEM-ME-2022-019", "Priya Venkatesh",
                             "priya.v@iist.edu", "Mechanical Engineering",
                             domain::MemberCategory::POSTGRADUATE, domain::MemberStatus::ACTIVE,
                             "2027-06-30", "staff-librarian", "admin-root");

        members_.emplace_back("m3", "MA-2021-005", "MEM-MA-2021-005", "Dr. Rajesh Kulkarni",
                             "r.kulkarni@iist.edu", "Mathematics & Computing",
                             domain::MemberCategory::FACULTY, domain::MemberStatus::ACTIVE,
                             "2028-12-31", "admin-root", "staff-librarian");

        members_.emplace_back("m4", "CS-2024-118", "MEM-CS-2024-118", "Sneha Nair",
                             "sneha.nair@iist.edu", "Computer Science & AI",
                             domain::MemberCategory::UNDERGRADUATE, domain::MemberStatus::PENDING_APPROVAL,
                             "2027-11-22", "staff-librarian", "");

        members_.emplace_back("m5", "RS-2023-009", "MEM-RS-2023-009", "Vikramaditya Rao",
                             "vikram.rao@iist.edu", "Thermal & Fluids Lab",
                             domain::MemberCategory::RESEARCH_SCHOLAR, domain::MemberStatus::ACTIVE,
                             "2027-09-30", "admin-root", "staff-librarian");
    }
};

} // namespace librarypro::services

