FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    cmake g++ make libpq-dev libssl-dev libcurl4-openssl-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt ./
COPY backend/ ./backend/
COPY public/ ./public/
RUN cmake -S . -B /build -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /build --parallel \
    && cmake --install /build --prefix /opt/librarypro

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libpq5 libssl3t64 libcurl4t64 libstdc++6 curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/librarypro
COPY --from=build /opt/librarypro/ ./
ENV PORT=10000 \
    PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt
EXPOSE 10000
USER 10001:10001
HEALTHCHECK --interval=30s --timeout=8s --start-period=30s \
    CMD curl -fsS --max-time 7 "http://127.0.0.1:${PORT}/api/v1/ready" || exit 1
ENTRYPOINT ["/opt/librarypro/bin/librarypro_portal"]
