#pragma once

#include <cstdlib>
#include <memory>
#include <string>
#include <utility>
#include <curl/curl.h>
#include "Json.hpp"

namespace librarypro::infra {

class ResetMailer {
    static size_t discard(char*, size_t size, size_t count, void*) { return size * count; }

public:
    static bool configured() {
        const auto* key = std::getenv("LP_RESEND_API_KEY");
        const auto* from = std::getenv("LP_RESET_EMAIL_FROM");
        return key && *key && from && *from;
    }

    static bool send(const std::string& recipient, const std::string& token) {
        const std::string auth = std::string("Authorization: Bearer ") + std::getenv("LP_RESEND_API_KEY");
        if (auth.find_first_of("\r\n") != std::string::npos) return false;
        using Curl = std::unique_ptr<CURL, decltype(&curl_easy_cleanup)>;
        using Headers = std::unique_ptr<curl_slist, decltype(&curl_slist_free_all)>;
        Curl curl(curl_easy_init(), curl_easy_cleanup);
        Headers headers(curl_slist_append(nullptr, auth.c_str()), curl_slist_free_all);
        if (!curl || !headers) return false;
        auto* allHeaders = curl_slist_append(headers.get(), "Content-Type: application/json");
        if (!allHeaders) return false;
        headers.release();
        headers.reset(allHeaders);

        const auto escape = [](const std::string& value) { return JsonParser::escape(value); };
        const std::string payload = "{\"from\":\"" + escape(std::getenv("LP_RESET_EMAIL_FROM")) +
            "\",\"to\":[\"" + escape(recipient) + "\"],\"subject\":\"LibraryPro password reset\"," +
            "\"text\":\"Enter this one-time token in the LibraryPro password reset form: " + token +
            "\\nIt expires in 30 minutes. If you did not request a reset, ignore this email.\"}";
        curl_easy_setopt(curl.get(), CURLOPT_URL, "https://api.resend.com/emails");
        curl_easy_setopt(curl.get(), CURLOPT_HTTPHEADER, headers.get());
        curl_easy_setopt(curl.get(), CURLOPT_POSTFIELDS, payload.c_str());
        curl_easy_setopt(curl.get(), CURLOPT_CONNECTTIMEOUT_MS, 2000L);
        curl_easy_setopt(curl.get(), CURLOPT_TIMEOUT_MS, 4500L);
        curl_easy_setopt(curl.get(), CURLOPT_NOSIGNAL, 1L);
        curl_easy_setopt(curl.get(), CURLOPT_WRITEFUNCTION, discard);
        long status = 0;
        return curl_easy_perform(curl.get()) == CURLE_OK &&
               curl_easy_getinfo(curl.get(), CURLINFO_RESPONSE_CODE, &status) == CURLE_OK &&
               status >= 200 && status < 300;
    }
};

} // namespace librarypro::infra
