const fs = require('fs');

// Read file as raw bytes using readSync (works on Windows)
const content = fs.readFileSync('inventory.service.ts', 'binary');

// Count different byte values
const byteCounts = {};
for (let i = 0; i < content.length; i++) {
    const b = content[i];
    if (!byteCounts[b]) byteCounts[b] = 0;
    byteCounts[b]++;
}

console.log('Byte value count:', Object.keys(byteCounts).length);

// Find most common bytes
const sortedBytes = Object.entries(byteCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20);

console.log('\nTop 20 byte values by frequency:');
for (const [b, count] of sortedBytes) {
    const name = b >= 32 && b <= 126 ? String.fromCharCode(b) : '0x' + b.toString(16).toUpperCase();
    console.log('Byte', b, '(', name, '):', count);
}

// Check for any printable ASCII characters
let printableCount = 0;
for (let i = 0; i < content.length; i++) {
    if (content[i] >= 32 && content[i] <= 126) {
        printableCount++;
    }
}
console.log('\nPrintable ASCII chars:', printableCount);
