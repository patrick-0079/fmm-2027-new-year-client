#requires -Version 7.2
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot '../installer.ps1')

# Exercise the MSI table generator without running Windows Installer or editing the registry.
$tables=@{}
function Add-SetupTable([string]$Name,[string]$Fields,[string]$Keys) {
    if ($tables.ContainsKey($Name)) {throw 'Duplicate MSI table'}
    $tables[$Name]=($Fields -split ' ').Count
}
$rows=@{}
function Add-SetupRow([string]$Name,[object[]]$Values) {
    if ($tables.ContainsKey($Name) -and $Values.Count -ne $tables[$Name]) {throw "Invalid $Name column count"}
    if (!$rows.ContainsKey($Name)) {$rows[$Name]=[Collections.Generic.List[object]]::new()}
    $rows[$Name].Add($Values)
}
function Get-ComponentCode([string]$Name) {return 'Component-'+$Name}
function Assert-Row([string]$Table,[scriptblock]$Filter) {
    if (@($rows[$Table] | Where-Object $Filter).Count -ne 1) {throw "Unexpected $Table record: $Filter"}
}
$properties=[ordered]@{LIMITUI='1'}
Add-GardenSetupOptions -Product 'Garden' -EntryFile 'Entry' -InstallerKey 'Software\Example' -Properties $properties
if ($properties.Contains('LIMITUI') -or 'INSTALLDIR' -notin ($properties.SecureCustomProperties -split ';')) {
    throw 'Setup must display the wizard and accept a custom installation path'
}
Assert-Row InstallUISequence {$_[0] -eq 'AppSearch' -and $_[1] -eq 'NOT INSTALLDIR' -and $_[2] -lt 800}
Assert-Row InstallUISequence {$_[0] -eq 'MigrateFeatureStates' -and $_[2] -lt 1200}
Assert-Row Control {$_[0] -eq 'OptionsDlg' -and $_[2] -eq 'PathEdit' -and $_[8] -eq 'FolderProperty'}
Assert-Row ControlEvent {$_[0] -eq 'OptionsDlg' -and $_[2] -eq 'SetTargetPath' -and $_[3] -eq 'INSTALLDIR'}
Assert-Row ControlEvent {$_[1] -eq 'Browse' -and $_[2] -eq 'SpawnDialog' -and $_[3] -eq 'BrowseDlg'}
Assert-Row ControlEvent {$_[2] -eq 'AddLocal' -and $_[3] -eq 'Full' -and $_[4] -eq '1'}
foreach ($link in @(@('DesktopLink','DesktopFolder',2),@('MenuLink','ProgramMenuFolder',1))) {
    $feature,$folder,$level=$link
    Assert-Row Feature {$_[0] -eq $feature -and $_[5] -eq $level -and $_[7] -eq 8}
    Assert-Row FeatureComponents {$_[0] -eq $feature -and $_[1] -eq $feature}
    Assert-Row Registry {$_[1] -eq 1 -and $_[5] -eq $feature}
    Assert-Row Shortcut {$_[1] -eq $folder -and $_[3] -eq $feature -and $_[4] -eq '[#Entry]' -and $_[11] -eq 'INSTALLDIR'}
    Assert-Row Control {$_[2] -eq 'CheckBox' -and $_[8] -eq ('Want'+$feature)}
    Assert-Row ControlEvent {$_[2] -eq 'AddLocal' -and $_[3] -eq $feature -and $_[4] -eq ('Want'+$feature)}
    Assert-Row ControlEvent {$_[2] -eq 'Remove' -and $_[3] -eq $feature -and $_[4] -eq ('NOT Want'+$feature)}
}
foreach ($page in $rows.Dialog) {
    foreach($item in $page[7..9]){
        if($item){Assert-Row Control {$_[0] -eq $page[0] -and $_[1] -eq $item}}
    }
}
foreach ($event in $rows.ControlEvent) {
    Assert-Row Control {$_[0] -eq $event[0] -and $_[1] -eq $event[1]}
    if ($event[2] -in 'NewDialog','SpawnDialog') {Assert-Row Dialog {$_[0] -eq $event[3]}}
}
if ($rows.Shortcut.Count -ne 2 -or $rows.CheckBox.Count -ne 2 -or $tables.ContainsKey('CustomAction')) {
    throw 'Unexpected shortcut, option or executable installer action'
}
Write-Output 'PASS native setup options, path selection, upgrade defaults, optional features and dialog navigation'
