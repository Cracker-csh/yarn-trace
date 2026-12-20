const fs = require('fs');
let b = Buffer.from(fs.readFileSync('C:/Users/AASIF/YarnTrace/backend/src/inventory/inventory.service.ts'));
console.log(b.toString().substring(190*5, 220*5));
