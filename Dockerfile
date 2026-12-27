# MakeMKV hentes kun, når compose.dvd.yml bruges, og licensen dermed accepteres.
FROM debian:trixie-slim AS makemkv
ARG MAKEMKV_ACCEPT_EULA=no
ARG MAKEMKV_VERSION=2.1.0
ARG MAKEMKV_OSS_SHA256=352123e47030b2445817900f4553940935e973490831e5bae10dc724903f3161
ARG MAKEMKV_BIN_SHA256=4f8b9d23bca6721193faf65be88acfa02513a7a683cb4deaf87cf17170c51b79
WORKDIR /build
RUN mkdir -p /out/usr && if [ "$MAKEMKV_ACCEPT_EULA" = yes ]; then set -eux; \
  apt-get update; \
  apt-get install -y --no-install-recommends build-essential pkg-config libssl-dev libexpat1-dev libavcodec-dev zlib1g-dev curl ca-certificates; \
  for part in oss bin; do \
    curl -fsSL -O "https://www.makemkv.com/download/makemkv-$part-$MAKEMKV_VERSION.tar.gz" \
    || curl -fsSL -O "https://www.makemkv.com/download/old/makemkv-$part-$MAKEMKV_VERSION.tar.gz"; \
  done; \
  echo "$MAKEMKV_OSS_SHA256  makemkv-oss-$MAKEMKV_VERSION.tar.gz" | sha256sum -c; \
  echo "$MAKEMKV_BIN_SHA256  makemkv-bin-$MAKEMKV_VERSION.tar.gz" | sha256sum -c; \
  for f in *.tar.gz; do tar xzf "$f"; done; \
  cd "makemkv-oss-$MAKEMKV_VERSION"; ./configure --disable-gui; make -j"$(nproc)"; make install DESTDIR=/out; \
  cd "../makemkv-bin-$MAKEMKV_VERSION"; mkdir -p tmp; echo accepted > tmp/eula_accepted; make; make install DESTDIR=/out; \
fi

FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg eject mkvtoolnix libexpat1 && rm -rf /var/lib/apt/lists/*
COPY --from=makemkv /out/usr/ /usr/
RUN ldconfig
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src src
COPY public public
ENV DATA_DIR=/data
VOLUME /data
EXPOSE 8080
CMD ["node", "src/server.js"]
