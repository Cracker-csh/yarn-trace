const fs = require('fs');
const path = 'C:\\Users\\AASIF\\YarnTrace\\backend\\prisma\\schema.prisma';

let content = fs.readFileSync(path, 'utf8');

// Fix the duplicate user relation - remove the second occurrence (lines 493-495)
// The pattern to match and remove:
//   user            User             @relation("UserOrders", fields: [userId], references: [id])
//   userId          String
//   user            User             @relation("UserOrders", fields: [userId], references: [id])

const pattern = /(\s+user\s+User\s+@relation\("UserOrders",\s*fields:\s*\[userId\],\s*references:\s*\[id\]\)\n\s+userId\s+String\n\s+user\s+User\s+@relation\("UserOrders",\s*fields:\s*\[userId\],\s*references:\s*\[id\]\))/;
content = content.replace(pattern, '$1');

fs.writeFileSync(path, content, 'utf8');
console.log('File fixed - duplicate user relation removed');
process.exit(0);
