const fs = require('fs');

// Use built-in Buffer API with PDF parsing
async function extractPdfText() {
    const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
    
    try {
        console.log('Loading PDF...');
        
        // Load the PDF
        const pdfBuffer = fs.readFileSync(filePath);
        console.log('PDF loaded, size:', pdfBuffer.length, 'bytes');
        
        // Try using pdf-lib for parsing
        const pdfLib = require('pdf-lib');
        const pdfDoc = await pdfLib.PDFDocument.load(pdfBuffer);
        
        let pageText = '';
        for (let pageNum = 0; pageNum < pdfDoc.getPageCount(); pageNum++) {
            const page = pdfDoc.getPage(pageNum);
            
            // Extract text content
            const textContent = await page.getTextContent();
            
            console.log('\n=== Page ' + (pageNum + 1) + ' ===');
            
            let text = '';
            for (let i = 0; i < textContent.items.length; i++) {
                const item = textContent.items[i];
                if (item.str && typeof item.str === 'string') {
                    try {
                        // Try to parse as JSON first
                        const parsed = JSON.parse(item.str);
                        text += 'ITEM' + i + ': ' + JSON.stringify(parsed) + '\n';
                    } catch (e) {
                        // Not valid JSON, treat as plain string
                        text += 'ITEM' + i + ': ' + item.str + '\n';
                    }
                } else {
                    text += 'ITEM' + i + ': ' + (item.str || '') + '\n';
                }
            }
            
            console.log(text);
        }
        
    } catch (err) {
        console.error('Error extracting PDF:', err.message);
        console.error(err.stack);
    }
}

extractPdfText();
