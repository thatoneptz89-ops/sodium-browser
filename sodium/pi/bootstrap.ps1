# Sodium terminal start-up for Pi (Windows): finds pi, offers to install it with npm if missing, then runs it.
$env:Path = "$env:USERPROFILE\.pi\bin;$env:APPDATA\npm;$env:Path"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$mark = Join-Path $env:USERPROFILE '.pi\agent\.gx-lite-setup-offered'

if (-not (Get-Command pi -ErrorAction SilentlyContinue)) {
  Write-Host 'Pi is not installed yet (https://pi.dev).'
  Write-Host 'Install with:  npm install -g @earendil-works/pi-coding-agent'
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Write-Host 'That needs Node.js first: https://nodejs.org'; return }
  $a = Read-Host 'Install Pi now with npm? [Y/n]'
  if ($a -match '^[nN]') { Write-Host 'Skipped.'; return }
  npm install -g '@earendil-works/pi-coding-agent'
  $env:Path = "$env:APPDATA\npm;$env:Path"
  if (-not (Get-Command pi -ErrorAction SilentlyContinue)) { Write-Host 'Pi was installed but is not on the PATH yet. Press Restart in the terminal.'; return }
}

if (-not (Test-Path $mark)) {
  New-Item -ItemType Directory -Force -Path (Split-Path $mark) | Out-Null
  New-Item -ItemType File -Force -Path $mark | Out-Null
  Write-Host 'Pi works on its own. Want the popular extras too?'
  Write-Host '  - pi-mcp-adapter, pi-web-access, pi-subagents'
  Write-Host '  - Playwright browser automation (through the MCP adapter)'
  $yn = Read-Host 'Set them up now? [y/N]'
  if ($yn -match '^[yY]') { & (Join-Path $here 'setup.ps1') } else { Write-Host 'Skipped. The "Pi setup" button in the terminal does this later.' }
}
pi @args
