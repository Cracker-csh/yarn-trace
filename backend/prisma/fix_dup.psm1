$original = "   remarks         String?

   user            User             @relation(\"UserOrders\", fields: [userId], references: [id])
   userId          String
   user            User             @relation(\"UserOrders\", fields: [userId], references: [id])"

$new = "   remarks         String?

   user            User             @relation(\"UserOrders\", fields: [userId], references: [id])

   userId          String"

$content = Get-Content -Raw "schema.prisma"
$content = $content.Replace($original, $new)
Set-Content -Path "schema.prisma" -Value $content
