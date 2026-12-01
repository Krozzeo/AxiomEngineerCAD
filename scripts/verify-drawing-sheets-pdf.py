"""Independent E5 multi-sheet PDF parsing and PDFium rasterization."""
from pathlib import Path
import json
import sys
from pypdf import PdfReader
import pypdfium2 as pdfium
folder = Path(sys.argv[1] if len(sys.argv) > 1 else 'test-results')
path = folder / 'e5-m1-two-sheets.pdf'
expected = json.loads((folder / 'e5-m1-two-sheets.json').read_text(encoding='utf-8'))
reader = PdfReader(path, strict=True)
assert len(reader.pages) == len(expected['sizes']) == 2
raster = pdfium.PdfDocument(path)
for i, (page, size) in enumerate(zip(reader.pages, expected['sizes'])):
    assert abs(float(page.mediabox.width) * 25.4 / 72 - size[0]) < 0.0001
    assert abs(float(page.mediabox.height) * 25.4 / 72 - size[1]) < 0.0001
    assert len(page.images) == 0
    assert 'Plate & bracket' in page.extract_text()
    image = raster[i].render(scale=1).to_pil()
    assert image.getextrema()[0][0] < 100
    image.save(folder / f'e5-m1-sheet-{i+1}.png')
print(json.dumps({'passed':True,'pages':2,'sizesMm':expected['sizes'],'images':0,'rasterized':True}))

# M2 has an independent current-revision section/detail/dimension export oracle.
m2_path = folder / 'e5-m2-export.pdf'
m2_expected = json.loads((folder / 'e5-m2-export.json').read_text(encoding='utf-8'))
m2_reader = PdfReader(m2_path, strict=True)
assert len(m2_reader.pages) == len(m2_expected['sizes'])
m2_raster = pdfium.PdfDocument(m2_path)
for i, (page, size) in enumerate(zip(m2_reader.pages, m2_expected['sizes'])):
    assert abs(float(page.mediabox.width) * 25.4 / 72 - size[0]) < 0.0001
    assert abs(float(page.mediabox.height) * 25.4 / 72 - size[1]) < 0.0001
    assert len(page.images) == 0
    text = page.extract_text()
    assert 'AmbiguousReference' not in text and 'LostReference' not in text and 'InvalidReference' not in text
    for label in m2_expected['labels']:
        assert label in text, (label, text)
    assert b'8 1.5 1 1.5' in page.get_contents().get_data()
    image = m2_raster[i].render(scale=1.5).to_pil()
    assert image.getextrema()[0][0] < 100
    image.save(folder / f'e5-m2-sheet-{i+1}.png')
print(json.dumps({'passed': True, 'm2Pages': len(m2_reader.pages), 'images': 0, 'labels': m2_expected['labels'], 'rasterized': True}))
