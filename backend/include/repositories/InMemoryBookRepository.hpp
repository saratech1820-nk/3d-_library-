#pragma once

#include <vector>
#include <unordered_map>
#include <algorithm>
#include <mutex>
#include "IBookRepository.hpp"
#include "ICategoryRepository.hpp"

namespace librarypro::repositories {

class InMemoryCategoryRepository : public ICategoryRepository {
private:
    std::vector<domain::Category> categories_;
    mutable std::mutex mutex_;

public:
    InMemoryCategoryRepository() {
        categories_.emplace_back("c0000001-0000-0000-0000-000000000001", "CS", "Computer Science & AI", "Algorithms, Systems, Artificial Intelligence, and Software Engineering");
        categories_.emplace_back("c0000001-0000-0000-0000-000000000002", "ME", "Mechanical Engineering", "Thermodynamics, Fluid Mechanics, Robotics, and Materials");
        categories_.emplace_back("c0000001-0000-0000-0000-000000000003", "MA", "Mathematics", "Linear Algebra, Probability, Calculus, and Discrete Mathematics");
        categories_.emplace_back("c0000001-0000-0000-0000-000000000004", "RF", "Reference Collection", "Encyclopedias, Standards, Handbooks, and Rare Manuscripts");
    }

    std::vector<domain::Category> findAll() override {
        std::lock_guard<std::mutex> lock(mutex_);
        return categories_;
    }

    std::optional<domain::Category> findByCode(const std::string& code) override {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& c : categories_) {
            if (c.getCode() == code) return c;
        }
        return std::nullopt;
    }
};

class InMemoryBookRepository : public IBookRepository {
private:
    std::vector<domain::Book> books_;
    mutable std::mutex mutex_;

public:
    InMemoryBookRepository() {
        seedDefaultData();
    }

    std::vector<domain::Book> findAll(const std::string& query = "",
                                      const std::string& categoryCode = "",
                                      size_t limit = 50,
                                      size_t offset = 0) override {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<domain::Book> filtered;

        for (const auto& b : books_) {
            bool matchesQuery = query.empty() ||
                (b.getTitle().find(query) != std::string::npos) ||
                (b.getIsbn().find(query) != std::string::npos) ||
                (b.getAuthorNames().find(query) != std::string::npos);

            bool matchesCategory = categoryCode.empty() || (categoryCode == "ALL");
            if (!matchesCategory) {
                for (const auto& cat : b.getCategories()) {
                    if (cat.getCode() == categoryCode) {
                        matchesCategory = true;
                        break;
                    }
                }
            }

            if (matchesQuery && matchesCategory) {
                filtered.push_back(b);
            }
        }

        if (offset >= filtered.size()) return {};

        size_t endIdx = std::min(offset + limit, filtered.size());
        return std::vector<domain::Book>(filtered.begin() + offset, filtered.begin() + endIdx);
    }

    std::optional<domain::Book> findById(const std::string& id) override {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& b : books_) {
            if (b.getId() == id) return b;
        }
        return std::nullopt;
    }

    std::optional<domain::Book> findByISBN(const std::string& isbn) override {
        std::lock_guard<std::mutex> lock(mutex_);
        for (const auto& b : books_) {
            if (b.getIsbn() == isbn) return b;
        }
        return std::nullopt;
    }

    void save(const domain::Book& book) override {
        std::lock_guard<std::mutex> lock(mutex_);
        for (auto& b : books_) {
            if (b.getId() == book.getId()) {
                b = book;
                return;
            }
        }
        books_.push_back(book);
    }

    size_t count(const std::string& query = "",
                 const std::string& categoryCode = "") override {
        std::lock_guard<std::mutex> lock(mutex_);
        size_t cnt = 0;
        for (const auto& b : books_) {
            bool matchesQuery = query.empty() ||
                (b.getTitle().find(query) != std::string::npos) ||
                (b.getIsbn().find(query) != std::string::npos) ||
                (b.getAuthorNames().find(query) != std::string::npos);

            bool matchesCategory = categoryCode.empty() || (categoryCode == "ALL");
            if (!matchesCategory) {
                for (const auto& cat : b.getCategories()) {
                    if (cat.getCode() == categoryCode) {
                        matchesCategory = true;
                        break;
                    }
                }
            }

            if (matchesQuery && matchesCategory) {
                cnt++;
            }
        }
        return cnt;
    }

private:
    void seedDefaultData() {
        // Book 1
        domain::Book b1("b0000001-0000-0000-0000-000000000001", "978-0321563842",
                        "The C++ Programming Language", "Mastering C++11 and Modern C++ Architecture",
                        "4th Edition", "Addison-Wesley", 2023,
                        "The definitive reference and architectural guide to C++, written by the language creator. Covers modern object-oriented programming, RAII, STL, and type systems.",
                        "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&auto=format&fit=crop&q=80",
                        1376, "English");
        b1.addAuthor(domain::Author("a1", "Bjarne Stroustrup", "Creator of C++"));
        b1.addCategory(domain::Category("c1", "CS", "Computer Science & AI"));
        b1.addCopy(domain::BookCopy("bc1", b1.getId(), "LP-CS-000101", "ACC-2023-0101",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::NEW,
                                    domain::ShelfPosition("sp1", "CS-A04", 1, 1, "CS-A04-T1-S1", "Computer Science Wing", 1), 4999.00));
        b1.addCopy(domain::BookCopy("bc2", b1.getId(), "LP-CS-000102", "ACC-2023-0102",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::GOOD,
                                    domain::ShelfPosition("sp2", "CS-A04", 1, 2, "CS-A04-T1-S2", "Computer Science Wing", 1), 4999.00));
        books_.push_back(b1);

        // Book 2
        domain::Book b2("b0000001-0000-0000-0000-000000000002", "978-0262046305",
                        "Introduction to Algorithms", "Design, Analysis and Theoretical Foundations",
                        "4th Edition", "MIT Press", 2022,
                        "The world standard in algorithms and data structures. Comprehensive coverage of dynamic programming, graph algorithms, NP-completeness, and randomized methods.",
                        "https://images.unsplash.com/photo-1532012164546-f432f2e3777a?w=800&auto=format&fit=crop&q=80",
                        1312, "English");
        b2.addAuthor(domain::Author("a2", "Thomas H. Cormen", "Dartmouth Professor"));
        b2.addCategory(domain::Category("c1", "CS", "Computer Science & AI"));
        b2.addCopy(domain::BookCopy("bc3", b2.getId(), "LP-CS-000201", "ACC-2023-0201",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::GOOD,
                                    domain::ShelfPosition("sp3", "CS-A01", 2, 3, "CS-A01-T2-S3", "Computer Science Wing", 1), 3890.00));
        books_.push_back(b2);

        // Book 3
        domain::Book b3("b0000001-0000-0000-0000-000000000003", "978-0134610993",
                        "Artificial Intelligence: A Modern Approach", "Foundations of Intelligent Agents and Learning Systems",
                        "4th Edition", "Pearson", 2021,
                        "The premier textbook in artificial intelligence. Explores search, knowledge representation, deep probabilistic models, reinforcement learning, and ethics.",
                        "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&auto=format&fit=crop&q=80",
                        1136, "English");
        b3.addAuthor(domain::Author("a3", "Stuart Russell", "UC Berkeley Professor"));
        b3.addAuthor(domain::Author("a4", "Peter Norvig", "Google Director of Research"));
        b3.addCategory(domain::Category("c1", "CS", "Computer Science & AI"));
        b3.addCopy(domain::BookCopy("bc4", b3.getId(), "LP-CS-000301", "ACC-2023-0301",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::NEW,
                                    domain::ShelfPosition("sp4", "CS-A02", 1, 1, "CS-A02-T1-S1", "Computer Science Wing", 1), 5250.00));
        books_.push_back(b3);

        // Book 4
        domain::Book b4("b0000001-0000-0000-0000-000000000004", "978-0980232776",
                        "Linear Algebra and Learning from Data", "Deep Mathematical Foundations of Modern AI and Engineering",
                        "1st Edition", "Wellesley-Cambridge Press", 2022,
                        "A masterwork bridging linear algebra, multivariate calculus, optimization, and deep neural network mechanics with clarity and geometric intuition.",
                        "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&auto=format&fit=crop&q=80",
                        448, "English");
        b4.addAuthor(domain::Author("a5", "Gilbert Strang", "MIT Professor"));
        b4.addCategory(domain::Category("c3", "MA", "Mathematics"));
        b4.addCopy(domain::BookCopy("bc5", b4.getId(), "LP-MA-000401", "ACC-2023-0401",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::NEW,
                                    domain::ShelfPosition("sp5", "MA-C01", 2, 4, "MA-C01-T2-S4", "Mathematical Sciences Gallery", 1), 3450.00));
        books_.push_back(b4);

        // Book 5
        domain::Book b5("b0000001-0000-0000-0000-000000000005", "978-1119777144",
                        "Fundamentals of Heat and Mass Transfer", "Principles and Computational Engineering Applications",
                        "8th Edition", "Wiley", 2021,
                        "The benchmark text in mechanical thermal sciences. Emphasizes first principles, finite volume heat conduction, boundary layers, and radiation.",
                        "https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=800&auto=format&fit=crop&q=80",
                        1056, "English");
        b5.addAuthor(domain::Author("a6", "Frank P. Incropera", "ASME Fellow"));
        b5.addCategory(domain::Category("c2", "ME", "Mechanical Engineering"));
        b5.addCopy(domain::BookCopy("bc6", b5.getId(), "LP-ME-000501", "ACC-2023-0501",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::GOOD,
                                    domain::ShelfPosition("sp6", "ME-B01", 3, 2, "ME-B01-T3-S2", "Mechanical Engineering Wing", 1), 4100.00));
        books_.push_back(b5);

        // Book 6
        domain::Book b6("b0000001-0000-0000-0000-000000000006", "978-0321127426",
                        "Patterns of Enterprise Application Architecture", "Object-Oriented Design, Domain Logic, and Data Mapping",
                        "1st Edition", "Addison-Wesley", 2023,
                        "Essential reading for senior software architects. Deconstructs domain models, data mappers, unit of work, repository patterns, and session concurrency.",
                        "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80",
                        560, "English");
        b6.addAuthor(domain::Author("a7", "Martin Fowler", "ThoughtWorks Chief Scientist"));
        b6.addCategory(domain::Category("c1", "CS", "Computer Science & AI"));
        b6.addCopy(domain::BookCopy("bc7", b6.getId(), "LP-CS-000601", "ACC-2023-0601",
                                    domain::CopyStatus::AVAILABLE, domain::ItemCondition::GOOD,
                                    domain::ShelfPosition("sp7", "CS-A04", 2, 5, "CS-A04-T2-S5", "Computer Science Wing", 1), 3800.00));
        books_.push_back(b6);
    }
};

} // namespace librarypro::repositories

