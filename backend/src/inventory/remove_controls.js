const fs = require('fs');

// Read file as raw bytes using readSync (works on Windows)
const content = fs.readFileSync('inventory.service.ts', 'binary');

console.log('Original file size:', content.length + ' bytes');

// Create a new buffer with only printable ASCII + line endings
const resultBytes = [];
for (let i = 0; i < content.length; i++) {
    const byte = content[i];
    
    // Keep printable ASCII (32-126) and line endings (9=tab, 10=\n, 13=\r)
    if (byte >= 32 && byte <= 126 || byte === 9 || byte === 10 || byte === 13) {
        resultBytes.push(byte);
    }
}

// Write sanitized content
fs.writeFileSync('inventory.service.ts.cleaned', Buffer.from(resultBytes));

console.log('\nSanitized file written to: inventory.service.ts.cleaned');
console.log('New file size:', resultBytes.length + ' bytes (removed ' + (content.length - resultBytes.length) + ' control characters)');
