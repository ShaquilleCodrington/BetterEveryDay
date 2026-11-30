; ======================================================
; installer.nsh                  (added 2026-11-29)
; ------------------------------------------------------
; Extra steps for the Windows installer. electron-builder
; includes this file automatically.
; ======================================================

; 2026-11-29: Removes a leftover Android build folder that an older version
; installed. One file inside it had a 260-character path, over the Windows
; limit of 259. The "\\?\" prefix lets Windows delete paths that long.
; The app does not use this folder.
!macro customInit
    nsExec::Exec '"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$INSTDIR\resources\app.asar.unpacked"'
    Pop $0
!macroend

; 2026-11-29: Runs after this installer has tried to uninstall the old version.
; $R0 is the old uninstaller's result (0 means it worked). Without this macro,
; any other result stops the update with "Failed to uninstall old application
; files: 2". With it, the installer carries on and installs over the old files.
; The result is written to %APPDATA%\BetterEveryDay\logs\installer.log.
!macro customUnInstallCheck
    Push $1
    CreateDirectory "$APPDATA\BetterEveryDay\logs"
    ClearErrors
    FileOpen $1 "$APPDATA\BetterEveryDay\logs\installer.log" a
    ${IfNot} ${Errors}
        FileSeek $1 0 END
        FileWrite $1 "Installing ${VERSION} into $INSTDIR. Old uninstaller result: $R0$\r$\n"
        FileClose $1
    ${EndIf}
    Pop $1
    ClearErrors
!macroend