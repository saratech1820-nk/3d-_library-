#pragma once

#include <string>
#include <vector>
#include <unordered_map>
#include <sstream>
#include <cctype>
#include <stdexcept>
#include <iomanip>

namespace librarypro::infra {

struct JsonValue {
    enum class Type { Null, Bool, Number, String, Array, Object };
    Type type{Type::Null};
    bool boolVal{false};
    double numVal{0.0};
    std::string strVal;
    std::vector<JsonValue> arrVal;
    std::unordered_map<std::string, JsonValue> objVal;

    bool isNull() const { return type == Type::Null; }
    bool isBool() const { return type == Type::Bool; }
    bool isNumber() const { return type == Type::Number; }
    bool isString() const { return type == Type::String; }
    bool isArray() const { return type == Type::Array; }
    bool isObject() const { return type == Type::Object; }

    std::string getString(const std::string& key, const std::string& def = "") const {
        if (type != Type::Object) return def;
        auto it = objVal.find(key);
        if (it == objVal.end()) return def;
        if (it->second.type == Type::String) return it->second.strVal;
        if (it->second.type == Type::Number) {
            std::ostringstream ss;
            ss << it->second.numVal;
            return ss.str();
        }
        return def;
    }

    int getInt(const std::string& key, int def = 0) const {
        if (type != Type::Object) return def;
        auto it = objVal.find(key);
        if (it == objVal.end()) return def;
        if (it->second.type == Type::Number) return static_cast<int>(it->second.numVal);
        if (it->second.type == Type::String && !it->second.strVal.empty()) {
            try { return std::stoi(it->second.strVal); } catch (...) {}
        }
        return def;
    }

    double getDouble(const std::string& key, double def = 0.0) const {
        if (type != Type::Object) return def;
        auto it = objVal.find(key);
        if (it == objVal.end()) return def;
        if (it->second.type == Type::Number) return it->second.numVal;
        if (it->second.type == Type::String && !it->second.strVal.empty()) {
            try { return std::stod(it->second.strVal); } catch (...) {}
        }
        return def;
    }

    bool getBool(const std::string& key, bool def = false) const {
        if (type != Type::Object) return def;
        auto it = objVal.find(key);
        if (it == objVal.end()) return def;
        if (it->second.type == Type::Bool) return it->second.boolVal;
        return def;
    }

    bool has(const std::string& key) const {
        return type == Type::Object && objVal.find(key) != objVal.end();
    }
};

class JsonParser {
    const std::string& s_;
    size_t pos_{0};

    void skipWs() {
        while (pos_ < s_.size() && std::isspace(static_cast<unsigned char>(s_[pos_]))) pos_++;
    }

    char peek() {
        skipWs();
        return pos_ < s_.size() ? s_[pos_] : '\0';
    }

    std::string parseString() {
        if (pos_ >= s_.size() || s_[pos_] != '"') throw std::runtime_error("Expected string");
        pos_++;
        std::string out;
        while (pos_ < s_.size()) {
            char c = s_[pos_++];
            if (c == '"') return out;
            if (c == '\\') {
                if (pos_ >= s_.size()) break;
                char esc = s_[pos_++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u':
                        if (pos_ + 4 <= s_.size()) {
                            unsigned int cp = std::stoul(s_.substr(pos_, 4), nullptr, 16);
                            pos_ += 4;
                            if (cp < 0x80) out.push_back(static_cast<char>(cp));
                            else if (cp < 0x800) {
                                out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
                                out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                            } else {
                                out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
                                out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
                                out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                            }
                        }
                        break;
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        throw std::runtime_error("Unterminated JSON string");
    }

    JsonValue parseValue() {
        skipWs();
        if (pos_ >= s_.size()) return JsonValue{};
        char c = s_[pos_];
        if (c == '{') {
            pos_++;
            JsonValue v;
            v.type = JsonValue::Type::Object;
            if (peek() == '}') { pos_++; return v; }
            while (pos_ < s_.size()) {
                skipWs();
                std::string k = parseString();
                if (peek() != ':') throw std::runtime_error("Expected ':'");
                pos_++;
                v.objVal[k] = parseValue();
                char nxt = peek();
                if (nxt == '}') { pos_++; break; }
                if (nxt == ',') { pos_++; continue; }
                throw std::runtime_error("Expected ',' or '}'");
            }
            return v;
        }
        if (c == '[') {
            pos_++;
            JsonValue v;
            v.type = JsonValue::Type::Array;
            if (peek() == ']') { pos_++; return v; }
            while (pos_ < s_.size()) {
                v.arrVal.push_back(parseValue());
                char nxt = peek();
                if (nxt == ']') { pos_++; break; }
                if (nxt == ',') { pos_++; continue; }
                throw std::runtime_error("Expected ',' or ']'");
            }
            return v;
        }
        if (c == '"') {
            JsonValue v;
            v.type = JsonValue::Type::String;
            v.strVal = parseString();
            return v;
        }
        if (s_.compare(pos_, 4, "true") == 0) { pos_ += 4; JsonValue v; v.type = JsonValue::Type::Bool; v.boolVal = true; return v; }
        if (s_.compare(pos_, 5, "false") == 0) { pos_ += 5; JsonValue v; v.type = JsonValue::Type::Bool; v.boolVal = false; return v; }
        if (s_.compare(pos_, 4, "null") == 0) { pos_ += 4; return JsonValue{}; }
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
            size_t start = pos_;
            if (s_[pos_] == '-') pos_++;
            while (pos_ < s_.size() && (std::isdigit(static_cast<unsigned char>(s_[pos_])) || s_[pos_] == '.' || s_[pos_] == 'e' || s_[pos_] == 'E' || s_[pos_] == '+' || s_[pos_] == '-')) {
                pos_++;
            }
            JsonValue v;
            v.type = JsonValue::Type::Number;
            v.numVal = std::stod(s_.substr(start, pos_ - start));
            return v;
        }
        throw std::runtime_error("Invalid JSON value");
    }

public:
    explicit JsonParser(const std::string& input) : s_(input) {}
    static JsonValue parse(const std::string& input) {
        if (input.empty()) return JsonValue{};
        try {
            JsonParser p(input);
            return p.parseValue();
        } catch (...) {
            return JsonValue{};
        }
    }

    static std::string escape(const std::string& s) {
        std::ostringstream o;
        for (unsigned char c : s) {
            switch (c) {
                case '"': o << "\\\""; break;
                case '\\': o << "\\\\"; break;
                case '\b': o << "\\b"; break;
                case '\f': o << "\\f"; break;
                case '\n': o << "\\n"; break;
                case '\r': o << "\\r"; break;
                case '\t': o << "\\t"; break;
                default:
                    if (c < 0x20) {
                        o << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c);
                    } else {
                        o << static_cast<char>(c);
                    }
            }
        }
        return o.str();
    }
};

} // namespace librarypro::infra

