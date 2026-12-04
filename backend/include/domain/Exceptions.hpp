#pragma once

#include <stdexcept>
#include <string>

namespace librarypro::domain {

class DomainException : public std::runtime_error {
public:
    explicit DomainException(const std::string& message) : std::runtime_error(message) {}
};

class InvalidISBNException : public DomainException {
public:
    explicit InvalidISBNException(const std::string& isbn)
        : DomainException("Invalid ISBN format or checksum: " + isbn) {}
};

class InvalidBarcodeException : public DomainException {
public:
    explicit InvalidBarcodeException(const std::string& barcode)
        : DomainException("Invalid physical barcode format: " + barcode) {}
};

class EntityNotFoundException : public DomainException {
public:
    explicit EntityNotFoundException(const std::string& entityType, const std::string& id)
        : DomainException(entityType + " with ID '" + id + "' was not found.") {}
};

class InvariantViolationException : public DomainException {
public:
    explicit InvariantViolationException(const std::string& message)
        : DomainException("Class invariant violation: " + message) {}
};

class DomainValidationException : public DomainException {
public:
    explicit DomainValidationException(const std::string& message)
        : DomainException(message) {}
};

} // namespace librarypro::domain

