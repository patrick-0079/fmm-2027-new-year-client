#requires -Version 7.2
# Standard Windows Installer tables. The packaging host supplies Add-SetupTable,
# Add-SetupRow and Get-ComponentCode (a stable ID per upgrade family and name).
function Add-GardenSetupOptions {
    param(
        [Parameter(Mandatory)][string]$Product,
        [Parameter(Mandatory)][string]$EntryFile,
        [Parameter(Mandatory)][string]$InstallerKey,
        [Parameter(Mandatory)][System.Collections.IDictionary]$Properties,
        [string]$DesktopDirectory = 'DesktopFolder',
        [string]$MenuDirectory = 'ProgramMenuFolder'
    )
    $Properties.Remove('LIMITUI')
    $Properties['DefaultUIFont'] = 'GardenBody'
    $Properties['ErrorDialog'] = 'ErrorDlg'
    $Properties['SecureCustomProperties'] = 'INSTALLDIR;PREVIOUSBUILD;NEWERBUILD'
    $Properties['FolderProperty'] = 'INSTALLDIR'

    Add-SetupTable InstallUISequence 'Action:s72 Condition:S255 Sequence:I2' 'Action'
    Add-SetupTable Dialog 'Dialog:s72 HCentering:i2 VCentering:i2 Width:i2 Height:i2 Attributes:I4 Title:L128 Control_First:s50 Control_Default:S50 Control_Cancel:S50' 'Dialog'
    Add-SetupTable Control 'Dialog_:s72 Control:s50 Type:s20 X:i2 Y:i2 Width:i2 Height:i2 Attributes:I4 Property:S50 Text:L0 Control_Next:S50 Help:L50' 'Dialog_ Control'
    Add-SetupTable ControlEvent 'Dialog_:s72 Control_:s50 Event:s50 Argument:l0 Condition:S255 Ordering:I2' 'Dialog_ Control_ Event Argument Condition'
    Add-SetupTable CheckBox 'Property:s72 Value:L0' 'Property'
    Add-SetupTable EventMapping 'Dialog_:s72 Control_:s50 Event:s50 Attribute:s50' 'Dialog_ Control_ Event'
    Add-SetupTable TextStyle 'TextStyle:s72 FaceName:l32 Size:i2 Color:I4 StyleBits:I2' 'TextStyle'
    Add-SetupTable AppSearch 'Property:s72 Signature_:s72' 'Property Signature_'
    # Windows Installer joins this table even for raw registry values.
    Add-SetupTable Signature 'Signature:s72 FileName:l255 MinVersion:S20 MaxVersion:S20 MinSize:I4 MaxSize:I4 MinDate:I4 MaxDate:I4 Languages:S255' 'Signature'
    Add-SetupTable RegLocator 'Signature_:s72 Root:i2 Key:s255 Name:S255 Type:I2' 'Signature_'
    Add-SetupTable UIText 'Key:s72 Text:L255' 'Key'
    Add-SetupRow UIText @('NewFolder','新建文件夹')
    Add-SetupRow TextStyle @('GardenBody','Microsoft YaHei UI',9,$null,0)
    Add-SetupRow TextStyle @('GardenHeading','Microsoft YaHei UI',13,0x713729,1)
    Add-SetupRow TextStyle @('GardenLabel','Microsoft YaHei UI',9,0x713729,1)
    Add-SetupRow AppSearch @('INSTALLDIR','LastFolder')
    Add-SetupRow RegLocator @('LastFolder',1,$InstallerKey,'App',18)

    # Registry key paths keep shell links independent of the program files.
    # Level 1 is selected by default. Neither feature can be advertised.
    foreach ($link in @(
        @('DesktopLink',$DesktopDirectory,'创建桌面快捷方式',2),
        @('MenuLink',$MenuDirectory,'在开始菜单中添加快捷方式',1)
    )) {
        $id,$folder,$title,$level = $link
        Add-SetupRow Feature @($id,$null,$title,$null,0,$level,$null,8)
        Add-SetupRow Component @($id,(Get-ComponentCode $id),$folder,260,$null,($id+'Marker'))
        Add-SetupRow FeatureComponents @($id,$id)
        Add-SetupRow Registry @(($id+'Marker'),1,$InstallerKey,$id,'#1',$id)
        Add-SetupRow Shortcut @($id,$folder,('FMMGRDN|'+$Product),$id,('[#'+$EntryFile+']'),$null,$Product,$null,'Garden.ico',0,1,'INSTALLDIR')
        Add-SetupRow CheckBox @(('Want'+$id),'1')
    }

    function Add-Page($Name,$Height,$First,$Default,$Cancel,$Flags=3) {
        Add-SetupRow Dialog @($Name,50,50,364,$Height,$Flags,'[ProductName] 安装向导',$First,$Default,$Cancel)
    }
    function Add-Widget($Page,$Name,$Type,$X,$Y,$W,$H,$Text,$Next=$null,$Property=$null,$Flags=3) {
        Add-SetupRow Control @($Page,$Name,$Type,$X,$Y,$W,$H,$Flags,$Property,$Text,$Next,$null)
    }
    function Add-Click($Page,$Control,$Event,$Argument,$Order=1,$When='1') {
        Add-SetupRow ControlEvent @($Page,$Control,$Event,[string]$Argument,$When,$Order)
    }
    function Add-Heading($Page,$Title) {
        Add-Widget $Page Heading Text 17 12 332 23 ('{\GardenHeading}'+$Title)
        Add-Widget $Page Rule Line 0 42 364 1 $null
    }
    function Add-Cancel($Page,$Y,$Next) {
        Add-Widget $Page Cancel PushButton 279 $Y 68 19 '取消' $Next
        Add-Click $Page Cancel EndDialog Exit
    }

    # The installer selects and positions the applicable error buttons itself.
    $page = 'ErrorDlg'
    Add-Page $page 190 ErrorText $null $null 65539
    Add-Widget $page ErrorText Text 18 15 328 119 $null
    foreach ($response in @(
        @('ErrorAbort','终止'), @('ErrorCancel','取消'), @('ErrorIgnore','忽略'),
        @('ErrorNo','否'), @('ErrorOk','确定'), @('ErrorRetry','重试'), @('ErrorYes','是')
    )) {
        $id,$text=$response
        Add-Widget $page $id PushButton 146 153 72 20 $text
        Add-Click $page $id EndDialog $id
    }

    $page = 'WelcomeDlg'
    Add-Page $page 191 Next Next Cancel
    Add-Heading $page '安装 [ProductName]'
    Add-Widget $page Version Text 18 57 326 16 '{\GardenLabel}版本 [ProductVersion]   ·   Windows 64 位'
    Add-Widget $page Intro Text 18 81 326 49 '仅为当前用户安装。下一步可以选择安装位置、桌面快捷方式和开始菜单入口。更新会保留本机的游戏存档和相册。'
    Add-Widget $page Foot Line 0 145 364 1 $null
    Add-Widget $page Next PushButton 202 158 70 19 '下一步(&N)' Cancel
    Add-Cancel $page 158 Next
    # Set defaults only on entry. MigrateFeatureStates has already copied a
    # previous install's selections when it supplied these optional features.
    Add-Click $page Next '[WantDesktopLink]' 1 1 '&DesktopLink=3'
    Add-Click $page Next '[WantMenuLink]' 1 2 '&MenuLink=3'
    Add-Click $page Next NewDialog OptionsDlg 3

    $page = 'OptionsDlg'
    Add-Page $page 232 FolderLabel Install Cancel
    Add-Heading $page '安装选项'
    Add-Widget $page FolderLabel Text 18 53 322 13 '{\GardenLabel}安装位置' Folder
    Add-Widget $page Folder PathEdit 18 71 252 18 $null Browse FolderProperty 11
    Add-Widget $page Browse PushButton 276 70 71 20 '浏览(&B)…' Desktop
    Add-Widget $page Hint Text 18 94 328 18 '请选择可写入的独立文件夹，或在上方输入完整路径。'
    Add-Widget $page ShortcutLabel Text 18 117 322 14 '{\GardenLabel}快捷方式'
    Add-Widget $page Desktop CheckBox 18 135 322 16 '创建桌面快捷方式(&D)' Menu WantDesktopLink
    Add-Widget $page Menu CheckBox 18 156 322 16 '在开始菜单中添加快捷方式(&S)' Install WantMenuLink
    Add-Widget $page Foot Line 0 186 364 1 $null
    Add-Widget $page Install PushButton 202 199 70 19 '安装(&I)' Cancel
    Add-Cancel $page 199 FolderLabel
    Add-Click $page Browse SpawnDialog BrowseDlg
    Add-Click $page Install SetTargetPath INSTALLDIR 1
    Add-Click $page Install AddLocal Full 2
    Add-Click $page Install AddLocal DesktopLink 3 WantDesktopLink
    Add-Click $page Install Remove DesktopLink 4 'NOT WantDesktopLink'
    Add-Click $page Install AddLocal MenuLink 5 WantMenuLink
    Add-Click $page Install Remove MenuLink 6 'NOT WantMenuLink'
    Add-Click $page Install EndDialog Return 7

    # Indirect directory controls share one Windows Installer directory.
    # Reset restores the path on entry if the user cancels the folder picker.
    $page = 'BrowseDlg'
    Add-Page $page 273 Path Accept Cancel
    Add-Heading $page '选择安装文件夹'
    Add-Widget $page Drives DirectoryCombo 17 54 195 99 $null Up FolderProperty 393227
    Add-Widget $page Up PushButton 218 53 60 19 '上一级' New
    Add-Widget $page New PushButton 282 53 65 19 '新建文件夹' List
    Add-Widget $page List DirectoryList 17 78 330 111 $null Path FolderProperty 11
    Add-Widget $page Path PathEdit 17 196 330 19 $null Accept FolderProperty 11
    Add-Widget $page Accept PushButton 202 240 70 19 '确定' Cancel
    Add-Widget $page Cancel PushButton 279 240 68 19 '取消' Drives
    Add-Click $page Up DirectoryListUp 0
    Add-Click $page New DirectoryListNew 0
    Add-Click $page Cancel Reset 0
    Add-Click $page Cancel EndDialog Return 2
    Add-Click $page Accept SetTargetPath INSTALLDIR
    Add-Click $page Accept EndDialog Return 2

    $page = 'MaintenanceDlg'
    Add-Page $page 166 Repair Repair Cancel
    Add-Heading $page '维护 [ProductName]'
    Add-Widget $page Intro Text 18 60 327 45 '已安装此版本。可以修复程序文件，也可以卸载游戏。卸载会保留用户资料、存档和已导出的照片。'
    Add-Widget $page Repair PushButton 125 132 70 19 '修复' Remove
    Add-Widget $page Remove PushButton 202 132 70 19 '卸载' Cancel
    Add-Cancel $page 132 Repair
    Add-Click $page Repair ReinstallMode ecmus
    Add-Click $page Repair Reinstall ALL 2
    Add-Click $page Repair EndDialog Return 3
    Add-Click $page Remove Remove ALL
    Add-Click $page Remove EndDialog Return 2

    $page = 'ProgressDlg'
    Add-Page $page 150 Cancel $null Cancel 1
    Add-Heading $page '正在处理 [ProductName]'
    Add-Widget $page Status Text 18 57 326 16 '正在更新程序文件和快捷方式，请稍候。'
    Add-Widget $page Progress ProgressBar 18 79 328 12 $null
    Add-SetupRow EventMapping @($page,'Progress','SetProgress','Progress')
    Add-Cancel $page 116 Cancel

    foreach ($outcome in @(
        @('DoneDlg','操作完成','已完成对 [ProductName] 的更改。',-1),
        @('StoppedDlg','操作已取消','可以稍后重新运行安装向导。',-2),
        @('FailureDlg','未能完成操作','请检查磁盘空间和文件夹写入权限，关闭游戏后再试。',-3)
    )) {
        $page,$title,$detail,$number=$outcome
        Add-Page $page 144 Finish Finish Finish
        Add-Heading $page $title
        Add-Widget $page Note Text 18 59 328 34 $detail
        Add-Widget $page Finish PushButton 279 110 68 19 '完成' Finish
        Add-Click $page Finish EndDialog Return
        Add-SetupRow InstallUISequence @($page,$null,$number)
    }

    foreach ($step in @(
        @('FindRelatedProducts',$null,25), @('AppSearch','NOT INSTALLDIR',50), @('LaunchConditions',$null,100),
        @('CostInitialize',$null,800), @('FileCost',$null,900), @('CostFinalize',$null,1000),
        @('MigrateFeatureStates',$null,1100),
        @('WelcomeDlg','NOT Installed AND NOT REMOVE',1200),
        @('MaintenanceDlg','Installed AND NOT REMOVE AND NOT REINSTALL',1210),
        @('ProgressDlg',$null,1280), @('ExecuteAction',$null,1300)
    )) { Add-SetupRow InstallUISequence $step }
}
