param(
    [int]$Port = 8000,
    [string]$Root = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$prefix = "http://127.0.0.1:$Port/"
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

$mimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.svg'  = 'image/svg+xml'
    '.ico'  = 'image/x-icon'
    '.webp' = 'image/webp'
    '.mp4'  = 'video/mp4'
    '.webm' = 'video/webm'
    '.mp3'  = 'audio/mpeg'
    '.wav'  = 'audio/wav'
}

Write-Host "Servidor local activo en $prefix (PowerShell)" -ForegroundColor Cyan
Write-Host "No cierres esta ventana mientras juegas. Presiona Ctrl+C para detener." -ForegroundColor Yellow

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $reqPath = [System.Uri]::UnescapeDataString($context.Request.Url.AbsolutePath)
        if ($reqPath -eq '/' -or [string]::IsNullOrWhiteSpace($reqPath)) {
            $reqPath = '/index.html'
        }

        $relative = $reqPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $relative))
        $rootFull = [System.IO.Path]::GetFullPath($Root)

        if (-not $fullPath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
            $context.Response.StatusCode = 404
            $bytes = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
            $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
            $context.Response.Close()
            continue
        }

        $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
        $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
        $bytes = [System.IO.File]::ReadAllBytes($fullPath)
        $totalLen = $bytes.Length

        $context.Response.ContentType = $contentType
        $context.Response.Headers.Add('Accept-Ranges', 'bytes')
        $context.Response.Headers.Add('Cache-Control', 'no-cache')

        $rangeHeader = $context.Request.Headers['Range']
        if ($rangeHeader -and $rangeHeader -match '^bytes=(\d*)-(\d*)$') {
            $start = if ($Matches[1]) { [int]$Matches[1] } else { 0 }
            $end = if ($Matches[2]) { [int]$Matches[2] } else { $totalLen - 1 }
            if ($end -ge $totalLen) { $end = $totalLen - 1 }
            if ($start -gt $end -or $start -lt 0) {
                $context.Response.StatusCode = 416
                $context.Response.Close()
                continue
            }
            $chunkLen = $end - $start + 1
            $context.Response.StatusCode = 206
            $context.Response.Headers.Add('Content-Range', "bytes $start-$end/$totalLen")
            $context.Response.ContentLength64 = $chunkLen
            $context.Response.OutputStream.Write($bytes, $start, $chunkLen)
        } else {
            $context.Response.StatusCode = 200
            $context.Response.ContentLength64 = $totalLen
            $context.Response.OutputStream.Write($bytes, 0, $totalLen)
        }
        $context.Response.Close()
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
