#pragma once

#include <string>
#include <vector>
#include <sstream>
#include <iomanip>
#include <stdexcept>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <openssl/crypto.h>

namespace librarypro::infra {

class Security {
public:
    static constexpr int PBKDF2_ITERATIONS = 100000;
    static constexpr int SALT_BYTES = 16;
    static constexpr int HASH_BYTES = 32;

    static std::string toHex(const unsigned char* data, size_t len) {
        std::ostringstream ss;
        ss << std::hex << std::setfill('0');
        for (size_t i = 0; i < len; ++i) {
            ss << std::setw(2) << static_cast<unsigned int>(data[i]);
        }
        return ss.str();
    }

    static std::vector<unsigned char> fromHex(const std::string& hex) {
        std::vector<unsigned char> out;
        if (hex.size() % 2 != 0) return out;
        out.reserve(hex.size() / 2);
        for (size_t i = 0; i < hex.size(); i += 2) {
            unsigned int byte = 0;
            std::istringstream iss(hex.substr(i, 2));
            iss >> std::hex >> byte;
            out.push_back(static_cast<unsigned char>(byte));
        }
        return out;
    }

    static std::string randomHex(size_t numBytes = 32) {
        std::vector<unsigned char> buf(numBytes);
        if (RAND_bytes(buf.data(), static_cast<int>(numBytes)) != 1) {
            throw std::runtime_error("CSPRNG failure generating random token");
        }
        return toHex(buf.data(), buf.size());
    }

    static std::string sha256Hex(const std::string& input) {
        unsigned char digest[EVP_MAX_MD_SIZE];
        unsigned int digestLen = 0;
        EVP_MD_CTX* ctx = EVP_MD_CTX_new();
        if (!ctx) throw std::runtime_error("EVP_MD_CTX_new failed");
        if (EVP_DigestInit_ex(ctx, EVP_sha256(), nullptr) != 1 ||
            EVP_DigestUpdate(ctx, input.data(), input.size()) != 1 ||
            EVP_DigestFinal_ex(ctx, digest, &digestLen) != 1) {
            EVP_MD_CTX_free(ctx);
            throw std::runtime_error("SHA-256 computation failed");
        }
        EVP_MD_CTX_free(ctx);
        return toHex(digest, digestLen);
    }

    static std::string hashPassword(const std::string& password) {
        unsigned char salt[SALT_BYTES];
        if (RAND_bytes(salt, SALT_BYTES) != 1) {
            throw std::runtime_error("CSPRNG failure generating salt");
        }
        unsigned char derived[HASH_BYTES];
        if (PKCS5_PBKDF2_HMAC(password.data(), static_cast<int>(password.size()),
                              salt, SALT_BYTES, PBKDF2_ITERATIONS,
                              EVP_sha256(), HASH_BYTES, derived) != 1) {
            throw std::runtime_error("PBKDF2-SHA256 hashing failed");
        }
        return "pbkdf2_sha256$" + std::to_string(PBKDF2_ITERATIONS) + "$" +
               toHex(salt, SALT_BYTES) + "$" + toHex(derived, HASH_BYTES);
    }

    static bool verifyPassword(const std::string& password, const std::string& storedHash) {
        std::istringstream ss(storedHash);
        std::string algo, iterStr, saltHex, hashHex;
        if (!std::getline(ss, algo, '$') ||
            !std::getline(ss, iterStr, '$') ||
            !std::getline(ss, saltHex, '$') ||
            !std::getline(ss, hashHex, '$')) {
            return false;
        }
        if (algo != "pbkdf2_sha256") return false;
        int iters = 0;
        try { iters = std::stoi(iterStr); } catch (...) { return false; }
        auto salt = fromHex(saltHex);
        auto expected = fromHex(hashHex);
        if (salt.empty() || expected.size() != HASH_BYTES || iters < 1000) return false;

        unsigned char derived[HASH_BYTES];
        if (PKCS5_PBKDF2_HMAC(password.data(), static_cast<int>(password.size()),
                              salt.data(), static_cast<int>(salt.size()),
                              iters, EVP_sha256(), HASH_BYTES, derived) != 1) {
            return false;
        }
        return CRYPTO_memcmp(derived, expected.data(), HASH_BYTES) == 0;
    }

    static std::string generateTempPassword() {
        static constexpr const char* kChars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#";
        unsigned char rnd[12];
        if (RAND_bytes(rnd, sizeof(rnd)) != 1) throw std::runtime_error("RAND_bytes failed");
        std::string out = "IIST-";
        for (unsigned char b : rnd) {
            out.push_back(kChars[b % 57]);
        }
        return out;
    }
};

} // namespace librarypro::infra

