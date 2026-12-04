#pragma once

#include <string>
#include <vector>
#include <memory>
#include <algorithm>
#include <utility>
#include "Author.hpp"
#include "Category.hpp"
#include "BookCopy.hpp"
#include "Exceptions.hpp"

namespace librarypro::domain {

class Book {
private:
    std::string id_;
    std::string isbn_;
    std::string title_;
    std::string subtitle_;
    std::string edition_;
    std::string publisher_;
    int publicationYear_{2024};
    std::string description_;
    std::string coverImageUrl_;
    int pageCount_{100};
    std::string language_{"English"};

    std::vector<Author> authors_;
    std::vector<Category> categories_;
    std::vector<BookCopy> copies_;

public:
    Book(std::string id, std::string isbn, std::string title,
         std::string subtitle = "", std::string edition = "",
         std::string publisher = "", int publicationYear = 2024,
         std::string description = "", std::string coverImageUrl = "",
         int pageCount = 100, std::string language = "English")
        : id_(std::move(id)), isbn_(std::move(isbn)), title_(std::move(title)),
          subtitle_(std::move(subtitle)), edition_(std::move(edition)),
          publisher_(std::move(publisher)), publicationYear_(publicationYear),
          description_(std::move(description)), coverImageUrl_(std::move(coverImageUrl)),
          pageCount_(pageCount), language_(std::move(language)) {
        validateInvariants();
    }

    [[nodiscard]] const std::string& getId() const noexcept { return id_; }
    [[nodiscard]] const std::string& getIsbn() const noexcept { return isbn_; }
    [[nodiscard]] const std::string& getTitle() const noexcept { return title_; }
    [[nodiscard]] const std::string& getSubtitle() const noexcept { return subtitle_; }
    [[nodiscard]] const std::string& getEdition() const noexcept { return edition_; }
    [[nodiscard]] const std::string& getPublisher() const noexcept { return publisher_; }
    [[nodiscard]] int getPublicationYear() const noexcept { return publicationYear_; }
    [[nodiscard]] const std::string& getDescription() const noexcept { return description_; }
    [[nodiscard]] const std::string& getCoverImageUrl() const noexcept { return coverImageUrl_; }
    [[nodiscard]] int getPageCount() const noexcept { return pageCount_; }
    [[nodiscard]] const std::string& getLanguage() const noexcept { return language_; }

    [[nodiscard]] const std::vector<Author>& getAuthors() const noexcept { return authors_; }
    [[nodiscard]] const std::vector<Category>& getCategories() const noexcept { return categories_; }
    [[nodiscard]] const std::vector<BookCopy>& getCopies() const noexcept { return copies_; }

    void addAuthor(Author author) {
        authors_.push_back(std::move(author));
    }

    void addCategory(Category category) {
        categories_.push_back(std::move(category));
    }

    void addCopy(BookCopy copy) {
        if (copy.getBookId() != id_ && !copy.getBookId().empty()) {
            throw InvariantViolationException("Copy bookId does not match book id.");
        }
        copies_.push_back(std::move(copy));
    }

    void setCopies(std::vector<BookCopy> copies) {
        copies_ = std::move(copies);
    }

    [[nodiscard]] size_t getTotalCopies() const noexcept {
        return copies_.size();
    }

    [[nodiscard]] size_t getAvailableCopies() const noexcept {
        return std::count_if(copies_.begin(), copies_.end(), [](const BookCopy& c) {
            return c.isAvailable();
        });
    }

    [[nodiscard]] std::string getPrimaryShelf() const noexcept {
        for (const auto& copy : copies_) {
            if (copy.isAvailable() && copy.getShelfPosition().has_value()) {
                return copy.getShelfPosition()->getShelfCode();
            }
        }
        return "TBD";
    }

    [[nodiscard]] std::string getPrimaryShelfPositionCode() const noexcept {
        for (const auto& copy : copies_) {
            if (copy.isAvailable() && copy.getShelfPosition().has_value()) {
                return copy.getShelfPosition()->getPositionCode();
            }
        }
        return "TBD";
    }

    [[nodiscard]] std::string getAuthorNames() const {
        if (authors_.empty()) return "Unknown Author";
        std::string result;
        for (size_t i = 0; i < authors_.size(); ++i) {
            if (i > 0) result += ", ";
            result += authors_[i].getName();
        }
        return result;
    }

    [[nodiscard]] std::string getCategoryCodes() const {
        if (categories_.empty()) return "GENERAL";
        std::string result;
        for (size_t i = 0; i < categories_.size(); ++i) {
            if (i > 0) result += ", ";
            result += categories_[i].getCode();
        }
        return result;
    }

private:
    void validateInvariants() const {
        if (isbn_.empty() || isbn_.length() < 9) {
            throw InvalidISBNException(isbn_);
        }
        if (title_.empty()) {
            throw InvariantViolationException("Book title cannot be empty.");
        }
        if (pageCount_ <= 0) {
            throw InvariantViolationException("Page count must be greater than zero.");
        }
    }
};

} // namespace librarypro::domain

