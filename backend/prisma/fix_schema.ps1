$content = Get-Content "schema.prisma" -Raw
$pattern = @'
   user            User             @relation("UserOrders", fields: [userId], references: [id])
   userId          String
   user            User             @relation("UserOrders", fields: [userId], references: [id])

'@

$replacement = "   user            User             @relation(\"UserOrders\", fields: [userId], references: [id])`n"

$newContent = $content -replace $pattern, $replacement
$content = [System.IO.File]::WriteAllText("schema.prisma", $newContent)
