const fs = require('fs');
const path = require('path');

// Using pdfjs-dist which was installed earlier
async function extractPdfText() {
    const pdfjsLib = require('pdfjs-dist');
    
    return new Promise((resolve) => {
        // Set up worker source
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs-dist/pdf.worker.mjs';
        
        const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
        const fileBuffer = fs.readFileSync(filePath);
        
        // Load PDF document
        const loadingTask = pdfjsLib.getDocument(fileBuffer);
        
        loadingTask.on('error', (e) => {
            console.error('Error loading PDF:', e);
            resolve({ error: e.message });
            return;
        });
        
        loadingTask.on('data', (event) => {
            if (event.numPages === 1) {
                const page = loadingTask.getPage(1);
                
                page.on('pagesuccess', function() {
                    this.getTextContent().then(content => {
                        console.log('--- Page 1 ---');
                        
                        // Try to extract text from each item
                        let pageText = '';
                        
                        for (let i = 0; i < content.items.length; i++) {
                            const item = content.items[i];
                            
                            try {
                                // Try different methods to convert Str to string
                                const strVal = item.str;
                                
                                // If it's already a string, use it directly
                                if (typeof strVal === 'string' && strVal.length > 0) {
                                    pageText += 'ITEM' + i + ': ' + strVal + '\n';
                                } else {
                                    // Try various conversions
                                    const tempObj = {};
                                    tempObj.str = strVal;
                                    
                                    if (Array.isArray(strVal)) {
                                        pageText += 'ITEM' + i + ': Array\n';
                                    } else if (strVal instanceof Object) {
                                        pageText += 'ITEM' + i + ': Object: ' + JSON.stringify(strVal, null, 2);
                                    } else if (typeof strVal === 'number') {
                                        pageText += 'ITEM' + i + ': Number: ' + strVal;
                                    } else {
                                        pageText += 'ITEM' + i + ': ' + String(strVal);
                                    }
                                }
                            } catch(e) {
                                console.error('Error processing item', i, ':', e.message);
                            }
                        }
                        
                        if (pageText.length > 0) {
                            console.log(pageText);
                            resolve({ text: pageText });
                        } else {
                            // Alternative: try to use the PDF document's content directly
                            try {
                                const rawContent = JSON.parse(item.str);
                                console.log('Raw item data:', rawContent);
                                resolve(null);
                            } catch(e) {
                                console.error('JSON parse error:', e.message);
                                resolve(null);
                            }
                        }
                    }).catch((e) => {
                        console.error('Error getting text content:', e);
                        resolve({ error: 'getTextContent failed', details: e.message });
                    });
                });
                
                this.on('pagesuccessfail', function() {
                    console.log('Page load complete but not yet text-ready');
                });
            }
        });
    });
}

extractPdfText().then(console.log);
