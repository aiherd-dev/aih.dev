# Install the x64 Windows aih CLI for this user. No service or desktop app.
# Binary license: https://aiherd.dev/app-license/
# Keep variables, functions and preferences local when run via Invoke-Expression.
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $version = '6.0.14'
    $sha256 = 'e1970d94f6bff8accc929c01d6539cdca3f735616f7d9f632bb50e42e0dca248'
    $url = "https://github.com/aiherd-dev/homebrew-aiherd/releases/download/aih-windows-v$version/aih-$version-windows-x86_64.zip"

    if ($PSVersionTable.PSVersion -lt [version]'5.1' -or
        [Environment]::OSVersion.Platform -ne 'Win32NT' -or
        [Environment]::OSVersion.Version -lt [version]'10.0.17763' -or
        [Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE', 'Machine') -ne 'AMD64') {
        throw 'aih requires x64 Windows 10 (1809+) or Windows 11 and PowerShell 5.1 or newer.'
    }

    $base = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\aih-cli'
    $bin = Join-Path $base $version
    $managed = '^' + [regex]::Escape($base) + '\\\d+\.\d+\.\d+$'
    $existing = Get-Command aih -ErrorAction SilentlyContinue
    if ($existing -and ($existing.CommandType -ne 'Application' -or
            $existing.Name -ne 'aih.exe' -or (Split-Path $existing.Source) -notmatch $managed)) {
        throw "An existing command already provides aih. Run 'Get-Command aih' and use or remove that installation first."
    }

    function Get-AihCliPath([string]$current) {
        # Preserve other entries verbatim, including unexpanded registry values.
        $keep = foreach ($entry in ($current -split ';')) {
            $expanded = [Environment]::ExpandEnvironmentVariables($entry.Trim().Trim('"')).TrimEnd('\')
            if ($expanded -notmatch $managed) { $entry }
        }
        $prefix = $keep -join ';'
        if (-not $prefix) { return $bin }
        if ($prefix.EndsWith(';')) { return $prefix + $bin }
        return $prefix + ';' + $bin
    }

    $stage = Join-Path $base ('.stage-' + [guid]::NewGuid().ToString('N'))
    $zip = Join-Path $stage 'aih.zip'
    $payload = Join-Path $stage 'payload'
    $files = @('aih.exe', 'aih-tty.exe', 'aih-rdpauth.exe', 'LICENSE.txt')
    Write-Host "Downloading aih $version for Windows x64..."
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        # Some older Windows PowerShell sessions explicitly select legacy TLS.
        $protocols = [Net.ServicePointManager]::SecurityProtocol
        try {
            if ($PSVersionTable.PSEdition -eq 'Desktop' -and [int]$protocols -ne 0) {
                [Net.ServicePointManager]::SecurityProtocol = $protocols -bor [Net.SecurityProtocolType]::Tls12
            }
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
        } finally {
            if ([Net.ServicePointManager]::SecurityProtocol -ne $protocols) {
                [Net.ServicePointManager]::SecurityProtocol = $protocols
            }
        }
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha256) {
            throw 'aih download failed SHA-256 verification. Nothing was installed.'
        }
        Expand-Archive -LiteralPath $zip -DestinationPath $payload
        if (Compare-Object $files @((Get-ChildItem -LiteralPath $payload -Force).Name)) {
            throw 'Unexpected files in the aih CLI archive.'
        }
        if (Test-Path -LiteralPath $bin) {
            # A repeat install must not overwrite unrelated files or replace a running CLI.
            if (Compare-Object $files @((Get-ChildItem -LiteralPath $bin -Force).Name)) {
                throw "Unexpected contents in $bin. Inspect that folder before reinstalling."
            }
            foreach ($name in $files) {
                $expected = Get-FileHash -LiteralPath (Join-Path $payload $name)
                if ((Get-FileHash -LiteralPath (Join-Path $bin $name)).Hash -ne $expected.Hash) {
                    throw "Existing $name differs from the release. Inspect $bin before reinstalling."
                }
            }
        } else {
            [IO.Directory]::Move($payload, $bin)
        }
    } finally {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }

    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    try {
        $old = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
        $new = Get-AihCliPath $old
        if ($old -cne $new) {
            $kind = if ($key.GetValueNames() -contains 'Path') { $key.GetValueKind('Path') } else { 'ExpandString' }
            $key.SetValue('Path', $new, $kind)
        }
    } finally {
        $key.Dispose()
    }
    $env:Path = Get-AihCliPath $env:Path
    if ($old -cne $new) {
        # Tell Explorer to refresh the environment inherited by new terminals.
        try {
            if (-not ('AihCli.EnvironmentChange' -as [type])) {
                Add-Type -Namespace AihCli -Name EnvironmentChange -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern System.IntPtr SendMessageTimeout(System.IntPtr hwnd, uint msg, System.IntPtr wParam,
    string lParam, uint flags, uint timeout, out System.IntPtr result);
'@
            }
            $result = [IntPtr]::Zero
            [void][AihCli.EnvironmentChange]::SendMessageTimeout([IntPtr]0xffff, 0x1a, [IntPtr]::Zero, 'Environment', 2, 5000, [ref]$result)
        } catch {
            Write-Warning 'PATH was saved. Sign out and back in if new terminals cannot find aih.'
        }
    }
    Write-Host "Installed aih in $bin. Run aih --help to get started."
    if (-not (Get-Command ssh.exe -ErrorAction SilentlyContinue)) {
        Write-Warning 'Install Windows OpenSSH Client to use aih ssh.'
    }
}
