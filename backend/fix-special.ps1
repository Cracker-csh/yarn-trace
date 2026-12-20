param(
    [string]$filePath = "C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts"
)

Write-Host "Reading file..." -ForegroundColor Cyan

$data = [System.IO.File]::ReadAllBytes($filePath)
$originalLength = $data.Length

# Find and remove non-ASCII control characters (0x00-0x1F except 0x0A newline, 0x0D carriage return)
$newData = @()
for ($i = 0; $i -lt $data.Length; $i++) {
    $byte = $data[$i]
    
    # Remove all control characters except CR (0x0D) and LF (0x0A)
    if ($byte -le 0x1F -and $byte -ne 0x0D -and $byte -ne 0x0A) {
        Write-Host "Removing byte at position $($i): 0x${byte:X2}" -ForegroundColor Yellow
    } else {
        $newData += $byte
    }
}

$removedBytes = $originalLength - $newData.Length
Write-Host "`nRemoved $($removedBytes) bytes" -ForegroundColor Green

# Write back the cleaned data
[System.IO.File]::WriteAllBytes($filePath, $newData)
Write-Host "File saved successfully. New length: $($newData.Length) bytes" -ForegroundColor Green
