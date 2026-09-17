param(
    [string]$ImagePath,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Write-OcrResponse {
    param(
        [bool]$Success,
        [string]$Text,
        [string]$ErrorMessage,
        [string]$Status
    )

    [pscustomobject]@{
        success = $Success
        text = $Text
        error = $ErrorMessage
        status = $Status
    } | ConvertTo-Json -Compress
}

try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
    $null = [Windows.Storage.FileAccessMode, Windows.Storage, ContentType = WindowsRuntime]
    $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    $null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType = WindowsRuntime]

    $asTaskMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() |
        Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 } |
        Select-Object -First 1

    function Await-WinRt {
        param($Operation, [Type]$ResultType)

        $task = $asTaskMethod.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
        $task.Wait()
        return $task.Result
    }

    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if ($null -eq $engine) {
        Write-OcrResponse -Success $false -Text $null -ErrorMessage 'Install an OCR language pack in Windows Settings.' -Status 'ocr-language-missing'
        exit 0
    }
    if ($CheckOnly) {
        Write-OcrResponse -Success $true -Text $null -ErrorMessage $null -Status 'ready'
        exit 0
    }
    if (-not $ImagePath -or -not (Test-Path -LiteralPath $ImagePath -PathType Leaf)) {
        throw 'Unable to open screenshot'
    }

    $file = Await-WinRt ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])
    $stream = Await-WinRt ($file.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    try {
        $decoder = Await-WinRt ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await-WinRt ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        try {
            $result = Await-WinRt ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
            $text = $result.Text.Trim()
            if ([string]::IsNullOrWhiteSpace($text)) {
                Write-OcrResponse -Success $false -Text $null -ErrorMessage 'No text detected in screenshot' -Status 'no-text'
                exit 0
            }

            Write-OcrResponse -Success $true -Text $text -ErrorMessage $null -Status 'ready'
        } finally {
            if ($null -ne $bitmap) { $bitmap.Dispose() }
        }
    } finally {
        if ($null -ne $stream) { $stream.Dispose() }
    }
} catch {
    Write-OcrResponse -Success $false -Text $null -ErrorMessage ("Windows OCR failed: " + $_.Exception.Message) -Status 'error'
    exit 1
}