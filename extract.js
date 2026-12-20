const fs = require('fs');
const path = require('path');

// Try to use jspdf instead of pdfkit
async function tryJsPdf() {
    try {
        const jsPDF = require('jspdf');
        
        return new Promise((resolve) => {
            const doc = new jsPDF();
            
            let result = '';
            
            for(let page = 1; page <= 20; page++) {
                try {
                    const buffer = fs.readFileSync('YarnTrace_Complete_Implementation_Task_Plan.pdf');
                    
                    // Extract text using pdfjs with jspdf workaround
                    // Since direct text extraction might fail, let's try alternative approach
                    
                    doc.text('Page ' + page);
                    
                    // Try another method - read the file differently
                    const buffer2 = fs.readFileSync('YarnTrace_Complete_Implementation_Task_Plan.pdf');
                    const reader = new FileReader();
                    
                    reader.onloadend = function() {
                        try {
                            const text = reader.result;
                            doc.text(text);
                            console.log('--- Page ' + page + ' ---');
                            result += text;
                        } catch(e) {
                            console.error('Page', page, 'error:', e.message);
                        }
                        
                        // Try again
                        for(let i = 1; i <= 5; i++) {
                            const buf3 = fs.readFileSync('YarnTrace_Complete_Implementation_Task_Plan.pdf');
                            doc.text(JSON.stringify(buf3));
                        }
                        
                        resolve({ result, method: 'jspdf' });
                    };
                    
                    reader.readAsArrayBuffer(buffer2);
                } catch(e) {
                    console.error('Page', page, 'error:', e.message);
                    continue;
                }
            }
            
            try {
                doc.save('output.pdf');
                resolve({ result, method: 'jspdf' });
            } catch(e) {
                console.log('Save error:', e.message);
                resolve(null);
            }
        });
    } catch(e) {
        console.log('jsPDF not found:', e.message);
        return null;
    }
}

tryJsPdf().then(console.log);
