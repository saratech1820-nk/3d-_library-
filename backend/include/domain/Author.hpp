#pragma once

#include <string>
#include <utility>
#include "Exceptions.hpp"

namespace librarypro::domain {

class Author {
private:
    std::string id_;
    std::string name_;
    std::string biography_;

public:
    Author(std::string id, std::string name, std::string biography = "")
        : id_(std::move(id)), name_(std::move(name)), biography_(std::move(biography)) {
        validateInvariants();
    }

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getName() const noexcept { return name_; }
    [[nodiscard]] const std::string& getBiography() const noexcept { return biography_; }

    void setBiography(std::string biography) noexcept {
        biography_ = std::move(biography);
    }

private:
    void validateInvariants() const {
        if (name_.empty()) {
            throw InvariantViolationException("Author name cannot be empty.");
        }
    }
};

} // namespace librarypro::domain

