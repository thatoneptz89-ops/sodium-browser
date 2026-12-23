#!/bin/bash
# Sodium terminal start-up for Pi (macOS / Linux): finds pi, offers to install it if it is missing, then runs it.
# The first time Pi is found it also offers the popular extensions and Playwright (see setup.sh). Run that again any time
# with the "Pi setup" button in the terminal.
export PATH="$HOME/.pi/bin:$HOME/.local/bin:$HOME/.npm-global/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
HERE="$(cd "$(dirname "$0")" && pwd)"
MARK="$HOME/.pi/agent/.gx-lite-setup-offered"

if ! command -v pi >/dev/null 2>&1; then
  echo "Pi is not installed yet (https://pi.dev)."
  echo "Install with:  curl -fsSL https://pi.dev/install.sh | sh"
  echo "          or:  npm install -g @earendil-works/pi-coding-agent"
  echo
  read -r -p "Install Pi now with the official script? [Y/n] " answer
  case "$answer" in
    n|N) echo "Skipped. Run one of the commands above when you are ready."; exit 0 ;;
  esac
  if ! curl -fsSL https://pi.dev/install.sh | sh; then
    echo
    echo "The installer did not finish."
    if command -v npm >/dev/null 2>&1; then
      read -r -p "Try npm instead? [Y/n] " a2
      case "$a2" in n|N) exit 1 ;; esac
      npm install -g @earendil-works/pi-coding-agent || exit 1
    else
      echo "Install Node.js (https://nodejs.org) and run: npm install -g @earendil-works/pi-coding-agent"
      exit 1
    fi
  fi
  hash -r
  # the npm global folder is not always on PATH yet
  if ! command -v pi >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then export PATH="$(npm prefix -g 2>/dev/null)/bin:$PATH"; fi
  if ! command -v pi >/dev/null 2>&1; then
    echo "Pi was installed but is not on the PATH yet. Close this terminal panel, press Restart, or open a new shell."
    exit 1
  fi
  echo
fi

if [ ! -f "$MARK" ]; then
  mkdir -p "$(dirname "$MARK")" && touch "$MARK"
  echo "Pi works on its own. Want the popular extras too?"
  echo "  - pi-mcp-adapter (use any MCP server), pi-web-access (web search), pi-subagents"
  echo "  - Playwright browser automation (through the MCP adapter)"
  read -r -p "Set them up now? [y/N] " yn
  case "$yn" in y|Y) bash "$HERE/setup.sh" ;; *) echo "Skipped. The \"Pi setup\" button in the terminal does this later." ;; esac
  echo
fi

exec pi "$@"
