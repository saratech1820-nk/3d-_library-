#pragma once

#include <string>

namespace librarypro::domain {

enum class ReservationStatus {
    QUEUED,
    HOLD_READY,
    FULFILLED,
    CANCELLED,
    EXPIRED
};

[[nodiscard]] inline std::string reservationStatusToString(ReservationStatus s) {
    switch (s) {
        case ReservationStatus::QUEUED: return "QUEUED";
        case ReservationStatus::HOLD_READY: return "HOLD_READY";
        case ReservationStatus::FULFILLED: return "FULFILLED";
        case ReservationStatus::CANCELLED: return "CANCELLED";
        case ReservationStatus::EXPIRED: return "EXPIRED";
    }
    return "QUEUED";
}

[[nodiscard]] inline ReservationStatus stringToReservationStatus(const std::string& str) {
    if (str == "HOLD_READY") return ReservationStatus::HOLD_READY;
    if (str == "FULFILLED") return ReservationStatus::FULFILLED;
    if (str == "CANCELLED") return ReservationStatus::CANCELLED;
    if (str == "EXPIRED") return ReservationStatus::EXPIRED;
    return ReservationStatus::QUEUED;
}

class Reservation {
private:
    std::string id_;
    std::string bookId_;
    std::string bookTitle_;
    std::string memberId_;
    std::string memberName_;
    std::string memberBarcode_;
    std::string queueDate_;
    ReservationStatus status_{ReservationStatus::QUEUED};
    std::string allocatedCopyId_;
    std::string holdExpiresAt_;

public:
    Reservation() = default;

    Reservation(std::string id, std::string bookId, std::string bookTitle,
                std::string memberId, std::string memberName, std::string memberBarcode,
                std::string queueDate, ReservationStatus status = ReservationStatus::QUEUED,
                std::string allocatedCopyId = "", std::string holdExpiresAt = "")
        : id_(std::move(id)), bookId_(std::move(bookId)),
          bookTitle_(std::move(bookTitle)), memberId_(std::move(memberId)),
          memberName_(std::move(memberName)), memberBarcode_(std::move(memberBarcode)),
          queueDate_(std::move(queueDate)), status_(status),
          allocatedCopyId_(std::move(allocatedCopyId)),
          holdExpiresAt_(std::move(holdExpiresAt)) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getBookId() const noexcept { return bookId_; }
    [[nodiscard]] const std::string& getBookTitle() const noexcept { return bookTitle_; }
    [[nodiscard]] const std::string& getMemberId() const noexcept { return memberId_; }
    [[nodiscard]] const std::string& getMemberName() const noexcept { return memberName_; }
    [[nodiscard]] const std::string& getMemberBarcode() const noexcept { return memberBarcode_; }
    [[nodiscard]] const std::string& getQueueDate() const noexcept { return queueDate_; }
    [[nodiscard]] ReservationStatus getStatus() const noexcept { return status_; }
    [[nodiscard]] const std::string& getAllocatedCopyId() const noexcept { return allocatedCopyId_; }
    [[nodiscard]] const std::string& getHoldExpiresAt() const noexcept { return holdExpiresAt_; }

    void allocateHold(std::string copyId, std::string expiresAt) noexcept {
        allocatedCopyId_ = std::move(copyId);
        holdExpiresAt_ = std::move(expiresAt);
        status_ = ReservationStatus::HOLD_READY;
    }

    void setStatus(ReservationStatus s) noexcept { status_ = s; }
};

} // namespace librarypro::domain

