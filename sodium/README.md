# Sodium

Small Chromium-based browser (Electron) with a GX-style sidebar, 4 workspaces, tab groups, tab search, find-in-page, bookmarks and a customizable new tab. No extension support.

## Run
```
npm install
npm start
```

## Package
```
npm run dist     # DMG on macOS, NSIS installer on Windows
```
Build each platform on its own OS. Code signing and notarization are needed before sharing builds.

## Shortcuts
| Action | Windows | macOS |
|---|---|---|
| New / close / reopen tab | Ctrl+T / W / Shift+T | Cmd+T / W / Shift+T |
| Find in page | Ctrl+F | Cmd+F |
| Search tabs | Ctrl+Shift+A | Cmd+Shift+A |
| Address bar | Ctrl+L | Cmd+L |
| Workspace 1-4 | Ctrl+Alt+1-4 | Cmd+Opt+1-4 |
| Ask Gemini | type, press Tab, then Enter | same |
| Back / forward | Alt+Left/Right, mouse 4/5 | Cmd+[ / ], mouse 4/5 |

## Layout
- `src/main.js`: window, tabs, workspaces, groups, sidebar panels, memory sweeper, IPC
- `src/ui-preload.js`, `src/tab-preload.js`: bridges (tab preload also handles mouse 4/5 on macOS)
- `renderer/`: browser chrome (`index.html`, `ui.css`, `ui.js`), new tab, settings

## Build installers
**On GitHub (both at once):** push this folder to a GitHub repo, open the Actions tab, choose "Build installers", click Run workflow. When it finishes, download the Windows `.exe` and the Mac `.dmg` files from the run's Artifacts.

**On your own computer:** run `npm install` then `npm run dist`. A Mac produces the `.dmg` and a Windows PC produces the `.exe`. Results appear in the `dist` folder.

Builds are unsigned: Windows shows a SmartScreen warning ("More info" > "Run anyway") and macOS needs right-click > Open the first time.

## Auto-update
1. In `package.json`, under `build.publish`, replace `YOUR-GITHUB-USERNAME` with your GitHub name (and `gx-lite` if your repo is named differently). The repo must be **public**, since the app checks it without a login.
2. To ship a new version: raise `"version"` in `package.json` (for example 0.1.1), commit, then run `git tag v0.1.1` and `git push --tags`. GitHub builds both installers and publishes them as a Release.
3. Installed copies check 10 seconds after launch and every 4 hours, plus File > Check for Updates.
   - Windows: downloads in the background, shows a "Restart to update" button, and installs on the next quit regardless.
   - Mac (unsigned): shows an "Update x.y.z" button that opens the download page. Silent updates need a signed app.
Updates are skipped when running with `npm start`.

## More features
- **Address bar suggestions:** bookmarks, history and Google suggestions appear as you type (turn Google suggestions off in Settings > Privacy).
- **AI assistant (Gemini):** sparkle button in the address bar (Ctrl/Cmd+Shift+Y) opens an overlay on the right side of the page, like Claude in Chrome. It summarizes the page, answers questions, and can click buttons after you approve each click. Needs your own free Gemini API key in Settings. If a model is busy it retries and falls back to the lighter model.
- **Downloads:** Chrome-style menu on the toolbar (Ctrl+J, Cmd+Shift+J on Mac). Always asks where to save.
- **Window buttons:** red/yellow/green at the top left (close, minimize, full screen).
- **Sign-in popups** open as a tab, not a window.
- **Terminal:** sidebar button (Ctrl+`). Starts Pi, opencode or a plain shell (Settings > Terminal). Both agents offer to install themselves.

## Performance
- Idle tabs unload after 5 minutes by default (Settings > Performance; tabs playing audio are never unloaded).
- Sidebar Memory button shows how much each tab and app uses, with an Unload button.
- Low-memory mode (experimental, needs a restart) shares processes between tabs and enables Chromium's low-end mode.

## Updates
- Windows: downloads in the background (electron-updater), shows a "Restart now / Later" popup, and installs on quit. If electron-updater cannot read the release, Sodium falls back to downloading the installer from the GitHub release and running it silently.
- macOS: shows an update popup, downloads the .dmg, and a helper script replaces the app and relaunches it.
- Releases must be named `vX.Y.Z`, match `"version"` in package.json, and have the .exe, .dmg, `latest.yml`, `latest-mac.yml` and `.blockmap` files attached.

## Chromium plan
`chromium-plan/` holds the plan and build scripts for the future "shave Chromium" browser. It is not part of the installer.

## What's new in 0.4.0
**Big features**
- **Split view:** two pages side by side in one window. Right-click a tab > *Split view with…*, right-click a link > *Open link in split view*, or Ctrl/Cmd+Alt+S. Drag the divider; click a side to make it the active tab. Closing either tab ends the split.
- **Command palette (Ctrl/Cmd+K):** search actions, open tabs, bookmarks, history and the web in one box. `>` shows actions only, `@` tabs only.
- **Ad blocker rebuilt:** loads EasyList, EasyPrivacy, Peter Lowe's list and (optionally) uBlock Origin's filters, hides leftover ad spaces, and the shield button now has a menu: pause on this site, turn off, update the lists. About 120,000 rules are checked in well under a millisecond each.
- **Extensions' network rules:** `chrome.declarativeNetRequest` is implemented (block and allow rules), so extensions such as uBlock Origin Lite work. Redirect, header-changing and blocking `chrome.webRequest` rules are not supported and are skipped.
- **VPN button** next to the summarizer: sends all tabs and sidebar apps through a proxy server (SOCKS5 or HTTP). Sodium cannot provide servers: add your own, or use Tor / Cloudflare WARP running on this computer (both are listed as presets). If the proxy fails, pages fail rather than going direct.
- **Performance panel** (Settings > Performance): a memory limit that unloads the least-recently-used background tabs, busy-tab detection (warn or put to sleep), and adjustable network limits.
- **Settings rebuilt** in the style of Chrome and Opera: category sidebar, search, cards.
- **Site permissions and the lock icon:** camera, microphone, notifications and clipboard are now asked about (they were granted silently to every site before) and remembered per site. Click the lock to see the connection and change them.
- **HTTPS-only mode, error pages** (cannot reach the site, certificate warnings, crashed pages, with a one-click secure DNS retry).
- **Rebindable keyboard shortcuts** (Settings > Shortcuts) and **mouse gestures** (Windows/Linux: hold the right button and drag).
- **Backup and sync:** one encrypted file with your settings, bookmarks, groups, permissions, logins and optionally history; optionally kept up to date in a folder you share between computers.
- **More AI providers:** Anthropic, OpenAI-compatible servers (OpenRouter, LM Studio...) and Ollama, besides Gemini. Command palette: *AI: group my tabs by topic*, *AI: summarize my open tabs*.
- **Logs and crash reports:** a log file and local crash dumps (Settings > About > Troubleshooting). Nothing is sent anywhere.

**Also in 0.4.0**
- **Cookies from another browser** (Settings > Privacy and security): copies your sign-ins (Google by default, or sites you choose, or everything) from Chrome, Edge, Brave (macOS and Linux), Safari (macOS, needs Full Disk Access) or Firefox, and **Keep linked** repeats it at each start. *From a file* reads a `cookies.txt` or the JSON export of a cookie extension, which is the way to bring in Chrome's cookies on Windows (Chrome there locks them).
- **Draggable downloads:** drag a finished file out of the downloads menu into Finder/Explorer, a chat, an upload box or any app.
- **Open in a Chrome / Edge / Brave app window** (tab menu, lock-icon menu, command palette). When you open AI Studio, a button offers it. It uses its own profile for Sodium and opens no debugging port.
- **Electron 43** (Chromium 150) instead of 38 (Chromium 140, no longer supported). Electron 44 dropped macOS 12, so 43 is the newest that runs on macOS 12. Run `npm install` after updating. If anything misbehaves, `npm i -D electron@38` goes back.
- **Electron 45** (Chromium 156) now. It needs macOS 13 or later. Ctrl/Cmd+N opens a new window.

**Quality of life:** Bookmark all tabs (Ctrl/Cmd+Shift+D), Search Google for the selected text, image and link menus (open, copy, save), a Tools menu, toasts for background actions.

**Bug fixes:** camera, microphone, notifications and clipboard-read were granted silently to every site (now asked); a Windows file path that did not exist became a bad web address; a failed page left a blank view (now an error page); bookmarking an error page.

**Signing the Mac app (not done here):** `package.json` contains a hardened-runtime setup and `build/entitlements.mac.plist`. To sign and notarize, remove `"identity": null`, set `CSC_LINK` and `CSC_KEY_PASSWORD` (your Developer ID certificate) and `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`, add a `zip` target next to `dmg`, and set `MAC_AUTO_INSTALL = true` in `src/main.js`.

## What's new in 0.3.9
- **Sidebar apps: right-click > Keep loaded.** The app loads in the background, opens instantly, keeps its state, is never unloaded to save memory and comes back after a restart. It shows in the same lighter navy as a kept tab. The menu also has Open/Close, Reload, Unload and Open in a tab.
- **Secure DNS: Constant mode.** Secure DNS only, with Cloudflare, Google, Quad9 and AdGuard as backups: Sodium checks every 45 seconds that the provider answers, moves to the next one after two failed checks, and applies the setting again after sleep.
- **Google fixes:** the `sec-ch-ua-full-version-list` header is cleaned like `sec-ch-ua`, `navigator.userAgentData.toJSON()` is cleaned like `brands`, both header and page fixes now follow the *Google compatibility* switch, and the ad blocker's Google exemption also covers sidebar apps and brand-new sign-in popups (it looked only at the tab's remembered address).

## What's new in 0.3.8
- **Automation check:** `disable-blink-features=AutomationControlled` is set (no `--enable-automation` or remote debugging port is used anywhere), and at start-up the Console panel prints the user agent and `navigator.webdriver` so you can confirm there is no "Electron" and no `true`.
- **Developer tools:** F12 opens them (Ctrl+Shift+I / Alt+Cmd+I as before) for the page you are focused on, a sidebar app or the tab. They are never opened automatically; right-click > Inspect also works.

## What's new in 0.3.7
- **Google sites left alone:** pages on Google's own sites (sign-in, AI Studio, Cloud, Gmail) are never slowed by adaptive bandwidth, never frozen, never get a debugger attached, and are not ad-blocked. Settings > Google sites > *Google compatibility* also gives them the `window.chrome` object real Chrome has (Electron pages lack it) and hides the "Electron" client-hint brand. This is aimed at AI Studio's "The request is suspicious"; Google decides that on its own servers, so if it persists use **Open in default browser** (tab menu) to create the project or key there.
- Tab menu: **Open in default browser**.

## What's new in 0.3.6
**Quality of life**
- Address bar: **Alt+Enter** (Cmd+Enter on Mac) opens in a new tab, **Ctrl+Enter** adds `www.` and `.com`; typing a file path (`/Users/me/page.html`, `C:\\docs\\a.html`, `~/a.html`) opens the file.
- Shortcuts: Ctrl/Cmd+Shift+R and Ctrl+F5 (hard reload), Alt+D and F6 (address bar, not on Mac), Ctrl/Cmd++ on the keyboard and numpad.
- Tab menu: **Copy address**, **Close duplicate tabs**, **Unload tab (free memory)**; *Close other tabs* and *Close tabs to the right* now leave pinned tabs alone, like Chrome.
- The window title shows the page title (taskbar, Alt-Tab, Mission Control).
**Bug fixes**
- A pinned tab put into a group broke the group's order and display: grouping now unpins it.
- A Windows path that does not exist (`C:\\nope\\x.html`) became a nonsense `https://C:\\...` address; it is now a search.
- Sites whose icon cannot be fetched were retried every minute (sending their names to the icon service each time); failures are now retried hourly.
- The sidebar app is only moved to the top of the window when its order is actually wrong. Doing it on every refresh made Chromium rebuild its layers (lag) and could take focus away from the terminal.
- Tabs missing from the tab list can no longer crash pin ordering or session saving; frozen tabs are skipped by adaptive bandwidth; removed a dead `panel:width` message.

## What's new in 0.3.4
- **Pinned tabs:** right-click a tab > Pin tab (first item), or Ctrl/Cmd+Alt+P. Pinned tabs go to the very left and show only their icon (a letter if the site has none), with a small gap after them. In the vertical column they form an icon grid at the top. They are remembered after a restart.

## What's new in 0.3.3
- **Logins and workspaces** (Settings): *Keep workspaces logged in with each other* (on by default: sign in once). Turn it off for separate logins per workspace, like profiles. *Keep sidebar apps logged in with the current workspace*: sidebar apps share the logins of the workspace you are in.
- **Google compatibility:** the `sec-ch-ua` header and `navigator.userAgentData` no longer list "Electron" on Google's sites (the user agent text was already cleaned), for Google sign-in and AI Studio. If AI Studio still says "failed to list API keys", use the key button to create it in your normal browser.

## What's new in 0.3.2
- **Update check fixed:** the installed app now finds the GitHub repository (`thatoneptz89-ops/sodium-browser`) instead of saying "No GitHub repository is set in package.json (build.publish)".

## What's new in 0.3.1
- **Vertical tabs:** Settings > Tab bar > Vertical (left), or Ctrl/Cmd+Shift+, . The tab strip moves into a column next to the sidebar; the arrow button collapses it to icons. Drag to reorder and to group works in both layouts.
- **Pin tab** (tab menu): pinned tabs sit first, icon-only, and are remembered after a restart.
- **Speaker icon** on tabs that play sound; click it to mute or unmute.
- **Save Page As** (Ctrl/Cmd+S) and **Print** (Ctrl/Cmd+P); double-click empty space in the vertical column for a new tab.
- **Less lag:** state updates are lighter (bookmarks and app icons are only sent when they change, fewer pushes per second, no repeated work for background tabs) and the tab strip, sidebar and bookmarks bar are only redrawn when something actually changed.
- **Adaptive bandwidth** (Settings > Performance): full speed for the tab you are looking at, background tabs slowed to ~250 KB/s, everything slowed more while the window is idle. Tabs playing sound and downloads are never slowed. Can be turned off.
- **Vertical tabs toggle:** a clear panel button at the top of the column switches between icons only and icons with titles.
- **Import fix:** tab group importers no longer crash with "reading 'id'" (the window object's tab list is rebuilt).

## What's new in 0.3.0
- **Keep this tab loaded:** right-click a tab. The tab stays loaded (never unloaded, frozen or put to sleep, also after a restart) and turns a lighter navy blue.
- **Pi in the terminal:** Settings > Terminal > Start with > Pi. First run offers to install Pi, then (once) the most used extensions (`pi-mcp-adapter`, `pi-web-access`, `pi-subagents`) and Playwright (the Playwright MCP server through the adapter, plus its Chromium). The **Pi setup** button repeats that any time. See `pi/README.md`.
- **Secure DNS** (Settings > Secure DNS): DNS-over-HTTPS with Cloudflare, Google, Quad9, AdGuard or your own, for networks that block sites such as claude.ai through DNS. Includes a Test button.
- **Fixes:** extensions that use `chrome.tabGroups` (tab group exporters/importers), Google sign-in popups, window resize / minimize / full screen, sidebar apps floating over the page (now the default), AI Studio "failed to list API keys: permission denied", the terminal's close button.
- **Chrome/Opera shortcuts:** Ctrl/Cmd+1-9, Ctrl/Cmd+D, Ctrl/Cmd+Shift+B, Ctrl/Cmd+U, Ctrl/Cmd+Shift+Delete, Ctrl+PageUp/PageDown. Tab menu: mute, close other tabs, close tabs to the right.

## Terminal and opencode
The terminal looks like macOS Terminal.app and starts `opencode` by default (scripts in the `opencode/` folder; turn it off in Settings > Terminal). If opencode is missing it offers to install it first.

## Shaving the Chromium inside Sodium
- Settings > Performance: idle-tab unloading (default 5 min), freeze background tabs (experimental), low-memory mode (experimental, restart needed), spell check on/off.
- Extra Chromium background features are switched off at start-up; the installer keeps only the English language files.
- Measure with the sidebar Memory panel before and after each change.

## Passwords, autofill and history
- Passwords are encrypted with the OS key store (macOS Keychain, Windows data protection) in `vault.json`; the page never sees them until you click a saved login under a field.
- Sidebar key button: password manager (add, edit, show/copy with confirmation, import/export CSV, never-save list, saved address info). Sidebar clock button (or Cmd+Y / Ctrl+H): history with search and clearing.
- Not included: card numbers (deliberately), sync between devices, a master password.

## Profiles, tab groups in the bookmarks bar, extensions
- **Profiles:** the round button right of the AI summary button. Each profile has its own data folder (Google and site logins, tabs, tab groups, bookmarks, history, passwords, settings). Open one from the button's menu; it starts in its own window. Not synced between computers.
- **Tab groups in the bookmarks bar:** every tab group shows as a chip. Filled = open, outlined = saved and closed. Click to jump to it or reopen it; right-click to close or delete.
- **Extensions:** Chrome Web Store extensions via `electron-chrome-web-store` (MIT). Electron supports only part of Chrome's extension APIs, and there is no toolbar for extension buttons yet. The fuller `electron-chrome-extensions` package is GPL-3.0, so it is not used.

## Extensions button, authenticator, default browser
- **Puzzle button** (right of the AI summary button): opens a menu over the page listing your extensions. Click one to open its popup over the page, or choose Options. Popup support is partial because Electron only implements part of Chrome's extension APIs.
- **Authenticator** (profile menu, View menu, Settings): 2-step verification codes (TOTP), encrypted like passwords, with autofill on code boxes.
- **Default browser** (Settings): macOS asks you to confirm; on Windows the button opens Default apps and you pick Sodium there.
- Tools: `tools/measure-memory.*` adds up each browser's memory for fair comparisons.

## Extension support

Chrome Web Store extensions get real browser APIs (chrome.tabs, chrome.windows, chrome.contextMenus, chrome.cookies, chrome.webNavigation, chrome.notifications) through `electron-chrome-extensions`, which is licensed GPL-3.0 (or under a paid proprietary license). Set `EXT_API_LICENSE` in `src/main.js` to match the license you use. Run `npm install` after updating. Sodium adds the APIs Electron lacks, backed by its own tabs: chrome.tabGroups, chrome.tabs.group/ungroup, groupId on every tab, chrome.downloads.download (it still asks where to save), and chrome.tabs.query also lists sleeping (unloaded) tabs. chrome.sidePanel is an empty stand-in. chrome.declarativeNetRequest, chrome.offscreen and chrome.identity are still unavailable. Extensions that block requests with chrome.webRequest do not work while the built-in ad blocker is on, because Electron allows only one webRequest listener.
