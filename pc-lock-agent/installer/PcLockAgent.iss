; Inno Setup script for the BookMyGame PC Lock installer.
;
; Do not compile this by hand - run tools\build-installer.ps1, which publishes
; the agent first.
;
; This installer contains no credentials. The agent asks for a setup code the
; first time it runs and fetches its own settings, which is what lets one build
; serve every cafe and be hosted as a public download.

#define AppName "BookMyGame PC Lock"
#define AppPublisher "BookMyGame"
#define AppExeName "PcLockAgent.exe"

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={sd}\BookMyGame\PcLockAgent
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputBaseFilename=BookMyGame-PC-Lock-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
; Never let Restart Manager close a returning player during an upgrade.
CloseApplications=no

; Creating a Windows account and a scheduled task both need admin.
PrivilegesRequired=admin

; No Architectures* directives on purpose. The agent itself is 64-bit, but the
; installer only copies files into {sd}\BookMyGame - it never touches Program
; Files or the 64-bit registry view, so it has no reason to care. Setting them
; only risks a version-specific quirk in whichever Inno Setup happens to be
; installed, for no benefit here.

[Files]
Source: "prepare-upgrade.ps1"; Flags: dontcopy
Source: "..\publish\{#AppExeName}";      DestDir: "{app}"; Flags: ignoreversion
Source: "..\publish\appsettings.json";   DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\install-startup.ps1";  DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\uninstall-startup.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\check-setup.ps1";      DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\update-agent.ps1";     DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\refresh-games.ps1";    DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\why-not-showing.ps1";  DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\copy-games-to-user.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\set-exit-password.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\tools\test-mode.ps1";      DestDir: "{app}"; Flags: ignoreversion

[Dirs]
; One writable folder, and only one.
;
; The agent runs as the customer, and ProgramData\BookMyGame is created by the
; SYSTEM scan, so everything in it is read-only to that account — including the
; place the game report needs to go. Granting modify on the whole folder would
; also hand the customer installed-games.json, which is a list of things the
; menu will launch, so the write is confined to a subfolder that holds nothing
; but reports.
Name: "{commonappdata}\BookMyGame"
Name: "{commonappdata}\BookMyGame\reports"; Permissions: users-modify

[Run]
; Ticked by default: the agent needs running once to ask for the setup code, and
; until that happens it locks nothing. Starting it here means the person doing
; the install can finish the job while they are still at the machine.
;
; runascurrentuser: the install folder is read-only to everyone but
; administrators (see LockDownInstallFolder), so saving the settings the setup
; code fetches needs the elevated rights this installer already has.
Filename: "{app}\{#AppExeName}"; \
  Description: "Start the lock now"; \
  Flags: postinstall nowait skipifsilent runascurrentuser

[UninstallRun]
; {sysnative} for the same reason as the install step: the uninstaller is a
; 32-bit process, and the 32-bit PowerShell is missing modules this needs.
Filename: "{sysnative}\WindowsPowerShell\v1.0\powershell.exe"; \
  Parameters: "-ExecutionPolicy Bypass -NoProfile -File ""{app}\uninstall-startup.ps1"""; \
  Flags: runhidden; RunOnceId: "RemoveStartupTask"

[Code]
var
  // The account the lock runs on is picked from a list of the PC's own
  // accounts, rather than typed. Typing it is how a cafe can end up with
  // "GamingUser" created next to the "GamingUserPC-01" account customers
  // actually sign in to, and the lock guarding an account nobody uses.
  UserPage: TInputOptionWizardPage;
  NewUserPage: TInputQueryWizardPage;
  // Which PC this is and the café's setup code, so the PC links itself to the
  // café as setup finishes: no code to type into the lock app afterwards.
  LinkPage: TInputQueryWizardPage;
  LocalUsers: TStringList;

const
  AgentTaskName = 'BookMyGame PC Lock Agent';

// Accounts Windows makes for itself. Never somebody a customer signs in as.
function IsSystemAccount(const Name: String): Boolean;
var
  Lower: String;
begin
  Lower := LowerCase(Name);
  Result := (Lower = 'defaultaccount') or (Lower = 'wdagutilityaccount') or
            (Lower = 'guest') or (Lower = 'defaultuser0');
end;

// The PC's enabled local accounts, through WMI rather than by reading the
// output of "net user", whose layout changes with the Windows language.
procedure LoadLocalUsers;
var
  Locator, Service, Users, User: Variant;
  I: Integer;
  Name: String;
begin
  LocalUsers := TStringList.Create;
  LocalUsers.Sorted := True;
  LocalUsers.Duplicates := dupIgnore;

  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Service := Locator.ConnectServer('.', 'root\CIMV2');
    Users := Service.ExecQuery(
      'SELECT Name FROM Win32_UserAccount WHERE LocalAccount = True AND Disabled = False');

    for I := 0 to Users.Count - 1 do
    begin
      User := Users.ItemIndex(I);
      Name := User.Name;
      Name := Trim(Name);
      if (Name <> '') and not IsSystemAccount(Name) then
        LocalUsers.Add(Name);
    end;
  except
    Log('Could not list the local accounts: ' + GetExceptionMessage);
  end;
end;

// Whether this account is in the local Administrators group. Found by the
// group's SID, because its name is translated on non-English Windows.
function IsLocalAdmin(const Name: String): Boolean;
var
  Locator, Service, Groups, Group, Members, Member: Variant;
  I: Integer;
  GroupName, GroupDomain, MemberName: String;
begin
  Result := False;

  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Service := Locator.ConnectServer('.', 'root\CIMV2');
    Groups := Service.ExecQuery(
      'SELECT Name, Domain FROM Win32_Group WHERE LocalAccount = True AND SID = ''S-1-5-32-544''');

    if Groups.Count = 0 then
      Exit;

    Group := Groups.ItemIndex(0);
    GroupName := Group.Name;
    GroupDomain := Group.Domain;
    Members := Service.ExecQuery(
      'ASSOCIATORS OF {Win32_Group.Domain=''' + GroupDomain + ''',Name=''' + GroupName + '''} ' +
      'WHERE AssocClass=Win32_GroupUser Role=GroupComponent ResultClass=Win32_UserAccount');

    for I := 0 to Members.Count - 1 do
    begin
      Member := Members.ItemIndex(I);
      MemberName := Member.Name;
      if CompareText(MemberName, Name) = 0 then
      begin
        Result := True;
        Exit;
      end;
    end;
  except
    Log('Could not check whether ' + Name + ' is an administrator: ' + GetExceptionMessage);
  end;
end;

// The account an earlier install set the lock up for, read off its startup
// task. Lets an install that remembers nothing - one from before this page
// existed - keep the lock on the account it was already on.
function UserFromExistingTask: String;
var
  OutFile: String;
  ResultCode: Integer;
  Text: AnsiString;
  Slash: Integer;
begin
  Result := '';
  OutFile := ExpandConstant('{tmp}\lock-task-user.txt');

  Exec(ExpandConstant('{sysnative}\WindowsPowerShell\v1.0\powershell.exe'),
    '-ExecutionPolicy Bypass -NoProfile -Command "' +
    '(Get-ScheduledTask -TaskName ''' + AgentTaskName + ''' -ErrorAction SilentlyContinue).Principal.UserId ' +
    '| Out-File -Encoding ascii -FilePath ''' + OutFile + '''"',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode);

  if LoadStringFromFile(OutFile, Text) then
  begin
    Result := Trim(String(Text));

    // "PC-03\GamingUser" - only the account name is wanted.
    Slash := Pos('\', Result);
    while Slash > 0 do
    begin
      Result := Copy(Result, Slash + 1, Length(Result));
      Slash := Pos('\', Result);
    end;
  end;
end;

// A first guess at the PC number from the Windows name: "PC5", "PC-05" and
// "GAMING-PC-12" give 5, 5 and 12. Empty when the name ends in no number.
function GuessPcNumber(const Name: String): String;
var
  I, N: Integer;
  Digits: String;
begin
  Digits := '';
  I := Length(Name);
  while (I > 0) and not ((Name[I] >= '0') and (Name[I] <= '9')) do
    I := I - 1;
  while (I > 0) and (Name[I] >= '0') and (Name[I] <= '9') and (Length(Digits) < 2) do
  begin
    Digits := Name[I] + Digits;
    I := I - 1;
  end;
  N := StrToIntDef(Digits, 0);
  if (N >= 1) and (N <= 99) then
    Result := IntToStr(N)
  else
    Result := '';
end;

// The PC number typed on the Link this PC page, or 0 when it is not 1 to 99.
function PcNumberTyped: Integer;
begin
  Result := StrToIntDef(Trim(LinkPage.Values[0]), 0);
  if (Result < 1) or (Result > 99) then
    Result := 0;
end;

procedure InitializeWizard;
var
  I, Preselect: Integer;
  Previous: String;
begin
  if WizardSilent then Exit;
  LoadLocalUsers;

  UserPage := CreateInputOptionPage(wpSelectDir,
    'Customer account',
    'Which Windows account should the lock run on?',
    'Pick the account customers sign in to. The lock runs only for that account,' + #13#10 +
    'so your own account keeps a normal Windows and you can always manage this PC.' + #13#10 + #13#10 +
    'Do not pick your own administrator account. The account will have no' + #13#10 +
    'Windows password, so customers sign in with one click.',
    True, False);

  for I := 0 to LocalUsers.Count - 1 do
    UserPage.Add(LocalUsers[I]);

  UserPage.Add('Create a new account...');

  NewUserPage := CreateInputQueryPage(UserPage.ID,
    'Customer account',
    'Name the new account',
    'It is created as a standard (non-administrator) account with no password,' + #13#10 +
    'which is what stops customers installing software or getting past the lock.');
  NewUserPage.Add('New account name:', False);
  NewUserPage.Values[0] := 'GamingUser';

  // Which one starts selected. This is also the answer for a silent install -
  // the self-updater's - which never shows this page, so it has to be the
  // account the lock is already on, never a guess.
  //   1. what this installer was told last time
  //   2. whoever the existing startup task runs as
  //   3. an account called GamingUser
  //   4. otherwise, a new one
  Previous := GetPreviousData('GamingUser', '');
  if Previous = '' then
    Previous := UserFromExistingTask;
  if Previous = '' then
    Previous := 'GamingUser';

  Preselect := LocalUsers.Count;
  for I := 0 to LocalUsers.Count - 1 do
    if CompareText(LocalUsers[I], Previous) = 0 then
      Preselect := I;

  UserPage.SelectedValueIndex := Preselect;

  LinkPage := CreateInputQueryPage(NewUserPage.ID,
    'Link this PC',
    'Which PC is this?',
    'Type this PC''s number as it should show in your owner dashboard (PC 5 is 5),' + #13#10 +
    'and the setup code from the Stations tab of your dashboard.' + #13#10 +
    'One code works on every PC for a day.' + #13#10 + #13#10 +
    'Leave the code empty to do this later in the lock app.');
  LinkPage.Add('PC number (1 to 99):', False);
  LinkPage.Add('Setup code:', False);
  LinkPage.Values[0] := GuessPcNumber(GetComputerNameString);

  if Preselect = LocalUsers.Count then
    NewUserPage.Values[0] := Previous;
end;

function CreatingNewUser: Boolean;
begin
  Result := UserPage.SelectedValueIndex >= LocalUsers.Count;
end;

function GamingUser: String;
begin
  if CreatingNewUser then
    Result := Trim(NewUserPage.Values[0])
  else
    Result := LocalUsers[UserPage.SelectedValueIndex];
end;

// This PC's settings from an earlier setup, kept across updates.
function AlreadyLinked: Boolean;
begin
  Result := FileExists(ExpandConstant('{app}\appsettings.Local.json'));
end;

// "5" from this PC's saved "stationId": "pc-05". Empty when there is none.
function LinkedPcNumber: String;
var
  Text: AnsiString;
  Rest: String;
  P: Integer;
begin
  Result := '';
  if not LoadStringFromFile(ExpandConstant('{app}\appsettings.Local.json'), Text) then Exit;
  Rest := String(Text);
  P := Pos('"stationId"', Rest);
  if P = 0 then Exit;
  Rest := Copy(Rest, P + Length('"stationId"'), Length(Rest));
  P := Pos('"', Rest);
  if P = 0 then Exit;
  Rest := Copy(Rest, P + 1, Length(Rest));
  P := Pos('"', Rest);
  if P = 0 then Exit;
  Result := GuessPcNumber(Copy(Rest, 1, P - 1));
end;

// The Link page is shown on a linked PC too, because it is the only way to
// give one a new token after the website's keys change. Its own number is
// filled in, and an empty code leaves the PC exactly as it is.
procedure CurPageChanged(CurPageID: Integer);
var
  Number: String;
begin
  if WizardSilent then Exit;
  if (CurPageID = LinkPage.ID) and AlreadyLinked then
  begin
    LinkPage.SubCaptionLabel.Caption :=
      'This PC is already linked. Leave the code empty to keep it as it is.' + #13#10 + #13#10 +
      'To link it again, type a setup code from the Stations tab of your dashboard.';
    Number := LinkedPcNumber;
    if (Number <> '') and (Trim(LinkPage.Values[1]) = '') then
      LinkPage.Values[0] := Number;
  end;
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := False;
  if WizardSilent then Exit;
  if PageID = NewUserPage.ID then
    Result := not CreatingNewUser;
end;

// Characters Windows refuses in an account name.
function IsValidAccountName(const Name: String): Boolean;
var
  I: Integer;
begin
  Result := (Name <> '') and (Length(Name) <= 20);
  for I := 1 to Length(Name) do
    if Pos(Name[I], '"/\[]:;|=,+*?<>@') > 0 then
      Result := False;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;

  if WizardSilent then Exit;
  if CurPageID = LinkPage.ID then
  begin
    if (Trim(LinkPage.Values[1]) <> '') and (PcNumberTyped = 0) then
    begin
      MsgBox('Please type this PC''s number, from 1 to 99. PC 5 is 5.', mbError, MB_OK);
      Result := False;
      Exit;
    end;
  end;

  if (CurPageID = NewUserPage.ID) and not IsValidAccountName(Trim(NewUserPage.Values[0])) then
  begin
    MsgBox('Please enter an account name of up to 20 letters or numbers, without' + #13#10 +
           'any of these: " / \ [ ] : ; | = , + * ? < > @', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  // An administrator can switch the lock off, so a customer on one is not
  // really locked. And if it is the owner's own account, the owner gets the
  // lock screen every time they sign in.
  if (CurPageID = UserPage.ID) and not CreatingNewUser and IsLocalAdmin(GamingUser) then
  begin
    Result := MsgBox('"' + GamingUser + '" is an administrator account.' + #13#10 + #13#10 +
                     'Anyone using it can remove the lock, and if it is your own account' + #13#10 +
                     'you will see the lock screen every time you sign in.' + #13#10 + #13#10 +
                     'Use it anyway?', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
  end;
end;

// Remembered for the next install, so the self-updater - which runs silently
// and never shows the account page - keeps the lock on the same account.
procedure RegisterPreviousData(PreviousDataKey: Integer);
begin
  if WizardSilent then
  begin
    SetPreviousData(PreviousDataKey, 'GamingUser', GetPreviousData('GamingUser', ''));
    Exit;
  end;
  SetPreviousData(PreviousDataKey, 'GamingUser', GamingUser);
end;

{ Runs a command and waits, returning False if it could not be started. }
function RunHidden(const FileName, Params: String; var ResultCode: Integer): Boolean;
begin
  Result := Exec(FileName, Params, '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

{ Runs a command line through cmd, with the quoting cmd actually requires.

  cmd /? spells out the rule, and it is a trap: quotes on the command line are
  preserved only when there are EXACTLY TWO of them. With more than two, cmd
  strips the leading quote and the last quote and runs whatever is left.

  This command has ten. Stripping the first and last turned the program name
  into

    C:\...\powershell.exe -ExecutionPolicy Bypass -NoProfile -File

  - everything up to the next quote, taken as one filename - which does not
  exist, so cmd exited 1 without ever starting PowerShell. install-startup.ps1
  had never run on any machine; the "startup setup reported a problem" dialog
  was cmd failing to find a program, and several rounds of fixes went into a
  script that was never being executed.

  The documented workaround is one extra pair of quotes around the whole thing.
  cmd removes exactly that pair and the real command survives.

  The net user calls above never hit this, because their command line starts
  with a letter rather than a quote - which is precisely why creating the
  account worked while registering the task never did. }
function RunViaCmd(const CommandLine: String; var ResultCode: Integer): Boolean;
begin
  Result := RunHidden(ExpandConstant('{cmd}'), '/C "' + CommandLine + '"', ResultCode);
end;

{ Everything the post-install steps do is written here. Without it a failure
  surfaces as a bare exit code with no way to tell what went wrong, since these
  run hidden. }
function SetupLogPath: String;
begin
  Result := ExpandConstant('{app}\install-log.txt');
end;

{ The last few lines of the install log, for putting in the failure message.

  Pointing at a file was not enough. Three releases were spent guessing at a
  cause because the only thing anyone ever saw - and the only thing that ever
  reached me - was "code 1" and the path to a file nobody opened. The error
  belongs on the screen the person is already looking at. }
function TailOfSetupLog(HowMany: Integer): String;
var
  Lines: TArrayOfString;
  Total, First, I: Integer;
begin
  Result := '';

  if not LoadStringsFromFile(SetupLogPath, Lines) then
    Exit;

  Total := GetArrayLength(Lines);
  First := Total - HowMany;
  if First < 0 then
    First := 0;

  for I := First to Total - 1 do
    if Trim(Lines[I]) <> '' then
      Result := Result + Lines[I] + #13#10;
end;

function PowerShellPath: String;
begin
  Result := ExpandConstant('{sysnative}\WindowsPowerShell\v1.0\powershell.exe');
end;

{ Whether a local account of this name exists. }
function AccountExists(const Name: String): Boolean;
var
  ResultCode: Integer;
begin
  Result := RunViaCmd('net user "' + Name + '" >nul 2>&1', ResultCode) and (ResultCode = 0);
end;

{ Creates the customer account, and makes sure it worked.

  The result of net user used to be discarded, on the reasoning that "already
  exists" is a failure code worth ignoring. It is - but it is not the only one,
  and throwing the result away threw away the others with it.

  The one that matters: net user X /add makes an account with a blank password,
  and a PC whose policy sets a minimum password length refuses it outright.
  Nothing was created, nothing was reported, and the next step - which cannot
  bind a task to an account that does not exist - failed with the exit code the
  person installing has been staring at for several releases.

  So the account is verified rather than assumed, tried a second way if the
  first is refused, and the reason is put on screen if both fail. }
procedure EnsureGamingAccount;
var
  ResultCode: Integer;
begin
  // An account picked from the list already exists; only a new one is made.
  if AccountExists(GamingUser) then
    Exit;

  RunViaCmd('net user "' + GamingUser + '" /add >> "' + SetupLogPath + '" 2>&1', ResultCode);

  if not AccountExists(GamingUser) then
    { New-LocalUser -NoPassword marks the account as not requiring one, which
      some policies accept where a blank password is refused. A different
      route, not a retry of the same one. }
    RunViaCmd('"' + PowerShellPath + '" -ExecutionPolicy Bypass -NoProfile -Command ' +
              '"New-LocalUser -Name '''' + GamingUser + '''' -NoPassword -AccountNeverExpires | Out-Null" ' +
              '>> "' + SetupLogPath + '" 2>&1', ResultCode);

  if not AccountExists(GamingUser) then
  begin
    MsgBox('Could not create the Windows account "' + GamingUser + '".' + #13#10 + #13#10 +
           'This is usually the PC''s password policy refusing an account that' + #13#10 +
           'has no password. Create the account yourself, then run the installer' + #13#10 +
           'again and untick "Create the account if missing".' + #13#10 + #13#10 +
           'What Windows said:' + #13#10 + #13#10 +
           TailOfSetupLog(8), mbError, MB_OK);
    Exit;
  end;

  RunViaCmd('net localgroup Users "' + GamingUser + '" /add >> "' + SetupLogPath + '" 2>&1', ResultCode);
end;

// Whether the Microsoft Edge WebView2 runtime is installed, which the new
// kiosk screen is drawn with. Without it the lock shows its old built-in screen.
function WebView2Installed: Boolean;
var
  Version: String;
begin
  Result :=
    (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) and (Version <> '') and (Version <> '0.0.0.0')) or
    (RegQueryStringValue(HKLM, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version) and (Version <> '') and (Version <> '0.0.0.0')) or
    // Installed without that key (by Windows itself, or an older Edge): its
    // program folder is there all the same.
    DirExists(ExpandConstant('{commonpf32}\Microsoft\EdgeWebView\Application')) or
    DirExists(ExpandConstant('{commonpf64}\Microsoft\EdgeWebView\Application'));
end;

// Installs WebView2 from Microsoft when it is missing. Never fatal: the lock
// still works on its built-in screen, and the dashboard says why.
procedure EnsureWebView2;
var
  ResultCode: Integer;
  Bootstrapper: String;
begin
  if WebView2Installed then Exit;
  Log('WebView2 is not installed; installing it for the kiosk screen.');
  Bootstrapper := ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe');
  RunViaCmd('"' + PowerShellPath + '" -NoProfile -ExecutionPolicy Bypass -Command "' +
    '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; ' +
    'Invoke-WebRequest -UseBasicParsing -TimeoutSec 120 -Uri https://go.microsoft.com/fwlink/p/?LinkId=2124703 -OutFile ''' + Bootstrapper + '''" ' +
    '>> "' + SetupLogPath + '" 2>&1', ResultCode);
  // Five minutes at most: Microsoft's installer can wait forever on a PC that
  // cannot reach its servers, and that would hold this whole setup.
  if FileExists(Bootstrapper) then
    RunViaCmd('"' + PowerShellPath + '" -NoProfile -ExecutionPolicy Bypass -Command "' +
      '$p = Start-Process -FilePath ''' + Bootstrapper + ''' -ArgumentList ''/silent'',''/install'' -PassThru; ' +
      'if (-not $p.WaitForExit(300000)) { Stop-Process -Id $p.Id -Force; Write-Output ''WebView2 install stopped after 5 minutes.'' }" ' +
      '>> "' + SetupLogPath + '" 2>&1', ResultCode);
  if not WebView2Installed then
    Log('WebView2 could not be installed; the lock will use its built-in screen.');
end;

// The customer account has no Windows password, so it signs in with one
// click, and its user cannot add one - a password a customer set would lock
// the cafe out of its own PC. A new account is created without one; an
// existing account chosen in setup has its password removed. Not on silent
// self-updates, which leave the account as it is.
procedure ClearCustomerPassword;
var
  ResultCode: Integer;
begin
  if not AccountExists(GamingUser) then
    Exit;

  if not WizardSilent then
    if not Exec(ExpandConstant('{sys}\net.exe'), 'user "' + GamingUser + '" ""',
                '', SW_HIDE, ewWaitUntilTerminated, ResultCode) or (ResultCode <> 0) then
      Log('Could not remove the customer account password (code ' + IntToStr(ResultCode) + ').')
    else
      Log('Customer account has no password.');

  Exec(ExpandConstant('{sys}\net.exe'), 'user "' + GamingUser + '" /passwordchg:no /passwordreq:no',
       '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure InstallStartupTask;
var
  ResultCode: Integer;
  CopyResult: Integer;
begin
  { Routed through cmd so the script's own output lands in the log. Running
    powershell.exe directly would discard it, which is what made an earlier
    failure impossible to diagnose. }
  // Written with // rather than { }: Pascal brace comments do not nest, so the
  // closing brace of a constant like {sysnative} ends the comment early and the
  // prose after it is compiled as code. That is what broke this build once.
  //
  // {sysnative} rather than plain powershell.exe: this installer is a 32-bit
  // process, so an unqualified name resolves to the 32-bit PowerShell, which is
  // missing modules the script needs. On 32-bit Windows {sysnative} is simply
  // {sys}, so this is safe either way.
  if not RunViaCmd(
    '"' + ExpandConstant('{sysnative}\WindowsPowerShell\v1.0\powershell.exe') +
    '" -ExecutionPolicy Bypass -NoProfile -File "' +
    ExpandConstant('{app}\install-startup.ps1') +
    '" -ExePath "' + ExpandConstant('{app}\{#AppExeName}') +
    '" -GamingUser "' + GamingUser + '" >> "' + SetupLogPath + '" 2>&1', ResultCode) then
  begin
    MsgBox('Could not run the startup setup. The lock is installed but will not' + #13#10 +
           'start on its own. Run install-startup.ps1 from the install folder as' + #13#10 +
           'an administrator to finish.', mbError, MB_OK);
    Exit;
  end;

  if ResultCode <> 0 then
    MsgBox('The startup setup reported a problem (code ' + IntToStr(ResultCode) + ').' + #13#10 +
           'The lock may not start on its own until that is fixed.' + #13#10 + #13#10 +
           'What went wrong:' + #13#10 + #13#10 +
           TailOfSetupLog(14) + #13#10 +
           'Full log: ' + SetupLogPath, mbError, MB_OK);

  // Put the games on the customer desktop, and a way back into the lock.
  //
  // The menu is that desktop, so without this a fresh install ends with an
  // empty menu and somebody has to know to run a script. This also drops a
  // "Lock this PC" shortcut there, which is the way back after quitting with
  // the password.
  //
  // Never fatal. On a brand new account, which has no profile until it first
  // signs in, the games wait in ProgramData and the lock puts them on its own
  // desktop at that first sign-in.
  RunViaCmd(
    '"' + ExpandConstant('{sysnative}\WindowsPowerShell\v1.0\powershell.exe') +
    '" -ExecutionPolicy Bypass -NoProfile -File "' +
    ExpandConstant('{app}\copy-games-to-user.ps1') +
    '" -GamingUser "' + GamingUser +
    '" -InstallDir "' + ExpandConstant('{app}') +
    '" >> "' + SetupLogPath + '" 2>&1', CopyResult);

  // A new account is no longer a failure here: its games wait and go on its
  // desktop at its first sign-in. Only a real error is worth a box, and even
  // then the scheduled copy tries again every 30 minutes.
  if CopyResult <> 0 then
    Log('Copying the games reported code ' + IntToStr(CopyResult) +
        '; the scheduled copy will try again. Details in ' + SetupLogPath);
end;

// Makes the install folder read-only to customers.
//
// A folder made directly under C:\ inherits "Authenticated Users: Modify" from
// the drive itself, so until this ran every signed-in account - the customer's
// included - could edit appsettings.Local.json, swap the game list, or rename
// PcLockAgent.exe and put something else in its place for the startup task to
// run. The lock is only as strong as this folder.
//
// /inheritance:r drops what came from C:\, then the three grants put back what
// is needed: SYSTEM (the updater) and Administrators can change anything, and
// Users can read and run, which is all the agent needs while it is running as
// the customer. Files inside follow the folder.
//
// Applied on every install, so an update fixes a PC installed before this.
procedure LockDownInstallFolder;
var
  ResultCode: Integer;
begin
  RunViaCmd(
    '"' + ExpandConstant('{sys}\icacls.exe') + '" "' + ExpandConstant('{app}') + '"' +
    ' /inheritance:r' +
    ' /grant:r *S-1-5-18:(OI)(CI)F' +
    ' /grant:r *S-1-5-32-544:(OI)(CI)F' +
    ' /grant:r *S-1-5-32-545:(OI)(CI)RX' +
    ' /Q >> "' + SetupLogPath + '" 2>&1', ResultCode);

  if ResultCode <> 0 then
    MsgBox('Could not make the install folder read-only (code ' + IntToStr(ResultCode) + ').' + #13#10 +
           'The lock works, but a customer account may be able to change its settings.' + #13#10 + #13#10 +
           'What Windows said:' + #13#10 + #13#10 +
           TailOfSetupLog(6), mbError, MB_OK);
end;

// Links the PC with the number and code from the Link this PC page, through
// the agent itself so there is one way of doing it. Setup is elevated, which
// saving the settings into the install folder needs.
procedure LinkThisPc;
var
  ResultCode: Integer;
  ResultFile: String;
  Answer: AnsiString;
  WasLinked: Boolean;
  Next: String;
begin
  if (PcNumberTyped = 0) or (Trim(LinkPage.Values[1]) = '') then
    Exit;

  WasLinked := AlreadyLinked;
  ResultFile := ExpandConstant('{commonappdata}\BookMyGame\enroll-result.txt');
  DeleteFile(ResultFile);

  WizardForm.StatusLabel.Caption := 'Linking this PC to your café...';
  if not Exec(ExpandConstant('{app}\{#AppExeName}'),
              '--enroll "' + Trim(LinkPage.Values[1]) + '" ' + IntToStr(PcNumberTyped),
              '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    ResultCode := -1;

  if not LoadStringFromFile(ResultFile, Answer) then
    Answer := 'The lock app did not say what happened.';

  if ResultCode = 0 then
    MsgBox('This PC is linked as PC ' + IntToStr(PcNumberTyped) + '.' + #13#10 +
           'It shows in the Stations tab of your owner dashboard once the lock starts.',
           mbInformation, MB_OK)
  else
  begin
    if WasLinked then
      Next := 'It keeps its old link. Run this installer again to try once more.'
    else
      Next := 'The lock app will ask for the PC number and code when it starts.';
    MsgBox('Could not link this PC:' + #13#10 + #13#10 + String(Answer) + #13#10 + #13#10 +
           Next, mbError, MB_OK);
  end;
end;

// The watchdog task starts the lock again within a minute of it stopping, so
// an update that stopped it found PcLockAgent.exe running again part way
// through copying, could not replace it, and gave up (exit code 5). Setup
// therefore holds the watchdog and the lock's own task off while it copies,
// and DeinitializeSetup always lets them go again - even if setup fails - so
// a PC is never left without its lock.
var
  LockTasksPaused: Boolean;

procedure SetLockTasks(const Enable: Boolean);
var
  ResultCode: Integer;
  Switch: String;
begin
  if Enable then Switch := '/ENABLE' else Switch := '/DISABLE';
  RunViaCmd('schtasks /Change /TN "BookMyGame PC Lock Watchdog" ' + Switch + ' >nul 2>&1', ResultCode);
  RunViaCmd('schtasks /Change /TN "BookMyGame PC Lock Agent" ' + Switch + ' >nul 2>&1', ResultCode);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  if WizardSilent then ExtractTemporaryFile('prepare-upgrade.ps1');
  Log('Step: pausing the lock to replace its files');
  SetLockTasks(False);
  LockTasksPaused := True;
  if WizardSilent then
  begin
    Log('Step: checking kiosk account, boot request and session');
    if not RunHidden(PowerShellPath, '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' +
      ExpandConstant('{tmp}\prepare-upgrade.ps1') + '" -Exe "' +
      ExpandConstant('{app}\{#AppExeName}') + '"', ResultCode) or (ResultCode <> 0) then
    begin
      Result := 'Upgrade deferred. Check ProgramData\BookMyGame\upgrade-detail.log';
      Log('Step: ' + Result + ' (' + IntToStr(ResultCode) + ')');
      Exit;
    end;
    if CheckForMutexes('Global\BookMyGame.PcLockAgent') then
      Result := 'Kiosk running. Retry while idle.';
    Exit;
  end;
  RunViaCmd('taskkill /F /T /IM PcLockAgent.exe >nul 2>&1', ResultCode);
  Sleep(2000);
  // Once more, for a copy started just before the watchdog was held off.
  RunViaCmd('taskkill /F /T /IM PcLockAgent.exe >nul 2>&1', ResultCode);
  Sleep(1000);
end;

procedure DeinitializeSetup;
begin
  if LockTasksPaused then
    SetLockTasks(True);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  // Each step named in the setup log: the updater reports its last line, so
  // an update that stops says where.
  if CurStep = ssPostInstall then
  begin
    if WizardSilent then
    begin
      Log('Updated files only. Keeping existing account, enrollment and scheduled tasks.');
      Exit;
    end;
    Log('Step: linking this PC');
    LinkThisPc;
    Log('Step: locking down the install folder');
    LockDownInstallFolder;
    Log('Step: customer account');
    EnsureGamingAccount;
    ClearCustomerPassword;
    Log('Step: WebView2');
    EnsureWebView2;
    Log('Step: startup task and games');
    InstallStartupTask;
    Log('Step: done');
  end;
end;
