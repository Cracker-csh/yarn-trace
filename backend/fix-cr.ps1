$bytes = [System.IO.File]::ReadAllBytes('C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts')
$newBytes = $bytes | Where-Object { $_ -ne 13 }
[System.IO.File]::WriteAllBytes('C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts', $newBytes)
Write-Output 'Done'
