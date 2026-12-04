#pragma once

#include <string>
#include <vector>
#include <optional>
#include <memory>
#include "../domain/Book.hpp"

namespace librarypro::repositories {

class IBookRepository {
public:
    virtual ~IBookRepository() = default;

    virtual std::vector<domain::Book> findAll(const std::string& query = "",
                                              const std::string& categoryCode = "",
                                              size_t limit = 50,
                                              size_t offset = 0) = 0;

    virtual std::optional<domain::Book> findById(const std::string& id) = 0;

    virtual std::optional<domain::Book> findByISBN(const std::string& isbn) = 0;

    virtual void save(const domain::Book& book) = 0;

    virtual size_t count(const std::string& query = "",
                         const std::string& categoryCode = "") = 0;
};

} // namespace librarypro::repositories

