Get-Content "inventory.service.ts" -Encoding Byte | 
  Select-Object -Skip 1489 -First 60 |
  ForEach-Object { $h = ($_.ToByteArray()[$_]).ToString("X2"); Write-Output "$($_) 0x$h" }
