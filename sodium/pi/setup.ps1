# Pi setup for Sodium (Windows): the most used Pi extensions, and Playwright through the MCP adapter.
$env:Path = "$env:USERPROFILE\.pi\bin;$env:APPDATA\npm;$env:Path"
if (-not (Get-Command pi -ErrorAction SilentlyContinue)) { Write-Host 'Pi is not installed. Start the terminal with Pi first (it offers to install it).'; return }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Write-Host 'Pi packages and Playwright need Node.js: https://nodejs.org'; return }

Write-Host '== Pi extensions (the most downloaded on pi.dev/packages) =='
foreach ($pkg in 'pi-mcp-adapter', 'pi-web-access', 'pi-subagents') {
  $a = Read-Host "Install $pkg? [Y/n]"
  if ($a -match '^[nN]') { continue }
  pi install "npm:$pkg"
}

Write-Host ''
Write-Host '== Playwright (browser automation through pi-mcp-adapter) =='
$pw = Read-Host 'Add the Playwright MCP server and download its Chromium (about 150 MB)? [Y/n]'
if ($pw -match '^[nN]') { Write-Host 'Skipped Playwright. Restart Pi (or type /reload).'; return }

$cfg = Join-Path $env:USERPROFILE '.config\mcp\mcp.json'      # the shared MCP file pi-mcp-adapter reads
New-Item -ItemType Directory -Force -Path (Split-Path $cfg) | Out-Null
$server = [ordered]@{ command = 'npx'; args = @('-y', '@playwright/mcp@latest', '--browser', 'chromium'); lifecycle = 'lazy' }
if (-not (Test-Path $cfg)) {
  @{ mcpServers = @{ playwright = $server } } | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 $cfg
  Write-Host "  wrote $cfg"
} elseif ((Get-Content $cfg -Raw) -match '"playwright"') {
  Write-Host "  $cfg already has a playwright server, left as it is."
} else {
  try {
    $j = Get-Content $cfg -Raw | ConvertFrom-Json
    Copy-Item $cfg "$cfg.bak" -Force
    if (-not $j.mcpServers) { $j | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) }
    $j.mcpServers | Add-Member -NotePropertyName playwright -NotePropertyValue ([pscustomobject]$server) -Force
    $j | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 $cfg
    Write-Host "  added playwright to $cfg (backup: $cfg.bak)"
  } catch { Write-Host "  $cfg is not plain JSON, so it was not changed. Add the playwright server by hand." }
}
Write-Host '  downloading Chromium for Playwright...'
npx -y playwright install chromium
Write-Host ''
Write-Host 'Done. Restart Pi (or type /reload). Ask it to use the playwright tools to open a page.'
