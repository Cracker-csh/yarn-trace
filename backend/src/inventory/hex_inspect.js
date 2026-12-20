const fs = require('fs');

// Read file as raw bytes using readSync (works on Windows)
const content = fs.readFileSync('inventory.service.ts', 'binary');

console.log('Total bytes:', content.length);

// Check for CR (0x0D) bytes
let crCount = 0;
for (let i = 0; i < content.length; i++) {
    if (content[i] === 0x0D) {
        crCount++;
        console.log('CR found at byte:', i);
    }
}
console.log('Total CR bytes:', crCount);

// Find error lines and show hex around them
const errorLines = [206, 348, 577, 727];
for (let eLine of errorLines) {
    const startLine = Math.max(0, eLine - 3);
    const endLine = eLine + 3;
    
    console.log('\n--- Line ' + eLine + ' ---');
    
    for (let i = 0; i < content.length; i++) {
        if (i >= startLine && i < endLine) {
            const byte = content[i];
            const hex = '0x' + byte.toString(16).toUpperCase().padStart(2, '0');
            const charCode = byte.charCodeAt(0);
            const isControl = byte <= 0x1F && byte !== 0x0A;
            
            if (i < content.length && (!isPrintable || i >= startLine && i < endLine)) {
                const isPrintable = byte >= 32 && byte <= 126 && byte !== 9 && byte !== 10 && byte !== 13;
                
                if (!isPrintable) {
                    console.log(i + ' ' + hex + ' (char code: ' + charCode + ')');
                }
            }
        }
    }
}

// Print a hex dump of lines around errors
function isPrintable(byte) {
    return byte >= 32 && byte <= 126 && byte !== 9 && byte !== 10 && byte !== 13;
}

console.log('\n--- Hex dump for line 206 ---');
const lineStart = (206 - 3) * content.length + content.length; // Adjusted
for (let i = Math.max(0, lineStart); i < lineStart + 100 && i < content.length; i++) {
    const b = content[i];
    if (!isPrintable(b)) {
        console.log('[' + String(i).slice(-4) + '] ' + '0x' + b.toString(16).toUpperCase().padStart(2, '0'));
    } else {
        process.stdout.write(String.fromCharCode(b));
    }
}
if (lineStart + 99 >= content.length) {
    console.log('...');
}
