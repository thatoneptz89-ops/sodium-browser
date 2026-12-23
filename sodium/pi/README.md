# pi folder

Sodium's terminal can start [Pi](https://pi.dev), the minimal terminal coding agent (npm `@earendil-works/pi-coding-agent`, command `pi`). Choose it in Settings > Terminal > Start with.

- `bootstrap.sh` / `bootstrap.ps1`: find `pi`, offer to install it if missing (official script on macOS/Linux, npm on Windows), offer the extras once, then run it.
- `setup.sh` / `setup.ps1`: the **Pi setup** button. Asks before each step:
  - `pi install npm:pi-mcp-adapter` (use any MCP server through one small proxy tool), `npm:pi-web-access` (web search, URL fetch, PDF), `npm:pi-subagents`. These were the most downloaded Pi packages when this was written.
  - Playwright: adds a `playwright` server (`npx -y @playwright/mcp@latest --browser chromium`, lazy) to `~/.config/mcp/mcp.json`, which pi-mcp-adapter reads (an existing file is backed up to `.bak`, an existing `playwright` entry is left alone), and runs `npx -y playwright install chromium`.

Pi packages can run code on your computer: read what you install. Needs Node.js and npm. Restart Pi or type `/reload` after setup.
