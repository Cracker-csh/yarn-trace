$content = Get-Content 'C:\Users\AASIF\YarnTrace\backend\src\inventory\inventory.service.ts' -Raw
$newContent = $content.Replace(0x0D, '')
Set-Content 'C:\Users\AASIF\YarnTrace\backend\src\inventory\inventory.service.ts' $newContent
