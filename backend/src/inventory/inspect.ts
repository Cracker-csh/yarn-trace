const fs = require('fs');
const c = fs.readFileSync('/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts');

console.log('=== Bytes 1490-1550 (around line 348) ===');
for (let i = 1490; i < Math.min(1550, c.length); i++) {
    const hex = ('0' + c[i].toString(16)).toUpperCase();
    const code = c[i];
    console.log(`Byte ${i}: 0x${hex.padStart(2)} (${code} = '${code < 32 ? String.fromCharCode(code) : c.substring(i, i+1)}')`);
}

console.log('\n=== Full raw text around lines 206-250 ===');
for (let start = 800; start < Math.min(950, c.length); start++) {
    const chunk = c.slice(start, start + 100).toString();
    console.log(chunk);
}
