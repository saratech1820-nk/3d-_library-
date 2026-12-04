#pragma once

#include <string>
#include <vector>
#include <optional>
#include "../domain/BookCopy.hpp"

namespace librarypro::repositories {

class IBookCopyRepository {
public:
    virtual ~IBookCopyRepository() = default;

    virtual std::vector<domain::BookCopy> findByBookId(const std::string& bookId) = 0;

    virtual std::optional<domain::BookCopy> findByBarcode(const std::string& barcode) = 0;

    virtual void save(const domain::BookCopy& copy) = 0;
};

} // namespace librarypro::repositories

