import pypdf

with open('YarnTrace_Complete_Implementation_Task_Plan.pdf', 'rb') as f:
    reader = pypdf.PdfReader(f)
    full_text = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            full_text.append(text)
    for i, text in enumerate(full_text):
        print(f"=== PAGE {i+1} ===")
        print(text)
