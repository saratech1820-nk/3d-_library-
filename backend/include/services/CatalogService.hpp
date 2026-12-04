#pragma once

#include <memory>
#include <string>
#include <vector>
#include <optional>
#include "../repositories/IBookRepository.hpp"
#include "../repositories/ICategoryRepository.hpp"
#include "../domain/Book.hpp"

namespace librarypro::services {

struct CatalogSearchResult {
    std::vector<domain::Book> books;
    size_t totalCount{0};
    size_t page{1};
    size_t pageSize{50};
};

class CatalogService {
private:
    std::shared_ptr<repositories::IBookRepository> bookRepository_;
    std::shared_ptr<repositories::ICategoryRepository> categoryRepository_;

public:
    CatalogService(std::shared_ptr<repositories::IBookRepository> bookRepo,
                   std::shared_ptr<repositories::ICategoryRepository> catRepo)
        : bookRepository_(std::move(bookRepo)), categoryRepository_(std::move(catRepo)) {
        if (!bookRepository_) {
            throw domain::InvariantViolationException("CatalogService requires a valid IBookRepository");
        }
    }

    [[nodiscard]] CatalogSearchResult searchBooks(const std::string& query = "",
                                                  const std::string& categoryCode = "",
                                                  size_t page = 1,
                                                  size_t pageSize = 50) const {
        size_t offset = (page > 0 ? (page - 1) * pageSize : 0);
        auto books = bookRepository_->findAll(query, categoryCode, pageSize, offset);
        size_t total = bookRepository_->count(query, categoryCode);
        return CatalogSearchResult{std::move(books), total, page, pageSize};
    }

    [[nodiscard]] std::optional<domain::Book> getBookById(const std::string& id) const {
        return bookRepository_->findById(id);
    }

    [[nodiscard]] std::optional<domain::Book> getBookByISBN(const std::string& isbn) const {
        return bookRepository_->findByISBN(isbn);
    }

    [[nodiscard]] std::vector<domain::Category> getAllCategories() const {
        if (categoryRepository_) {
            return categoryRepository_->findAll();
        }
        return {};
    }

    [[nodiscard]] std::optional<domain::Book> getBookByCopyBarcode(const std::string& barcode) const {
        auto all = bookRepository_->findAll("", "", 500, 0);
        for (const auto& b : all) {
            for (const auto& cp : b.getCopies()) {
                if (cp.getBarcode() == barcode) {
                    return b;
                }
            }
        }
        return std::nullopt;
    }

    void updateCopyStatus(const std::string& barcode, domain::CopyStatus newStatus) {
        auto all = bookRepository_->findAll("", "", 500, 0);
        for (auto& b : all) {
            bool found = false;
            auto copies = b.getCopies();
            for (auto& cp : copies) {
                if (cp.getBarcode() == barcode) {
                    cp.setStatus(newStatus);
                    found = true;
                    break;
                }
            }
            if (found) {
                b.setCopies(copies);
                bookRepository_->save(b);
                return;
            }
        }
    }

    void addBook(const domain::Book& book) {
        bookRepository_->save(book);
    }
};

} // namespace librarypro::services

