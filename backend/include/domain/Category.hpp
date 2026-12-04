#pragma once

#include <string>
#include <utility>
#include "Exceptions.hpp"

namespace librarypro::domain {

class Category {
private:
    std::string id_;
    std::string code_;
    std::string name_;
    std::string description_;

public:
    Category(std::string id, std::string code, std::string name, std::string description = "")
        : id_(std::move(id)), code_(std::move(code)), name_(std::move(name)), description_(std::move(description)) {
        validateInvariants();
    }

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getCode() const noexcept { return code_; }
    [[nodiscard]] const std::string& getName() const noexcept { return name_; }
    [[nodiscard]] const std::string& getDescription() const noexcept { return description_; }

    void updateDetails(std::string name, std::string description) {
        name_ = std::move(name);
        description_ = std::move(description);
        validateInvariants();
    }

private:
    void validateInvariants() const {
        if (code_.empty()) {
            throw InvariantViolationException("Category code cannot be empty.");
        }
        if (name_.empty()) {
            throw InvariantViolationException("Category name cannot be empty.");
        }
    }
};

} // namespace librarypro::domain

