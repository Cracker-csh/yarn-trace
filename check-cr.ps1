$c = Get-Content 'C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts' -Raw
Write-Output "Total characters: $c.Length"
$crs = [System.Text.Encoding]::UTF8.GetBytes($c) | Where-Object { $_ -eq 0x0D } | Measure-Object -Count
$nlfs = [System.Text.Encoding]::UTF8.GetBytes($c) | Where-Object { $_ -eq 0x0A } | Measure-Object -Count
Write-Output "CR bytes: $($crs.Count)"
Write-Output "LF bytes: $($nlfs.Count)"
