const fs = require('fs');
const pdfjsLib = require('pdfjs-dist');

// Use legacy build with default worker location for Node.js environments
pdfjsLib.GlobalWorkerOptions.workerSrc = './pdfjs-dist/build/pdf.worker.mjs';

async function extractPdfText() {
    const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
    
    try {
        console.log('Loading PDF...');
        
        // Load the PDF using Promise-based API
        const doc = await pdfjsLib.getDocument(fs.readFileSync(filePath));
        console.log('PDF loaded successfully. Pages:', doc.numPages);
        
        for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
            console.log('\n=== Page ' + pageNum + ' ===');
            
            const page = await doc.getPage(pageNum);
            const textContent = await page.getTextContent();
            
            let pageText = '';
            for (let i = 0; i < textContent.items.length; i++) {
                const item = textContent.items[i];
                
                // Extract text using different methods
                if (typeof item.str === 'string') {
                    try {
                        // Try to convert the Str object properly
                        let strValue;
                        if (item.str) {
                            // Parse the Str object
                            const parsed = JSON.parse(item.str);
                            strValue = parsed || '';
                        } else {
                            strValue = '';
                        }
                        
                        pageText += 'ITEM' + i + ': ' + strValue + '\n';
                    } catch (e) {
                        // Try as plain string
                        pageText += 'ITEM' + i + ': ' + item.str + '\n';
                    }
                } else {
                    try {
                        const parsed = JSON.parse(item.str);
                        pageText += 'ITEM' + i + ': ' + JSON.stringify(parsed) + '\n';
                    } catch (e) {
                        pageText += 'ITEM' + i + ': Error parsing\n';
                    }
                }
            }
            
            console.log(pageText);
        }
        
    } catch (err) {
        console.error('Error extracting PDF:', err.message);
        console.error(err.stack);
    }
}

extractPdfText();
