Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath ./meet.sqlite) -or $args -contains "--reset") {
    $secret = Read-Host 'Choose an admin password (12+ characters)' -AsSecureString
    $env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
}
try {
    if ($env:ADMIN_PASSWORD -and $env:ADMIN_PASSWORD.Length -lt 12) { throw "Use at least 12 characters" }
    if ($args -contains "--reset") { node server.mjs --reset } else { node server.mjs }
} finally {
    Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
}

