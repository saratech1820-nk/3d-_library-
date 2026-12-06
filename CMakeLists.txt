cmake_minimum_required(VERSION 3.20)
project(LibraryPro LANGUAGES CXX)

find_package(PostgreSQL REQUIRED)
find_package(OpenSSL REQUIRED COMPONENTS Crypto)
find_package(CURL REQUIRED)
find_package(Threads REQUIRED)

add_executable(librarypro_portal backend/src/main.cpp)
target_compile_features(librarypro_portal PRIVATE cxx_std_20)
set_target_properties(librarypro_portal PROPERTIES CXX_EXTENSIONS OFF)
target_link_libraries(librarypro_portal PRIVATE
    PostgreSQL::PostgreSQL OpenSSL::Crypto CURL::libcurl Threads::Threads
)
if(WIN32)
    target_compile_definitions(librarypro_portal PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX)
    target_link_libraries(librarypro_portal PRIVATE ws2_32)
endif()

install(TARGETS librarypro_portal RUNTIME DESTINATION bin)
install(DIRECTORY public DESTINATION .)
