from pathlib import Path


WIDTH, HEIGHT = 720, 405
GREEN = (0.059, 0.420, 0.275)
INK = (0.10, 0.20, 0.15)
MUTED = (0.38, 0.45, 0.40)
PAPER = (0.97, 0.97, 0.94)
WHITE = (1, 1, 1)
PALE = (0.90, 0.95, 0.91)
GOLD = (0.92, 0.72, 0.35)


def color(value):
    return " ".join(f"{part:.3f}" for part in value)


def escape(value):
    return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def text(x, y, value, size=14, shade=INK, bold=False):
    font = "F2" if bold else "F1"
    return f"BT /{font} {size} Tf {color(shade)} rg 1 0 0 1 {x} {y} Tm ({escape(value)}) Tj ET\n"


def rect(x, y, width, height, fill, radius=False):
    if radius:
        # A plain rectangle keeps the PDF portable in every viewer.
        pass
    return f"q {color(fill)} rg {x} {y} {width} {height} re f Q\n"


def base(title, number, dark=False):
    background = GREEN if dark else PAPER
    foreground = WHITE if dark else INK
    body = rect(0, 0, WIDTH, HEIGHT, background)
    body += text(42, 374, "DUKAAN SAATHI  /  VOICE-FIRST UDHAAR LEDGER", 9, GOLD if dark else GREEN, True)
    body += text(42, 330, title, 28, foreground, True)
    body += text(660, 24, f"{number} / 5", 9, GOLD if dark else MUTED)
    return body


def cover():
    body = base("Bolkar likhiye udhaar ka hisaab", 1, True)
    body += text(44, 256, "Dukaan Saathi", 42, WHITE, True)
    body += text(46, 218, "A simple Hindi voice-ledger for neighbourhood kirana shops.", 16, (0.85, 0.92, 0.87))
    body += rect(44, 111, 474, 66, (0.10, 0.48, 0.33))
    body += text(62, 150, '"Ramesh ko 200 rupaye udhaar diya"', 18, WHITE, True)
    body += text(62, 127, "Speak, review the details, then save the entry.", 11, (0.84, 0.92, 0.86))
    body += text(44, 54, "Hackathon MVP  |  Hindi + Hinglish  |  Web app", 11, (0.84, 0.92, 0.86))
    return body


def problem():
    body = base("Everyday credit is still hard to track", 2)
    body += text(44, 292, "Small shopkeepers extend informal credit every day.", 16, MUTED)
    cards = [
        ("01", "Paper khata", "Entries can be hard to search and reconcile later."),
        ("02", "Too many taps", "Typing names and amounts slows down a busy counter."),
        ("03", "Language friction", "Generic finance tools may not fit familiar Hindi speech."),
    ]
    for i, (num, heading, detail) in enumerate(cards):
        x = 44 + i * 214
        body += rect(x, 115, 194, 132, WHITE)
        body += text(x + 16, 218, num, 12, GREEN, True)
        body += text(x + 16, 188, heading, 16, INK, True)
        body += text(x + 16, 163, detail[:26], 10, MUTED)
        body += text(x + 16, 147, detail[26:], 10, MUTED)
    body += text(44, 68, "The aim: make a useful ledger possible with one short spoken command.", 13, GREEN, True)
    return body


def solution():
    body = base("A spoken entry, reviewed before it is saved", 3)
    steps = [
        ("1", "Speak or type", "Say a customer, amount and action in Hindi or Hinglish."),
        ("2", "Check the details", "The app identifies the customer, amount and credit/payment type."),
        ("3", "Confirm and save", "A ledger entry updates the customer balance and dashboard."),
    ]
    for i, (num, heading, detail) in enumerate(steps):
        y = 252 - i * 72
        body += rect(46, y - 10, 38, 38, GREEN)
        body += text(59, y + 3, num, 16, WHITE, True)
        body += text(102, y + 10, heading, 16, INK, True)
        body += text(102, y - 10, detail, 11, MUTED)
    body += rect(476, 105, 200, 190, PALE)
    body += text(496, 265, "Aaj ka hisaab", 12, GREEN, True)
    body += text(496, 226, "Baaki udhaar", 10, MUTED)
    body += text(496, 204, "Customer-wise", 20, INK, True)
    body += text(496, 166, "Aaj ki vasooli", 10, MUTED)
    body += text(496, 144, "One clear total", 20, INK, True)
    return body


def trust():
    body = base("Designed for clarity and data ownership", 4)
    body += rect(44, 119, 300, 170, WHITE)
    body += text(64, 261, "App basics", 15, GREEN, True)
    items = [
        "Customer list, search and edit",
        "Credit and payment history",
        "Automatic outstanding balance",
        "Dashboard and filtered ledger",
    ]
    for i, item in enumerate(items):
        body += text(66, 229 - i * 29, f"-  {item}", 12, INK)
    body += rect(370, 119, 306, 170, PALE)
    body += text(390, 261, "Privacy and dependencies", 15, GREEN, True)
    items = [
        "Supabase Auth for shop accounts",
        "Postgres with per-user RLS policies",
        "Web Speech API where supported",
        "Demo data stays in this browser",
    ]
    for i, item in enumerate(items):
        body += text(392, 229 - i * 29, f"-  {item}", 11, INK)
    body += text(44, 75, "The microphone is optional: a typed command fallback is included.", 12, MUTED)
    return body


def launch():
    body = base("Start small. Learn from real counters.", 5, True)
    stages = [
        ("01", "Pilot", "Onboard a few willing shopkeepers; explain demo vs cloud data."),
        ("02", "Validate", "With consent, compare spoken entries against the shop's own khata."),
        ("03", "Improve", "Fix misunderstood names and phrases; keep confirmation mandatory."),
        ("04", "Launch", "Share a simple setup guide and support local-language onboarding."),
    ]
    for i, (num, heading, detail) in enumerate(stages):
        y = 278 - i * 55
        body += text(48, y, num, 12, GOLD, True)
        body += text(87, y, heading, 14, WHITE, True)
        body += text(194, y, detail, 10, (0.86, 0.92, 0.88))
    body += text(48, 42, "No shop-interview or speech-accuracy results are claimed in this deck.", 10, (0.86, 0.92, 0.88))
    return body


def make_pdf(path: Path):
    pages = [cover(), problem(), solution(), trust(), launch()]
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [" + b" ".join(f"{5 + i * 2} 0 R".encode() for i in range(len(pages))) + b"] /Count " + str(len(pages)).encode() + b" >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ]
    for i, page_content in enumerate(pages):
        page_id = 5 + i * 2
        stream_id = page_id + 1
        stream = page_content.encode("ascii")
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {WIDTH} {HEIGHT}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {stream_id} 0 R >>".encode()
        )
        objects.append(b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"endstream")

    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for index, obj in enumerate(objects, start=1):
        offsets.append(len(output))
        output.extend(f"{index} 0 obj\n".encode())
        output.extend(obj)
        output.extend(b"\nendobj\n")
    xref_offset = len(output)
    output.extend(f"xref\n0 {len(objects) + 1}\n".encode())
    output.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.extend(f"{offset:010d} 00000 n \n".encode())
    output.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    )
    path.write_bytes(output)


if __name__ == "__main__":
    make_pdf(Path(__file__).resolve().parents[1] / "pitch-deck.pdf")
