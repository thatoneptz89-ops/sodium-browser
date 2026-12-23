#!/bin/bash
# Pi setup for Sodium (macOS / Linux): the most used Pi extensions, and Playwright through the MCP adapter.
# Pi packages can run code on your computer, so each step says what it does and you can say no.
export PATH="$HOME/.pi/bin:$HOME/.local/bin:$HOME/.npm-global/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v pi >/dev/null 2>&1; then echo "Pi is not installed. Start the terminal with Pi first (it offers to install it)."; exit 1; fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Pi packages and Playwright need Node.js and npm. Install Node.js from https://nodejs.org, then run this again."
  exit 1
fi

echo "== Pi extensions (the most downloaded on pi.dev/packages) =="
for pkg in pi-mcp-adapter pi-web-access pi-subagents; do
  read -r -p "Install $pkg? [Y/n] " a
  case "$a" in n|N) continue ;; esac
  pi install "npm:$pkg" || echo "  could not install $pkg (try: pi install npm:$pkg)"
done

echo
echo "== Playwright (browser automation through pi-mcp-adapter) =="
read -r -p "Add the Playwright MCP server and download its Chromium (about 150 MB)? [Y/n] " pw
case "$pw" in n|N) echo "Skipped Playwright."; echo "Restart Pi (or type /reload) so new extensions load."; exit 0 ;; esac

CFG="$HOME/.config/mcp/mcp.json"      # the shared MCP file pi-mcp-adapter reads
mkdir -p "$(dirname "$CFG")"
SNIPPET='{ "mcpServers": { "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@latest", "--browser", "chromium"], "lifecycle": "lazy" } } }'
if [ ! -f "$CFG" ]; then
  printf '%s\n' "$SNIPPET" > "$CFG" && echo "  wrote $CFG"
elif grep -q '"playwright"' "$CFG"; then
  echo "  $CFG already has a playwright server, left as it is."
elif command -v node >/dev/null 2>&1; then
  CFG="$CFG" node -e '
    const fs=require("fs"),f=process.env.CFG;let j={};
    try{j=JSON.parse(fs.readFileSync(f,"utf8"))}catch(e){console.log("  "+f+" is not plain JSON, so it was not changed. Add the playwright server by hand.");process.exit(0)}
    j.mcpServers=j.mcpServers||{};
    j.mcpServers.playwright={command:"npx",args:["-y","@playwright/mcp@latest","--browser","chromium"],lifecycle:"lazy"};
    fs.copyFileSync(f,f+".bak");fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n");console.log("  added playwright to "+f+" (backup: "+f+".bak)")'
else
  echo "  $CFG exists but node is missing to edit it. Add this inside \"mcpServers\":"
  echo "  \"playwright\": { \"command\": \"npx\", \"args\": [\"-y\", \"@playwright/mcp@latest\", \"--browser\", \"chromium\"], \"lifecycle\": \"lazy\" }"
fi
echo "  downloading Chromium for Playwright..."
npx -y playwright install chromium || echo "  Chromium download failed. Run later: npx playwright install chromium"

echo
echo "Done. Restart Pi (or type /reload). Ask it to use the playwright tools to open a page."
