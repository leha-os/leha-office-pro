!include "WinMessages.nsh"

!define LEHA_CAPABILITIES "Software\LEHA\LEHA Office Pro\Capabilities"

!macro LEHA_PROGID Type Label
  WriteRegStr HKLM "Software\Classes\LEHA.OfficePro.${Type}" "" "${Label}"
  WriteRegStr HKLM "Software\Classes\LEHA.OfficePro.${Type}" "AllowSilentDefaultTakeOver" ""
  WriteRegStr HKLM "Software\Classes\LEHA.OfficePro.${Type}\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKLM "Software\Classes\LEHA.OfficePro.${Type}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend

!macro LEHA_EXTENSION Ext Type
  WriteRegStr HKLM "${LEHA_CAPABILITIES}\FileAssociations" ".${Ext}" "LEHA.OfficePro.${Type}"
  WriteRegBin HKLM "Software\Classes\.${Ext}\OpenWithProgids" "LEHA.OfficePro.${Type}" ""
  WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".${Ext}" ""
!macroend

!macro LEHA_UNREGISTER Ext Type
  DeleteRegValue HKLM "Software\Classes\.${Ext}\OpenWithProgids" "LEHA.OfficePro.${Type}"
  DeleteRegKey /ifempty HKLM "Software\Classes\.${Ext}\OpenWithProgids"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetRegView 64
  WriteRegStr HKLM "${LEHA_CAPABILITIES}" "ApplicationName" "LEHA Office Pro"
  WriteRegStr HKLM "${LEHA_CAPABILITIES}" "ApplicationDescription" "Vietnamese office suite for documents, spreadsheets and PDF"
  WriteRegStr HKLM "${LEHA_CAPABILITIES}" "ApplicationIcon" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKLM "Software\RegisteredApplications" "LEHA Office Pro" "${LEHA_CAPABILITIES}"
  WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "LEHA Office Pro"
  WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  !insertmacro LEHA_PROGID Word "LEHA Word document"
  !insertmacro LEHA_PROGID Excel "LEHA spreadsheet"
  !insertmacro LEHA_PROGID PDF "LEHA PDF document"
  !insertmacro LEHA_PROGID Diagram "LEHA diagram"
  !insertmacro LEHA_EXTENSION docx Word
  !insertmacro LEHA_EXTENSION xlsx Excel
  !insertmacro LEHA_EXTENSION xls Excel
  !insertmacro LEHA_EXTENSION csv Excel
  !insertmacro LEHA_EXTENSION pdf PDF
  !insertmacro LEHA_EXTENSION drawio Diagram
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  SetRegView 32
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  SetRegView 64
  !insertmacro LEHA_UNREGISTER docx Word
  !insertmacro LEHA_UNREGISTER xlsx Excel
  !insertmacro LEHA_UNREGISTER xls Excel
  !insertmacro LEHA_UNREGISTER csv Excel
  !insertmacro LEHA_UNREGISTER pdf PDF
  !insertmacro LEHA_UNREGISTER drawio Diagram
  DeleteRegKey HKLM "Software\Classes\LEHA.OfficePro.Word"
  DeleteRegKey HKLM "Software\Classes\LEHA.OfficePro.Excel"
  DeleteRegKey HKLM "Software\Classes\LEHA.OfficePro.PDF"
  DeleteRegKey HKLM "Software\Classes\LEHA.OfficePro.Diagram"
  DeleteRegKey HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  DeleteRegValue HKLM "Software\RegisteredApplications" "LEHA Office Pro"
  DeleteRegKey HKLM "${LEHA_CAPABILITIES}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  SetRegView 32
!macroend
