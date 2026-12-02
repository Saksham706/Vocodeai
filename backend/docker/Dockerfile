# Use official Node 20 image (multi‑arch safe)
FROM node:20-bookworm

# Prevent interactive prompts
ENV DEBIAN_FRONTEND=noninteractive

# Configure environment variables
ENV PIP_BREAK_SYSTEM_PACKAGES=1
ENV FLUTTER_ROOT=/usr/local/flutter
ENV MISE_DATA_DIR=/usr/local/mise
ENV MISE_CACHE_DIR=/usr/local/mise/cache
ENV MISE_CONFIG_DIR=/usr/local/mise
ENV SDKMAN_DIR=/usr/local/sdkman
ENV PATH="/usr/local/mise/shims:/usr/local/sdkman/candidates/java/current/bin:/usr/local/flutter/bin:/usr/local/flutter/bin/cache/dart-sdk/bin:${PATH}"

# Install additional runtimes & tools (including Java 17, Maven, Python 3, Build Essentials, ImageMagick, Flutter dependencies)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    openjdk-17-jdk \
    gcc \
    g++ \
    git \
    curl \
    wget \
    unzip \
    xz-utils \
    zip \
    libglu1-mesa \
    maven \
    imagemagick \
    && rm -rf /var/lib/apt/lists/*

# Fix PEP 668 for pip system-wide so user installs never throw externally-managed-environment
RUN mkdir -p /etc && printf "[global]\nbreak-system-packages = true\n" > /etc/pip.conf

# Preinstall essential Python libraries for AI, Flask, FastAPI & Web
RUN pip3 install --no-cache-dir --upgrade pip && \
    pip3 install --no-cache-dir \
    flask \
    flask-cors \
    fastapi \
    "uvicorn[standard]" \
    requests \
    python-dotenv \
    openai \
    google-genai \
    numpy

# Install Angular CLI globally for MEAN stack, and nodemon for Node/Express
RUN npm install -g @angular/cli nodemon

# Install Flutter SDK & Dart
RUN curl -fsSL https://storage.googleapis.com/flutter_infra_release/releases/stable/linux/flutter_linux_3.24.5-stable.tar.xz | tar -xJ -C /usr/local && \
    git config --system --add safe.directory '*' && \
    flutter config --no-analytics && \
    flutter precache --web

# Install mise (multi-language runtime version manager: Node, Python, Go, Rust, etc.)
RUN mkdir -p /usr/local/mise && \
    curl -fsSL https://mise.run | MISE_INSTALL_PATH=/usr/local/bin/mise sh && \
    chmod +x /usr/local/bin/mise

# Install SDKMAN! (Java / JVM / Maven / Gradle version manager)
RUN curl -fsSL "https://get.sdkman.io" | bash

# Set working directory
WORKDIR /workspace

# Add cls command & configure dynamic prompt, mise, SDKMAN!, and aliases
RUN printf '#!/bin/sh\nclear\n' > /usr/local/bin/cls && chmod +x /usr/local/bin/cls
RUN printf "set +h\nexport HOME=/workspace\nexport TERM=xterm-256color\nexport MISE_DATA_DIR=/usr/local/mise\nexport MISE_CACHE_DIR=/usr/local/mise/cache\nexport SDKMAN_DIR=/usr/local/sdkman\nexport PATH=\"/usr/local/mise/shims:/usr/local/sdkman/candidates/java/current/bin:\$PATH\"\n[ -s \"\$SDKMAN_DIR/bin/sdkman-init.sh\" ] && . \"\$SDKMAN_DIR/bin/sdkman-init.sh\"\ncommand -v mise >/dev/null 2>&1 && eval \"\$(mise activate bash)\"\ncd /workspace 2>/dev/null || true\nalias cls='clear'\nalias ll='ls -la --color=auto'\nalias ls='ls --color=auto'\nprompt_func() {\n  local p=\"\${PWD}\"\n  PS1=\"\\[\\e[32m\\]\${TERM_USER:-user}@vocodeai\\[\\e[0m\\]:\\[\\e[34;1m\\]\${p}\\[\\e[0m\\]\\$ \"\n}\nPROMPT_COMMAND=\"prompt_func\${PROMPT_COMMAND:+;\$PROMPT_COMMAND}\"\n" > /etc/vocode_bashrc && \
    echo ". /etc/vocode_bashrc" >> /etc/bash.bashrc && \
    echo ". /etc/vocode_bashrc" >> /root/.bashrc

# Global Git configuration: Ignore compiled binaries, bytecode and system junk across all repos
RUN printf "*.class\n*.out\n*.o\n*.obj\n*.exe\n*.pyc\n*.pyo\n*.pyd\n*.so\n*.dll\n*.dylib\n*.pdb\n*.idb\n*.ilk\n*.map\na.out\na.exe\n.DS_Store\nthumbs.db\n.workspace.json\nnode_modules/\ndist/\nbuild/\n__pycache__/\n.venv/\n.pytest_cache/\n" > /etc/gitignore_global && \
    git config --system core.excludesfile /etc/gitignore_global && \
    mkdir -p /etc/git-templates/info && \
    cp /etc/gitignore_global /etc/git-templates/info/exclude && \
    git config --system init.templateDir /etc/git-templates

# Verify installations
RUN node -v && npm -v && java -version && mvn -v && python3 --version && flutter --version && ng version

# Start bash shell
CMD ["bash"]
