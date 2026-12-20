const fs = require('fs');
const path = require('path');

// Create a simple PDF text extraction script
async function extractPdfText() {
    const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
    
    try {
        console.log('Loading PDF...');
        
        // Check if pdf-lib is installed
        const packageJsonPath = path.join(__dirname, 'node_modules', 'pdf-lib', 'package.json');
        let pdfLibInstalled = false;
        try {
            const pkg = JSON.parse(fs.readFileSync(packageJsonPath));
            pdfLibInstalled = true;
        } catch (e) {}
        
        if (!pdfLibInstalled) {
            console.log('pdf-lib not installed, attempting installation...');
            const childProc = require('child_process');
            childProc.execSync(`npm install --save pdf-lib`, { stdio: 'inherit' });
            pdfLibInstalled = true;
        }
        
        // Use pdf-lib to extract text
        const pdfLib = require('pdf-lib');
        const pdfDoc = await pdfLib.PDFDocument.load(fs.readFileSync(filePath));
        
        let pageText = '';
        for (let pageNum = 0; pageNum < pdfDoc.getPageCount(); pageNum++) {
            const page = pdfDoc.getPage(pageNum);
            
            // Extract text content
            const textContent = await page.getTextContent();
            
            console.log('\n=== Page ' + (pageNum + 1) + ' ===');
            
            let extractedText = '';
            for (let i = 0; i < textContent.items.length; i++) {
                const item = textContent.items[i];
                if (item.str && typeof item.str === 'string') {
                    try {
                        // Try to parse as JSON first
                        const parsed = JSON.parse(item.str);
                        extractedText += 'ITEM' + i + ': ' + JSON.stringify(parsed) + '\n';
                    } catch (e) {
                        // Not valid JSON, treat as plain string
                        extractedText += 'ITEM' + i + ': ' + item.str + '\n';
                    }
                } else {
                    extractedText += 'ITEM' + i + ': ' + (item.str || '') + '\n';
                }
            }
            
            console.log(extractedText);
        }
        
    } catch (err) {
        console.error('Error extracting PDF:', err.message);
        console.error(err.stack);
    }
}

extractPdfText();
