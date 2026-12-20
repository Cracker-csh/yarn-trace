const pdfParse = require('pdf-parse');

async function extractText() {
    try {
        const filePath = 'YarnTrace_Complete_Implementation_Task_Plan.pdf';
        const docBuffer = fs.readFileSync(filePath);
        
        const data = await pdfParse(docBuffer);
        
        console.log('--- PDF Text Extraction Result ---');
        console.log('Title:', data.title);
        console.log('Author:', data.author);
        console.log('Subject:', data.subject);
        console.log('PDF Size:', data.pdfSize, 'bytes');
        console.log('\nPages:', data.numPages);
        
        for (let pageNum = 1; pageNum <= data.numPages; pageNum++) {
            console.log('\n\n=== Page ' + pageNum + ' ===');
            console.log('---\n');
            
            // Split by newlines and show content
            const text = data.text.split('\n');
            for (let i = 0; i < Math.min(text.length, 20); i++) {
                if (text[i] && text[i].trim().length > 0) {
                    console.log('Line ' + (i + 1) + ':', JSON.stringify(text[i]));
                } else {
                    // Check if it's just a newline
                    const isLineBreak = /^\s*$/.test(text[i]);
                    if (!isLineBreak) {
                        console.log('Non-text line ' + (i + 1) + ':', text[i] ? JSON.stringify(text[i]) : '(empty)');
                    }
                }
            }
            
            // Show raw buffer data for debugging
            try {
                const raw = Buffer.from(docBuffer.slice(pageNum * 2048, (pageNum + 1) * 2048)).toString('hex');
                console.log('\nRaw PDF bytes (offset ' + (pageNum * 2048) + '-' + ((pageNum + 1) * 2048) + '):', raw.substring(0, 100));
            } catch (e) {
                console.log('Could not get raw buffer:');
            }
        }
        
    } catch (err) {
        console.error('Error:', err.message);
        console.error(err.stack);
    }
}

extractText();
