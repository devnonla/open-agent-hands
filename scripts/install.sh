#!/usr/bin/env sh
set -eu

REPO="${AGENTHANDS_REPO:-devnonla/open-agent-hands}"
VERSION="${AGENTHANDS_VERSION:-latest}"
INSTALL_DIR="${AGENTHANDS_INSTALL_DIR:-$HOME/.local/bin}"
CLI_ONLY="${AGENTHANDS_CLI_ONLY:-0}"

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) echo "Unsupported OS: $(uname -s)" >&2; exit 1 ;;
esac

case "$(uname -m)" in
  arm64 | aarch64) arch=arm64 ;;
  x86_64 | amd64) arch=x64 ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

if [ -n "${AGENTHANDS_DOWNLOAD_URL:-}" ]; then
  base="$AGENTHANDS_DOWNLOAD_URL"
elif [ "$VERSION" = "latest" ]; then
  base="https://github.com/${REPO}/releases/latest/download"
else
  base="https://github.com/${REPO}/releases/download/${VERSION}"
fi

workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
mkdir -p "$INSTALL_DIR"

print_path_hint() {
  case ":$PATH:" in
    *":$INSTALL_DIR:"*) ;;
    *) echo "Add $INSTALL_DIR to your PATH, e.g.: echo 'export PATH=\"$INSTALL_DIR:\$PATH\"' >> ~/.zshrc" ;;
  esac
}

install_cli() {
  url="${base}/agenthands-${os}-${arch}"
  bin="$workdir/agenthands"
  echo "Downloading ${url}"
  curl -fL --progress-bar "$url" -o "$bin"
  chmod +x "$bin"
  rm -f "$INSTALL_DIR/agenthands"
  mv "$bin" "$INSTALL_DIR/agenthands"
  if [ "$os" = "darwin" ]; then
    xattr -d com.apple.quarantine "$INSTALL_DIR/agenthands" 2>/dev/null || true
  fi
  echo "Installed agenthands to $INSTALL_DIR/agenthands"
  print_path_hint
}

install_oahctl() {
  url="${base}/oahctl.js"
  echo "Downloading ${url}"
  if ! curl -fL --progress-bar "$url" -o "$workdir/oahctl"; then
    echo "The oahctl command line is not available for this release."
    return 0
  fi
  chmod +x "$workdir/oahctl"
  rm -f "$INSTALL_DIR/oahctl"
  mv "$workdir/oahctl" "$INSTALL_DIR/oahctl"
  echo "Installed oahctl to $INSTALL_DIR/oahctl"
  if ! command -v node >/dev/null 2>&1; then
    echo "oahctl runs on Node 18+. Install Node, or run it with Bun: bun $INSTALL_DIR/oahctl"
  fi
  echo "Next: oahctl login   (or oahctl login https://your-server --name vps)"
}

has_systemd() {
  [ "$os" = "linux" ] && [ "${AGENTHANDS_SERVICE:-1}" != "0" ] && command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]
}

write_unit() {
  cat >"$1" <<EOF
[Unit]
Description=Agent Hands
After=network-online.target
Wants=network-online.target

[Service]
ExecStart="$INSTALL_DIR/agenthands"
Restart=on-failure

[Install]
WantedBy=$2
EOF
}

start_service() {
  user_unit="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/agenthands.service"
  if [ "$(id -u)" = "0" ] && [ ! -f "$user_unit" ]; then
    unit=/etc/systemd/system/agenthands.service
    sc="systemctl"
    logs="journalctl -u agenthands"
    target=multi-user.target
  else
    unit="$user_unit"
    sc="systemctl --user"
    logs="journalctl --user -u agenthands"
    target=default.target
    $sc show-environment >/dev/null 2>&1 || return 1
  fi

  if [ ! -f "$unit" ]; then
    mkdir -p "$(dirname "$unit")"
    write_unit "$unit" "$target"
  fi
  $sc daemon-reload && $sc enable agenthands >/dev/null 2>&1 && $sc restart agenthands || return 1
  sleep 3
  if ! $sc is-active --quiet agenthands; then
    echo "The agenthands service did not stay up. See why with: $logs" >&2
    exit 1
  fi

  echo "agenthands is running as a service and starts again after a reboot."
  echo "Status: $sc status agenthands   Logs: $logs -f"
  if [ "$sc" = "systemctl --user" ] && ! loginctl enable-linger "$(id -un)" >/dev/null 2>&1; then
    echo "To keep it running after you log out, run once: sudo loginctl enable-linger $(id -un)"
  fi
}

if [ "$CLI_ONLY" = "1" ]; then
  install_oahctl
  print_path_hint
  exit 0
fi

install_cli
install_oahctl

if has_systemd && start_service; then
  echo "Open http://127.0.0.1:8429, through your HTTPS proxy if this is a server."
else
  echo "Run: agenthands   (then open http://127.0.0.1:8429)"
fi
