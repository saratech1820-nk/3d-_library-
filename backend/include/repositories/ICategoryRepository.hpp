#pragma once

#include <string>
#include <vector>
#include <optional>
#include "../domain/Category.hpp"

namespace librarypro::repositories {

class ICategoryRepository {
public:
    virtual ~ICategoryRepository() = default;

    virtual std::vector<domain::Category> findAll() = 0;

    virtual std::optional<domain::Category> findByCode(const std::string& code) = 0;
};

} // namespace librarypro::repositories

