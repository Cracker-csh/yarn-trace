const fs = require('fs');
const path = require('path');

async function extractPdfText() {
    const pdfjsLib = require('pdfjs-dist');
    
    return new Promise((resolve) => {
        // Set up worker source
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-dist/pdf.worker.mjs';
        
        const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
        const fileBuffer = fs.readFileSync(filePath);
        
        const loadingTask = pdfjsLib.getDocument(fileBuffer);
        
        loadingTask.then(doc => {
            console.log('PDF loaded. Pages:', doc.numPages);
            
            for(let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
                doc.getPage(pageNum).then(page => {
                    return page.getTextContent();
                }).then(content => {
                    console.log('\n--- Page ' + pageNum + ' ---');
                    
                    let pageText = '';
                    
                    for (let i = 0; i < content.items.length; i++) {
                        const item = content.items[i];
                        
                        try {
                            if (typeof item.str === 'string' && item.str.length > 0) {
                                // Use the str property directly if it's already a string
                                pageText += 'ITEM' + i + ': ' + item.str + '\n';
                            } else {
                                // Try to convert Str object to string using JSON.stringify
                                const strVal = item.str;
                                
                                // Create an object wrapper and stringify
                                const tempObj = { val: strVal };
                                pageText += 'ITEM' + i + ': ' + JSON.stringify(tempObj, null, 2) + '\n';
                            }
                        } catch(e) {
                            console.error('Error processing item', i, ':', e.message);
                            pageText += 'ITEM' + i + ': ERROR\n';
                        }
                    }
                    
                    if (pageText.length > 0) {
                        console.log(pageText);
                        resolve({ text: pageText });
                    } else {
                        // Alternative: try to get the full content string
                        try {
                            const strItem = JSON.parse(item.str);
                            console.log('Parsed item:', strItem);
                            resolve(null);
                        } catch(e) {
                            console.error('JSON parse error:', e.message);
                            resolve(null);
                        }
                    }
                }).catch((e) => {
                    console.error('Error getting text content for page', pageNum, ':', e);
                    resolve({ error: 'getTextContent failed' });
                });
            }
        });
    });
}

extractPdfText().then(console.log);
