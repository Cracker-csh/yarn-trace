const pdfParse = require('pdf-parse');

async function extractPDF() {
  const doc = await pdfParse('C:\\Users\\AASIF\\YarnTrace\\YarnTrace_Complete_Implementation_Task_Plan.pdf');
  
  const text = doc.text;
  console.log('--- Full PDF Content ---');
  console.log(text);
  console.log('--- End ---');
  
  // Save to file too
  fs.writeFileSync('C:\\Users\\AASIF\\YarnTrace\\pdf_text.txt', text);
  console.log('Text saved to pdf_text.txt');
}

const fs = require('fs');
extractPDF();
