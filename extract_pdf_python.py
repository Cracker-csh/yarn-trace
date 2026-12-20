#!/usr/bin/env python3
from pypdf import PdfReader

reader = PdfReader('YarnTrace_Complete_Implementation_Task_Plan.pdf')

print("--- Full PDF Content ---")
all_text = ""
for page_num, page in enumerate(reader.pages):
    page_text = page.extract_text()
    if page_text:
        all_text += f"\n=== Page {page_num + 1} ===\n"
        all_text += page_text
    
print(all_text)
print("--- End ---")

with open('pdf_text.txt', 'w', encoding='utf-8') as f:
    f.write(all_text)
