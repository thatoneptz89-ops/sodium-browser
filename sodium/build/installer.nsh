; Registers Sodium as a browser Windows can offer in Settings > Default apps (per-user, no admin needed).
; Windows does not let an app make itself the default silently: the user picks it in Settings.
!macro customInstall
  DeleteRegKey HKCU "Software\Classes\GXLiteURL"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\GX Lite"
  DeleteRegValue HKCU "Software\RegisteredApplications" "GX Lite"
  WriteRegStr HKCU "Software\Classes\SodiumURL" "" "Sodium URL"
  WriteRegStr HKCU "Software\Classes\SodiumURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\SodiumURL\DefaultIcon" "" "$INSTDIR\Sodium.exe,0"
  WriteRegStr HKCU "Software\Classes\SodiumURL\shell\open\command" "" '"$INSTDIR\Sodium.exe" "%1"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium" "" "Sodium"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\DefaultIcon" "" "$INSTDIR\Sodium.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\shell\open\command" "" '"$INSTDIR\Sodium.exe"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\Capabilities" "ApplicationName" "Sodium"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\Capabilities" "ApplicationDescription" "A small, fast web browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\Capabilities" "ApplicationIcon" "$INSTDIR\Sodium.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\Capabilities\URLAssociations" "http" "SodiumURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Sodium\Capabilities\URLAssociations" "https" "SodiumURL"
  WriteRegStr HKCU "Software\RegisteredApplications" "Sodium" "Software\Clients\StartMenuInternet\Sodium\Capabilities"
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\SodiumURL"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Sodium"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Sodium"
!macroend
