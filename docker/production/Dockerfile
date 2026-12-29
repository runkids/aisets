FROM --platform=$BUILDPLATFORM golang:1.26-bookworm AS go-builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
ARG TARGETOS
ARG TARGETARCH
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -trimpath -ldflags="-s -w -X main.version=docker" -o /aisets ./cmd/aisets

FROM --platform=$BUILDPLATFORM node:22-bookworm AS ui-builder
ARG PNPM_VERSION=10.28.0
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /src/ui
COPY ui/package.json ui/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY ui/tsconfig.json ui/vite.config.ts ui/index.html ./
COPY ui/public ./public
COPY ui/src ./src
RUN pnpm run build

FROM rust:1-bookworm AS imgtools-builder
RUN apt-get update && apt-get install -y --no-install-recommends nasm meson ninja-build && rm -rf /var/lib/apt/lists/*
# bookworm's libdav1d is older than dav1d-sys requires, so build it from source.
ENV SYSTEM_DEPS_BUILD_INTERNAL=auto
WORKDIR /src/imgtools
COPY tools/imgtools/Cargo.toml tools/imgtools/Cargo.lock ./
COPY tools/imgtools/src ./src
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tini && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 --create-home assetstudio
COPY --from=go-builder /aisets /usr/local/bin/aisets
COPY --from=ui-builder --chown=assetstudio:assetstudio /src/ui/dist /home/assetstudio/.cache/aisets/ui/docker
# The versioned cache is looked up first; anywhere else triggers a release download.
COPY --from=imgtools-builder --chown=assetstudio:assetstudio /src/imgtools/target/release/aisets-imgtools /home/assetstudio/.cache/aisets/imgtools/docker/aisets-imgtools
USER assetstudio
EXPOSE 19520
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["aisets", "ui", "once", "--host", "0.0.0.0", "--port", "19520", "--no-open"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD curl -sf http://localhost:19520/api/health || exit 1
