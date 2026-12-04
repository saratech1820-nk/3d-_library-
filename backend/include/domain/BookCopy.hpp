#pragma once

#include <string>
#include <optional>
#include <utility>
#include "ShelfPosition.hpp"
#include "Exceptions.hpp"

namespace librarypro::domain {

enum class CopyStatus {
    AVAILABLE,
    LOANED,
    RESERVED,
    INSPECTION,
    LOST
};

enum class ItemCondition {
    NEW,
    GOOD,
    FAIR,
    DAMAGED
};

[[nodiscard]] inline std::string copyStatusToString(CopyStatus status) {
    switch (status) {
        case CopyStatus::AVAILABLE: return "AVAILABLE";
        case CopyStatus::LOANED: return "LOANED";
        case CopyStatus::RESERVED: return "RESERVED";
        case CopyStatus::INSPECTION: return "INSPECTION";
        case CopyStatus::LOST: return "LOST";
    }
    return "UNKNOWN";
}

[[nodiscard]] inline CopyStatus stringToCopyStatus(const std::string& str) {
    if (str == "AVAILABLE") return CopyStatus::AVAILABLE;
    if (str == "LOANED") return CopyStatus::LOANED;
    if (str == "RESERVED") return CopyStatus::RESERVED;
    if (str == "INSPECTION") return CopyStatus::INSPECTION;
    if (str == "LOST") return CopyStatus::LOST;
    return CopyStatus::AVAILABLE;
}

[[nodiscard]] inline std::string itemConditionToString(ItemCondition condition) {
    switch (condition) {
        case ItemCondition::NEW: return "NEW";
        case ItemCondition::GOOD: return "GOOD";
        case ItemCondition::FAIR: return "FAIR";
        case ItemCondition::DAMAGED: return "DAMAGED";
    }
    return "GOOD";
}

class BookCopy {
private:
    std::string id_;
    std::string bookId_;
    std::string barcode_;
    std::string accessionNumber_;
    CopyStatus status_{CopyStatus::AVAILABLE};
    ItemCondition condition_{ItemCondition::GOOD};
    std::optional<ShelfPosition> shelfPosition_;
    double price_{0.0};
    std::string acquisitionDate_;

public:
    BookCopy(std::string id, std::string bookId, std::string barcode,
             std::string accessionNumber, CopyStatus status, ItemCondition condition,
             std::optional<ShelfPosition> shelfPosition = std::nullopt,
             double price = 0.0, std::string acquisitionDate = "")
        : id_(std::move(id)), bookId_(std::move(bookId)),
          barcode_(std::move(barcode)), accessionNumber_(std::move(accessionNumber)),
          status_(status), condition_(condition),
          shelfPosition_(std::move(shelfPosition)),
          price_(price), acquisitionDate_(std::move(acquisitionDate)) {
        validateInvariants();
    }

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getBookId() const noexcept { return bookId_; }
    [[nodiscard]] const std::string& getBarcode() const noexcept { return barcode_; }
    [[nodiscard]] const std::string& getAccessionNumber() const noexcept { return accessionNumber_; }
    [[nodiscard]] CopyStatus getStatus() const noexcept { return status_; }
    void setStatus(CopyStatus status) noexcept { status_ = status; }
    [[nodiscard]] ItemCondition getCondition() const noexcept { return condition_; }
    [[nodiscard]] const std::optional<ShelfPosition>& getShelfPosition() const noexcept { return shelfPosition_; }
    [[nodiscard]] double getPrice() const noexcept { return price_; }
    [[nodiscard]] const std::string& getAcquisitionDate() const noexcept { return acquisitionDate_; }

    [[nodiscard]] bool isAvailable() const noexcept {
        return status_ == CopyStatus::AVAILABLE;
    }

    void assignShelfPosition(const ShelfPosition& position) {
        if (status_ == CopyStatus::LOANED || status_ == CopyStatus::LOST) {
            throw InvariantViolationException("Cannot assign shelf position to loaned or lost book copy.");
        }
        shelfPosition_ = position;
    }

    void removeShelfPosition() noexcept {
        shelfPosition_ = std::nullopt;
    }

    void markLoaned() {
        if (status_ != CopyStatus::AVAILABLE && status_ != CopyStatus::RESERVED) {
            throw InvariantViolationException("Copy is not in an issueable state (current: " + copyStatusToString(status_) + ")");
        }
        status_ = CopyStatus::LOANED;
        removeShelfPosition(); // Issued copy is not physically present on shelf
    }

    void markReturned(ItemCondition conditionAfterReturn, std::optional<ShelfPosition> targetShelf = std::nullopt) {
        condition_ = conditionAfterReturn;
        if (condition_ == ItemCondition::DAMAGED) {
            status_ = CopyStatus::INSPECTION;
            shelfPosition_ = std::nullopt;
        } else {
            status_ = CopyStatus::AVAILABLE;
            shelfPosition_ = std::move(targetShelf);
        }
    }

    void markReserved() {
        if (status_ != CopyStatus::AVAILABLE) {
            throw InvariantViolationException("Only available copies can be placed on hold.");
        }
        status_ = CopyStatus::RESERVED;
    }

private:
    void validateInvariants() const {
        if (barcode_.empty()) {
            throw InvalidBarcodeException("Barcode cannot be empty.");
        }
        if (accessionNumber_.empty()) {
            throw InvariantViolationException("Accession number cannot be empty.");
        }
        if (price_ < 0.0) {
            throw InvariantViolationException("Price cannot be negative.");
        }
    }
};

} // namespace librarypro::domain

