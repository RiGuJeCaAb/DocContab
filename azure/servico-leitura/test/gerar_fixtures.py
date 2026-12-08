"""Gera as faturas de ensaio do serviço de leitura (dados fictícios). Correr: python3 test/gerar_fixtures.py"""
import io, os, qrcode
from PIL import Image, ImageDraw, ImageFilter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF

D = os.path.join(os.path.dirname(__file__), 'fixtures')
MSG = 'A:999999991*B:999999990*C:PT*D:FT*E:N*F:20261125*G:FT A/1102*H:JFM3K7PQ-1102*I1:PT*I7:100.00*I8:23.00*N:23.00*O:123.00*Q:ABCD*R:9999'

def qr_img(msg, box=4):
    q = qrcode.QRCode(version=9, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=box, border=4)
    q.add_data(msg); q.make(fit=True)
    return q.make_image(fill_color='black', back_color='white').convert('RGB')

def fatura(msg):
    p = Image.new('RGB', (1240, 1754), 'white'); d = ImageDraw.Draw(p)
    d.text((80, 80), 'Empresa Exemplo, Lda.  NIF 999999991', fill='black')
    d.text((80, 120), 'Fatura FT A/1102   25-11-2026', fill='black')
    d.text((80, 1450), 'ATCUD:JFM3K7PQ-1102', fill='black')
    p.paste(qr_img(msg).resize((260, 260), Image.NEAREST), (80, 1480))
    return p

fatura(MSG).save(os.path.join(D, 'fatura.png'))
foto = fatura(MSG).rotate(4, expand=True, fillcolor='white').filter(ImageFilter.GaussianBlur(0.8))
foto.save(os.path.join(D, 'fotografia.jpg'), quality=70)
qr_img('https://example.com/nao-e-fatura').save(os.path.join(D, 'qr_outro.png'))

def pdf(nome, qr_como):
    c = canvas.Canvas(os.path.join(D, nome), pagesize=A4)
    c.drawString(60, 780, 'Empresa Exemplo, Lda.  NIF 999999991')
    c.drawString(60, 760, 'Fatura FT A/1102   25-11-2026   Total 123,00 EUR')
    c.drawString(60, 200, 'ATCUD:JFM3K7PQ-1102')
    if qr_como == 'imagem':
        b = io.BytesIO(); qr_img(MSG).save(b, 'PNG'); b.seek(0)
        c.drawImage(ImageReader(b), 60, 60, 120, 120)
    elif qr_como == 'vetor':
        w = QrCodeWidget(MSG); x1, y1, x2, y2 = w.getBounds()
        dr = Drawing(120, 120, transform=[120 / (x2 - x1), 0, 0, 120 / (y2 - y1), 0, 0]); dr.add(w)
        renderPDF.draw(dr, c, 60, 60)
    c.showPage(); c.save()

pdf('pdf_qr_imagem.pdf', 'imagem')
pdf('pdf_qr_vetor.pdf', 'vetor')
# digitalização: a página inteira é uma imagem JPEG, sem camada de texto
c = canvas.Canvas(os.path.join(D, 'digitalizacao.pdf'), pagesize=A4)
b = io.BytesIO(); fatura(MSG).save(b, 'JPEG', quality=80); b.seek(0)
c.drawImage(ImageReader(b), 0, 0, A4[0], A4[1]); c.showPage(); c.save()
print('ok')
