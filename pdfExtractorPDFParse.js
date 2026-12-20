const fs = require('fs');
const pdfParse = require('pdf-parse');

async function extractPdfText() {
    const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
    
    try {
        console.log('Loading PDF...');
        
        // Use Promise-based API
        const dataBuffer = fs.readFileSync(filePath);
        const pdfData = await pdfParse(dataBuffer);
        
        let pageText = '';
        for (let pageNum = 0; pageNum < pdfData.pages.length; pageNum++) {
            console.log('\n=== Page ' + (pageNum + 1) + ' ===');
            console.log(pdfData.pages[pageNum].text);
        }
        
    } catch (err) {
        console.error('Error extracting PDF:', err.message);
        console.error(err.stack);
    }
}

extractPdfText();
