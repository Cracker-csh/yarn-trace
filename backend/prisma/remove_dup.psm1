$content = Get-Content "schema.prisma" -Raw
# Remove the duplicate user relation line (the second occurrence after userId)
$newContent = $content.Replace(
  '   userId          String
   user            User             @relation("UserOrders", fields: [userId], references: [id])',
  '   userId          String'
)
Set-Content -Path "schema.prisma" -Value $newContent
