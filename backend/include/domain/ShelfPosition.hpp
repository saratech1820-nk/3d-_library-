#pragma once

#include <string>
#include <utility>

namespace librarypro::domain {

class ShelfPosition {
private:
    std::string id_;
    std::string shelfCode_;     // e.g. "CS-A01"
    int tierNumber_{1};          // e.g. 1..5
    int slotNumber_{1};          // e.g. 1..20
    std::string positionCode_;   // e.g. "CS-A01-T2-S4"
    std::string sectionName_;    // e.g. "Computer Science Wing"
    int floorNumber_{1};

public:
    ShelfPosition() = default;

    ShelfPosition(std::string id, std::string shelfCode, int tier, int slot,
                  std::string positionCode, std::string sectionName = "", int floor = 1)
        : id_(std::move(id)), shelfCode_(std::move(shelfCode)),
          tierNumber_(tier), slotNumber_(slot),
          positionCode_(std::move(positionCode)),
          sectionName_(std::move(sectionName)),
          floorNumber_(floor) {}

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getShelfCode() const noexcept { return shelfCode_; }
    [[nodiscard]] int getTierNumber() const noexcept { return tierNumber_; }
    [[nodiscard]] int getSlotNumber() const noexcept { return slotNumber_; }
    [[nodiscard]] const std::string& getPositionCode() const noexcept { return positionCode_; }
    [[nodiscard]] const std::string& getSectionName() const noexcept { return sectionName_; }
    [[nodiscard]] int getFloorNumber() const noexcept { return floorNumber_; }
};

} // namespace librarypro::domain

