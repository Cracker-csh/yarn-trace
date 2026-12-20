const fs = require('fs');
const path = require('path');

// Read raw bytes
const filePath = 'C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts';
const buffer = fs.readFileSync(filePath);

// Convert to string for line analysis
const text = buffer.toString('utf8');
const lines = text.split(/\r?\n/);

console.log(`Total lines: ${lines.length}`);
console.log('\nScanning for non-printable characters...\n');

let pos = 0;
while (pos < lines.length) {
  const line = lines[pos];
  const arr = line.split('').map(ch => ch.charCodeAt(0));
  
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] < 32 || arr[i] > 126) {
      console.log(`Line ${pos + 1}, pos ${i}: Code ${arr[i]} ('${String.fromCharCode(arr[i])}')`);
    }
  }
  
  pos++;
}
