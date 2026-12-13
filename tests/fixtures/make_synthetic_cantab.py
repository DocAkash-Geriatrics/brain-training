"""Builds SYNTHETIC CANTAB-style report PDFs for automated tests. Entirely invented values and identifiers.
Usage: python3 make_synthetic_cantab.py  (writes synthetic-cantab-*.pdf next to this script)"""
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
import os
HERE = os.path.dirname(os.path.abspath(__file__))
def report(name, rows, date='14 March 2026'):
    c = canvas.Canvas(os.path.join(HERE, name), pagesize=A4)
    c.setFont('Helvetica-Bold', 14); c.drawString(50, 800, 'SYNTHETIC TEST REPORT - NOT A REAL PATIENT')
    c.setFont('Helvetica', 10)
    for i, line in enumerate(['Name: Testy McTestface', 'Date of Birth: 01/02/1950', 'Patient ID: SYN-ZZ-999', 'Address: 1 Imaginary Lane', 'Gender: Female', f'Assessment Date: {date}', 'Level of Education: Graduate']):
        c.drawString(50, 770 - i * 14, line)
    c.setFont('Helvetica-Bold', 11); c.drawString(50, 650, 'Cognitive Assessment')
    c.setFont('Helvetica', 10)
    hx = [50, 210, 270, 330, 400, 470]
    for x, t in zip(hx, ['Domain', 'Test', 'Score', 'Range', 'Percentile', 'Classification']): c.drawString(x, 630, t)
    for i, (dom, test, raw, rng, pct, cls) in enumerate(rows):
        y = 610 - i * 18
        for x, t in zip(hx, [dom, f'({test})', str(raw), rng, str(pct), cls]): c.drawString(x, y, t)
    c.drawString(50, 480, 'Percentiles compare performance with a normative reference group.')
    c.save()
report('synthetic-cantab-patient-e.pdf', [
    ('Episodic Memory', 'PAL', 38, '2-4', 3, 'Very Poor'), ('Working Memory', 'SWM', 22, '40-48', 45, 'Average'),
    ('Executive Function', 'SWM', 9, '60-66', 64, 'Above Average'), ('Processing Speed', 'MTS', 1650, '6-9', 8, 'Poor'), ('Attention', 'MTS', -40, '55-62', 60, 'Average')])
report('synthetic-cantab-patient-j.pdf', [
    ('Episodic Memory', 'PAL', 6, '48-55', 52, 'Average'), ('Working Memory', 'SWM', 12, '50-58', 55, 'Average'),
    ('Executive Function', 'SWM', 7, '70-75', 72, 'Above Average'), ('Processing Speed', 'MTS', 980, '45-52', 50, 'Average'), ('Attention', 'MTS', 60, '48-53', 50, 'Average')], date='2 April 2026')
print('ok')
