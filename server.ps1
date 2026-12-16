# Dependency-free static file server for local preview (ASCII only).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File server.ps1
$ErrorActionPreference = 'Stop'
$port = 8765
$rootFull = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '\'))

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.mjs'  = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.gif'  = 'image/gif'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.wasm' = 'application/wasm'
  '.onnx' = 'application/octet-stream'
  '.txt'  = 'text/plain; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
  '.ttf'  = 'font/ttf'
  '.woff' = 'font/woff'
  '.woff2'= 'font/woff2'
}

try {
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://127.0.0.1:$port/")
  $listener.Start()
} catch {
  Write-Output "PORT-ERROR: $($_.Exception.Message)"
  Read-Host 'Press Enter to exit'
  exit 1
}

Write-Output "Serving: $rootFull"
Write-Output "URL:     http://127.0.0.1:$port/index.html"
Write-Output 'Close this window to stop the site.'

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $rawPath = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($rawPath -eq '/') { $rawPath = '/index.html' }
    $rel = $rawPath.TrimStart('/').Replace('/', '\')
    $full = [IO.Path]::GetFullPath((Join-Path $rootFull $rel))
    if (-not $full.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $full -PathType Leaf)) {
      $ctx.Response.StatusCode = 404
      $msg = [Text.Encoding]::UTF8.GetBytes('404 Not Found')
      $ctx.Response.OutputStream.Write($msg, 0, $msg.Length)
    } else {
      $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
      if ($mime.ContainsKey($ext)) { $ctx.Response.ContentType = $mime[$ext] }
      $bytes = [IO.File]::ReadAllBytes($full)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    try { $ctx.Response.StatusCode = 500 } catch {}
  } finally {
    try { $ctx.Response.OutputStream.Close() } catch {}
  }
}
