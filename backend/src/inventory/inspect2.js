const fs = require('fs');
let contentBuffer;
try {
    // Read with binary encoding to preserve all bytes
    contentBuffer = fs.readFileSync('C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts', 'binary');
} catch (e) {
    console.log('File read error:', e.message);
    process.exit(1);
}

console.log('Type of buffer:', typeof contentBuffer);
console.log('Length:', contentBuffer.length);

// Print hex around bytes 1490-1550
console.log('\n=== Bytes 1490-1550 ===');
for (let i = 1490; i < Math.min(1550, contentBuffer.length); i++) {
    const hex = ('0' + contentBuffer[i].toString(16)).toUpperCase();
    console.log(`Byte ${i}: 0x${hex} (${contentBuffer[i]} = '${contentBuffer[i] < 32 ? String.fromCharCode(contentBuffer[i]) : String.fromCodePoint(contentBuffer[i])}')`);
}
