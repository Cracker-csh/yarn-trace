# Script to remove duplicate code blocks from dashboard.service.ts
$content = Get-Content 'C:\Users\AASIF\YarnTrace\backend\src\dashboard\dashboard.service.ts' -Raw

# Remove the duplicate Live Lots / Recent Movements formatting block that appears after the first one
# Pattern: // Format Live Lots ... to matching }, followed by // Build response object
$pattern = '(?s)// Format Live Lots\s+const liveLots = lots\.map.*?(?=// Build response object)'
$newContent = $content -replace $pattern, ''

Set-Content 'C:\Users\AASIF\YarnTrace\backend\src\dashboard\dashboard.service.ts' -Value $newContent

Write-Host "Cleanup complete"
