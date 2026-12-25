"""Draws the invented business documents in bench/samples/documents. Needs reportlab, Pillow and macOS sips.
Every company, number and price is made up. The "scan" ones are crooked, grey and blurred on purpose."""
import io, os, random, subprocess, tempfile
from PIL import Image, ImageFilter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "samples", "documents")
OWN = ("Bench Company A", "Plot 12, Sample Industrial Estate, Testpur", "GSTIN: 00AAAAA0000A0Z0")


def draw(path, title, sender, to, facts, lines, igst=False, taxable=None, note=""):
    pdf = canvas.Canvas(path, pagesize=A4, invariant=1)
    text = lambda x, y, s, size=9, bold=False: (pdf.setFont("Helvetica-Bold" if bold else "Helvetica", size), pdf.drawString(x, y, s))
    right = lambda x, y, s: (pdf.setFont("Helvetica", 9), pdf.drawRightString(x, y, s))
    text(40, 800, sender[0], 14, True); text(40, 785, sender[1]); text(40, 773, sender[2])
    text(400, 800, title, 13, True)
    for i, fact in enumerate(facts): text(400, 783 - 13 * i, fact)
    text(40, 735, "To:", 9, True); text(60, 735, to)
    y = 700
    pdf.rect(36, y - 6, 523, 20)
    for x, head in ((40, "Sr"), (62, "Description of goods"), (300, "HSN"), (352, "Qty"), (400, "Unit"), (440, "Rate"), (505, "Amount")): text(x, y, head, 9, True)
    total = 0
    for i, (name, hsn, qty, unit, rate) in enumerate(lines):
        y -= 20; total += qty * rate
        text(40, y, str(i + 1)); text(62, y, name); text(300, y, hsn); right(382, y, f"{qty:,.2f}"); text(400, y, unit); right(480, y, f"{rate:,.2f}"); right(552, y, f"{qty * rate:,.2f}")
        pdf.line(36, y - 6, 559, y - 6)
    base = total if taxable is None else taxable
    taxes = [("IGST 18%", base * 0.18)] if igst else [("CGST 9%", base * 0.09), ("SGST 9%", base * 0.09)]
    for label, amount in [("Taxable value", base), *taxes, ("Grand total INR", base + sum(a for _, a in taxes))]:
        y -= 18; text(400, y, label, 9, label.startswith("Grand")); right(552, y, f"{amount:,.2f}")
    text(40, y - 30, note or "Subject to Testpur jurisdiction. E. & O. E."); text(400, y - 50, "Authorised signatory")
    pdf.save()


def scan(name, *args, **kw):
    """The same page as a phone picture of a printout."""
    rnd = random.Random(name)
    with tempfile.TemporaryDirectory() as tmp:
        draw(f"{tmp}/a.pdf", *args, **kw)
        subprocess.run(["sips", "-s", "format", "png", "-Z", "1500", f"{tmp}/a.pdf", "--out", f"{tmp}/a.png"], check=True, capture_output=True)
        page = Image.open(f"{tmp}/a.png").convert("RGBA")
    white = Image.new("RGBA", page.size, "white"); white.alpha_composite(page)
    grey = white.convert("L").crop((0, 0, page.width, int(page.height * 0.62)))
    grey = grey.rotate(rnd.choice((-1.8, 1.6)), expand=True, fillcolor=150, resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(0.8))
    noise = Image.frombytes("L", grey.size, bytes(rnd.randrange(105, 150) for _ in range(grey.width * grey.height)))
    Image.blend(grey, noise, 0.22).save(f"{OUT}/{name}", quality=62)


def vendor(number): return (f"Vendor {number} Co", f"Shed {number}, Sample Market, Testpur", "GSTIN: 00BBBBB0000B0Z0")
def customer(number): return (f"Customer {number} Ltd", f"{number} Example Road, Testpur", "GSTIN: 00CCCCC0000C0Z0")


os.makedirs(OUT, exist_ok=True)
CLAMP, CAP, VALVE, REDUCER = "7326", "3917", "8481", "3917"
draw(f"{OUT}/customer-po.pdf", "PURCHASE ORDER", customer("045"), OWN[0], ["PO No: PO-2291", "Date: 14-12-2026"],
     [("LIVE U CLAMP (25 MM, GI)", CLAMP, 200, "NOS", 18.5), ("LIVE U CLAMP (32 MM, GI)", CLAMP, 100, "NOS", 22), ("LIVE END CAP 2'' CPVC", CAP, 16, "NOS", 64)])
scan("customer-po-scan.jpg", "PURCHASE ORDER", customer("088"), OWN[0], ["PO No: PO-2304", "Date: 16-12-2026"],
     [("LIVE U CLAMP (40 MM, SS)", CLAMP, 75, "NOS", 41), ("LIVE BALL VALVE 1.1/2'' BRASS", VALVE, 6, "NOS", 815), ("LIVE PIPE HANGER M10", CLAMP, 40, "NOS", 12)], igst=True)
draw(f"{OUT}/vendor-quote.pdf", "QUOTATION", vendor("037"), OWN[0], ["Quote No: VQ-3301", "Date: 11-12-2026"],
     [("LIVE U CLAMP (2'', GI)", CLAMP, 500, "NOS", 26.75), ("LIVE REDUCER 3'' X 2.1/2'' CPVC", REDUCER, 10, "NOS", 142)])
scan("vendor-quote-scan.jpg", "QUOTATION", vendor("041"), OWN[0], ["Quote No: VQ-3312", "Date: 12-12-2026"],
     [("LIVE BALL VALVE 1'' BRASS", VALVE, 12, "NOS", 512.5), ("LIVE END CAP 2'' CPVC", CAP, 48, "NOS", 61)], taxable=9708)
draw(f"{OUT}/vendor-bill.pdf", "TAX INVOICE", vendor("037"), OWN[0], ["Invoice No: V37/1188", "Date: 18-12-2026", "Your order ref: VQ-3307"],
     [("LIVE U CLAMP (25 MM, GI)", CLAMP, 130, "NOS", 15.2), ("LIVE REDUCER 3'' X 2.1/2'' CPVC", REDUCER, 4, "NOS", 140)])
scan("vendor-bill-scan.jpg", "TAX INVOICE", vendor("041"), OWN[0], ["Invoice No: V41/0762", "Date: 19-12-2026", "Your order ref: VQ-3318"],
     [("LIVE BALL VALVE 1'' BRASS", VALVE, 12, "NOS", 525.5), ("LIVE END CAP 2'' CPVC", CAP, 48, "NOS", 61), ("FREIGHT", "9965", 1, "LOT", 900)], igst=True)
draw(f"{OUT}/customer-invoice.pdf", "TAX INVOICE", OWN, customer("045")[0], ["Invoice No: A/26/0431", "Date: 20-12-2026", "Your PO: PO-2350"],
     [("LIVE U CLAMP (32 MM, GI)", CLAMP, 90, "NOS", 22), ("LIVE END CAP 2'' CPVC", CAP, 20, "NOS", 64)])
scan("customer-invoice-scan.jpg", "TAX INVOICE", OWN, customer("088")[0], ["Invoice No: A/26/0444", "Date: 21-12-2026", "Your PO: PO-2361"],
     [("LIVE U CLAMP (40 MM, GI)", CLAMP, 65, "NOS", 29), ("LIVE BALL VALVE 1'' BRASS", VALVE, 5, "NOS", 640)], taxable=5805)
