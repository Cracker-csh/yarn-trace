const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

async function extractTextFromPdf(inputPath, outputPath) {
  const dataBuffer = await fs.promises.readFile(inputPath);
  const pdfDoc = await PDFDocument.load(dataBuffer);
  
  // Just load the document without trying to embed fonts for now
  // We'll see if we can access text directly
  
  const textArray = [];
  for (const page of pdfDoc.getPages()) {
    try {
      const pagesText = [];
      for (const item of page.getTextContent()) {
        pagesText.push(item.text);
      }
      if (pagesText.length > 0) {
        textArray.push(pagesText.join(' '));
      }
    } catch (e) {
      console.error('Error getting page text:', e.message);
    }
  }
  
  const text = textArray.join('\n\n');
  
  fs.promises.writeFile(outputPath, text, 'utf8').then(() => {
    console.log(`PDF extracted successfully!`);
    console.log(`Output written to: ${outputPath}`);
    console.log('--- Content Preview ---');
    console.log(text.substring(0, 2000));
  }).catch(err => {
    console.error('Error extracting PDF:', err.message);
  });
}

extractTextFromPdf('C:\\Users\\AASIF\\YarnTrace\\YarnTrace_Complete_Implementation_Task_Plan.pdf', 'C:\\Users\\AASIF\\YarnTrace\\pdf_text.txt');
