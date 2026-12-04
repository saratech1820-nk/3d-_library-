#pragma once

#include <vector>
#include <string>
#include <memory>
#include <optional>
#include <mutex>
#include "../domain/Reservation.hpp"
#include "../domain/Exceptions.hpp"
#include "MembershipService.hpp"
#include "CatalogService.hpp"

namespace librarypro::services {

class ReservationService {
private:
    std::vector<domain::Reservation> reservations_;
    std::shared_ptr<MembershipService> membershipService_;
    std::shared_ptr<CatalogService> catalogService_;
    mutable std::mutex mutex_;

public:
    ReservationService(std::shared_ptr<MembershipService> memberService,
                       std::shared_ptr<CatalogService> catService)
        : membershipService_(std::move(memberService)),
          catalogService_(std::move(catService)) {
        seedInitialReservations();
    }

    std::vector<domain::Reservation> getAllReservations() {
        std::lock_guard<std::mutex> lock(mutex_);
        return reservations_;
    }

    domain::Reservation createReservation(const std::string& memberBarcode, const std::string& bookId) {
        std::lock_guard<std::mutex> lock(mutex_);

        auto optMember = membershipService_->getMemberByBarcode(memberBarcode);
        if (!optMember.has_value()) {
            throw domain::DomainValidationException("Member barcode '" + memberBarcode + "' not found.");
        }
        auto member = optMember.value();
        if (member.getStatus() != domain::MemberStatus::ACTIVE) {
            throw domain::DomainValidationException("Only ACTIVE members can place reservations.");
        }

        // Active reservation limit: 3
        size_t activeCount = 0;
        for (const auto& r : reservations_) {
            if (r.getMemberBarcode() == memberBarcode &&
                (r.getStatus() == domain::ReservationStatus::QUEUED || r.getStatus() == domain::ReservationStatus::HOLD_READY)) {
                activeCount++;
            }
        }
        if (activeCount >= 3) {
            throw domain::DomainValidationException("Reservation limit reached: Maximum 3 active reservations allowed per member.");
        }

        auto optBook = catalogService_->getBookById(bookId);
        if (!optBook.has_value()) {
            throw domain::DomainValidationException("Book ID not found.");
        }
        auto book = optBook.value();

        std::string resId = "res-" + std::to_string(reservations_.size() + 1);
        std::string queueDate = "2026-11-22";

        domain::Reservation res(resId, book.getId(), book.getTitle(), member.getId(),
                                member.getFullName(), member.getBarcode(), queueDate);
        reservations_.push_back(res);
        return res;
    }

    void cancelReservation(const std::string& resId) {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& r : reservations_) {
            if (r.getId() == resId) {
                r.setStatus(domain::ReservationStatus::CANCELLED);
                return;
            }
        }
        throw domain::DomainValidationException("Reservation ID not found.");
    }

    size_t getActiveReservationCount() {
        std::lock_guard<std::mutex> lock(mutex_);
        size_t c = 0;
        for (const auto& r : reservations_) {
            if (r.getStatus() == domain::ReservationStatus::QUEUED || r.getStatus() == domain::ReservationStatus::HOLD_READY) {
                c++;
            }
        }
        return c;
    }

private:
    void seedInitialReservations() {
        reservations_.emplace_back("res-1", "b0000001-0000-0000-0000-000000000003",
                                  "Artificial Intelligence: A Modern Approach",
                                  "m3", "Dr. Rajesh Kulkarni", "MEM-MA-2021-005",
                                  "2026-11-20", domain::ReservationStatus::QUEUED);

        reservations_.emplace_back("res-2", "b0000001-0000-0000-0000-000000000002",
                                  "Introduction to Algorithms",
                                  "m5", "Vikramaditya Rao", "MEM-RS-2023-009",
                                  "2026-11-21", domain::ReservationStatus::HOLD_READY,
                                  "bc3", "2026-11-28");
    }
};

} // namespace librarypro::services

