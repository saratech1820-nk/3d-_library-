#pragma once

#include <string>

namespace librarypro::domain {

enum class InspectionStatus {
    UNDER_REVIEW,
    REPAIRED_AVAILABLE,
    WRITTEN_OFF
};

[[nodiscard]] inline std::string inspectionStatusToString(InspectionStatus s) {
    switch (s) {
        case InspectionStatus::UNDER_REVIEW: return "UNDER_REVIEW";
        case InspectionStatus::REPAIRED_AVAILABLE: return "REPAIRED_AVAILABLE";
        case InspectionStatus::WRITTEN_OFF: return "WRITTEN_OFF";
    }
    return "UNDER_REVIEW";
}

class InspectionCase {
private:
    std::string id_;
    std::string copyId_;
    std::string copyBarcode_;
    std::string bookTitle_;
    std::string issueCondition_;
    std::string notes_;
    std::string reportedDate_;
    InspectionStatus status_{InspectionStatus::UNDER_REVIEW};
    std::string resolvedBy_;
    std::string resolutionNotes_;

public:
    InspectionCase() = default;

    InspectionCase(std::string id, std::string copyId, std::string copyBarcode,
                   std::string bookTitle, std::string issueCondition,
                   std::string notes, std::string reportedDate,
                   InspectionStatus status = InspectionStatus::UNDER_REVIEW)
        : id_(std::move(id)), copyId_(std::move(copyId)),
          copyBarcode_(std::move(copyBarcode)), bookTitle_(std::move(bookTitle)),
          issueCondition_(std::move(issueCondition)), notes_(std::move(notes)),
          reportedDate_(std::move(reportedDate)), status_(status) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getCopyId() const noexcept { return copyId_; }
    [[nodiscard]] const std::string& getCopyBarcode() const noexcept { return copyBarcode_; }
    [[nodiscard]] const std::string& getBookTitle() const noexcept { return bookTitle_; }
    [[nodiscard]] const std::string& getIssueCondition() const noexcept { return issueCondition_; }
    [[nodiscard]] const std::string& getNotes() const noexcept { return notes_; }
    [[nodiscard]] const std::string& getReportedDate() const noexcept { return reportedDate_; }
    [[nodiscard]] InspectionStatus getStatus() const noexcept { return status_; }
    [[nodiscard]] const std::string& getResolvedBy() const noexcept { return resolvedBy_; }
    [[nodiscard]] const std::string& getResolutionNotes() const noexcept { return resolutionNotes_; }

    void resolve(InspectionStatus st, std::string staff, std::string resNotes) noexcept {
        status_ = st;
        resolvedBy_ = std::move(staff);
        resolutionNotes_ = std::move(resNotes);
    }
};

} // namespace librarypro::domain

