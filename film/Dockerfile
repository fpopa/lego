# Bloodshot 0.1.1 on Linux, for a computer that cannot run it by itself. film/tool.sh builds this and works with it.
# For arm64, such as a Mac with Apple's chip. Everything is pinned: Debian by its digest and a day of its archive, the rest by checksums.

# debian:sid-slim of 2026-12-18. Sid, because Bloodshot asks for FFmpeg 8.1 or later.
FROM debian@sha256:519babd7eb8bea95d110bfcd2c322c1a4ddb453dcba0aec454073917eec5d28a

# Sid as it was on 2026-12-30: clang 21.1.8, FFmpeg 9.1, Mesa's drawing without a graphics chip (mesa-vulkan-drivers).
# Clang 21 and not the newest: with 23 Bloodshot's C sources do not compile.
RUN printf 'Types: deb\nURIs: http://snapshot.debian.org/archive/debian/20261230T210200Z\nSuites: sid\nComponents: main\nCheck-Valid-Until: no\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n' > /etc/apt/sources.list.d/debian.sources \
 && apt-get update -qq \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    ca-certificates curl rsync unzip xz-utils procps util-linux pkg-config \
    clang-21 lld-21 glslc mesa-vulkan-drivers libvulkan1 \
    ffmpeg libavformat-dev libavcodec-dev libavutil-dev libswscale-dev \
    zlib1g-dev libfribidi-dev libfreetype-dev libharfbuzz-dev libfontconfig-dev libpng-dev libcairo2-dev libexif-dev \
    libglu1-mesa-dev libicu-dev libwayland-dev libxcb1-dev libxkbcommon-dev \
    fonts-noto-core fonts-dejavu-core fonts-liberation \
    python3-fonttools python3-brotli > /dev/null \
 && rm -rf /var/lib/apt/lists/*

# wgpu-native. Bloodshot looks for it at WGPU_HOME, and for its headers in /usr/local as well.
RUN curl -fsSL -o /tmp/wgpu.zip https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-aarch64-release.zip \
 && echo '015fcdf1dbae82e614a783cc38017e5399ae0927a889fe9b69c9b664bc61b47a  /tmp/wgpu.zip' | sha256sum -c - \
 && unzip -q /tmp/wgpu.zip -d /opt/wgpu && rm /tmp/wgpu.zip \
 && cp -a /opt/wgpu/include/. /usr/local/include/ && cp -a /opt/wgpu/lib/libwgpu_native.* /usr/local/lib/ && ldconfig

# Bloodshot's source, unchanged. Its own installer fetches its compiler, Blood 0.0.23, and checks the checksums itself.
RUN curl -fsSL -o /tmp/bloodshot.tar.gz https://github.com/anomalyco/bloodshot/releases/download/v0.1.1/bloodshot-source-0.1.1.tar.gz \
 && echo '07a71dce12b05cf6eaecdfd7b53761c0291294b045ffbea80108f553305e95ff  /tmp/bloodshot.tar.gz' | sha256sum -c - \
 && mkdir /bloodshot && tar -xzf /tmp/bloodshot.tar.gz -C /bloodshot --strip-components 1 && rm /tmp/bloodshot.tar.gz \
 && bash /bloodshot/scripts/install-toolchain.sh \
 && mkdir -m 700 /root/blood-cache

# BLOOD_BIN and BLOOD_STD_STORE, because on arm64 Linux Bloodshot does not look where its own installer puts the compiler.
# BLOOD_CC, because Blood does not go by CC. One job at a time and no helper that stays, to need less memory.
ENV BLOOD_BIN=/bloodshot/.toolchain/blood-0.0.23-f3fc22cb0/bin/blood BLOOD_STD_STORE=/bloodshot/.toolchain/blood-0.0.23-f3fc22cb0/bin/std-store \
    WGPU_HOME=/opt/wgpu CC=/usr/lib/llvm-21/bin/clang BLOOD_CC=/usr/lib/llvm-21/bin/clang PATH=/usr/lib/llvm-21/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    BLOOD_CACHE_DIR=/root/blood-cache BLOOD_JOBS=1 BLOOD_JOBSERVER_SLOTS=1 BLOOD_DAEMON=0
WORKDIR /bloodshot
