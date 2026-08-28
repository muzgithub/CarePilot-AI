"""CarePilot role-wise client demo PowerPoint — full clinic flow, all roles."""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

OUT = Path(__file__).resolve().parents[1] / "docs" / "CarePilot_Client_Demo.pptx"
OUT_FALLBACK = Path(__file__).resolve().parents[1] / "docs" / "CarePilot_Client_Demo.tmp.pptx"

INK = RGBColor(0x0B, 0x12, 0x20)
TEAL = RGBColor(0x0D, 0x94, 0x88)
TEAL_DEEP = RGBColor(0x0A, 0x5C, 0x55)
TEAL_SOFT = RGBColor(0xCC, 0xFB, 0xF1)
SLATE = RGBColor(0x1E, 0x29, 0x3B)
MUTED = RGBColor(0x64, 0x74, 0x8B)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
SURFACE = RGBColor(0xF1, 0xF5, 0xF9)
CARD = RGBColor(0xFF, 0xFF, 0xFF)
BORDER = RGBColor(0xE2, 0xE8, 0xF0)
AMBER = RGBColor(0xD9, 0x77, 0x06)
BLUE = RGBColor(0x25, 0x63, 0xEB)
ORANGE = RGBColor(0xC2, 0x41, 0x0C)
PURPLE = RGBColor(0x6D, 0x28, 0xD9)
LIVE_BG = RGBColor(0xEC, 0xFD, 0xF5)

DEVELOPER_NAME = "Muzaffar Ahmed"
DEVELOPER_CREDIT = f"Developed by {DEVELOPER_NAME}"


def font(run, size=18, bold=False, color=SLATE):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = "Calibri"


def rect(slide, l, t, w, h, fill, line=None):
    s = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(l), Inches(t), Inches(w), Inches(h))
    s.fill.solid()
    s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
    return s


def round_rect(slide, l, t, w, h, fill, line=None):
    s = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, Inches(l), Inches(t), Inches(w), Inches(h)
    )
    s.fill.solid()
    s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
    try:
        s.adjustments[0] = 0.08
    except Exception:
        pass
    return s


def bg_light(slide):
    rect(slide, 0, 0, 13.333, 7.5, SURFACE)
    rect(slide, 0, 0, 13.333, 0.08, TEAL)


def bg_dark(slide):
    rect(slide, 0, 0, 13.333, 7.5, TEAL_DEEP)
    rect(slide, 0, 0, 0.18, 7.5, TEAL)


def bg_role(slide, color):
    rect(slide, 0, 0, 13.333, 7.5, SURFACE)
    rect(slide, 0, 0, 13.333, 0.08, color)
    rect(slide, 0, 0, 0.14, 7.5, color)


def footer(slide, n, total, dark=False):
    color = TEAL_SOFT if dark else MUTED
    box = slide.shapes.add_textbox(Inches(0.55), Inches(7.05), Inches(10), Inches(0.3))
    r = box.text_frame.paragraphs[0].add_run()
    r.text = f"CarePilot AI  ·  Role-wise demo  ·  {DEVELOPER_CREDIT}"
    font(r, 11, False, color)
    num = slide.shapes.add_textbox(Inches(11.2), Inches(7.05), Inches(1.6), Inches(0.3))
    p = num.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.RIGHT
    r2 = p.add_run()
    r2.text = f"{n}  /  {total}"
    font(r2, 11, False, color)


def heading(slide, title, subtitle=None):
    t = slide.shapes.add_textbox(Inches(0.55), Inches(0.32), Inches(12.2), Inches(0.5))
    r = t.text_frame.paragraphs[0].add_run()
    r.text = title
    font(r, 28, True, INK)
    if subtitle:
        s = slide.shapes.add_textbox(Inches(0.55), Inches(0.85), Inches(12.2), Inches(0.35))
        sr = s.text_frame.paragraphs[0].add_run()
        sr.text = subtitle
        font(sr, 14, False, MUTED)


def badge(slide, text, l, t, fill=TEAL):
    w = max(1.35, 0.11 * len(text) + 0.75)
    round_rect(slide, l, t, w, 0.36, fill)
    box = slide.shapes.add_textbox(Inches(l), Inches(t + 0.03), Inches(w), Inches(0.3))
    p = box.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    font(r, 11, True, WHITE)


def card(slide, l, t, w, h, title, lines, accent=TEAL):
    round_rect(slide, l, t, w, h, CARD, BORDER)
    rect(slide, l, t, 0.1, h, accent)
    ht = slide.shapes.add_textbox(Inches(l + 0.28), Inches(t + 0.18), Inches(w - 0.4), Inches(0.35))
    hr = ht.text_frame.paragraphs[0].add_run()
    hr.text = title
    font(hr, 15, True, INK)
    body = slide.shapes.add_textbox(
        Inches(l + 0.28), Inches(t + 0.55), Inches(w - 0.4), Inches(h - 0.7)
    )
    tf = body.text_frame
    tf.word_wrap = True
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        r = p.add_run()
        r.text = line
        font(r, 13, False, SLATE)
        p.space_after = Pt(5)


def bullets(slide, items, l=0.55, t=1.45, w=12.2, size=18):
    box = slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(5.2))
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        r = p.add_run()
        r.text = item
        font(r, size, False, SLATE)
        p.space_after = Pt(9)


def save(prs):
    try:
        prs.save(OUT)
        print(f"Wrote {OUT}")
        # remove temp if any
        if OUT_FALLBACK.exists() and OUT_FALLBACK != OUT:
            try:
                OUT_FALLBACK.unlink()
            except OSError:
                pass
    except PermissionError:
        prs.save(OUT_FALLBACK)
        print(f"Wrote {OUT_FALLBACK} (close PowerPoint, then rename to {OUT.name})")


def make():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]
    total = 19
    n = 0

    def add():
        nonlocal n
        n += 1
        return prs.slides.add_slide(blank), n

    # ——— 1 Title ———
    s, i = add()
    bg_dark(s)
    t = s.shapes.add_textbox(Inches(0.8), Inches(1.6), Inches(11.5), Inches(0.85))
    r = t.text_frame.paragraphs[0].add_run()
    r.text = "CarePilot AI"
    font(r, 50, True, WHITE)
    sub = s.shapes.add_textbox(Inches(0.8), Inches(2.5), Inches(11.5), Inches(0.45))
    r = sub.text_frame.paragraphs[0].add_run()
    r.text = "Role-wise client demo — full clinic flow"
    font(r, 24, False, TEAL_SOFT)
    credit = s.shapes.add_textbox(Inches(0.8), Inches(3.05), Inches(11.5), Inches(0.35))
    cr = credit.text_frame.paragraphs[0].add_run()
    cr.text = DEVELOPER_CREDIT
    font(cr, 16, True, TEAL_SOFT)
    body = s.shapes.add_textbox(Inches(0.8), Inches(3.55), Inches(11.5), Inches(2.5))
    tf = body.text_frame
    for j, line in enumerate(
        [
            "Patient → Doctor → Medical → Admin",
            "Sick → Suggest → Book → Visit → Rx → Medicine → Pay",
            "EN · HI · TA  ·  Invoice PDF  ·  Care report PDF  ·  Lab images / scanned Rx",
            "Password: Password@123  ·  Not a medical diagnosis",
        ]
    ):
        p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
        rr = p.add_run()
        rr.text = line
        font(rr, 18, j == 0, WHITE if j == 0 else TEAL_SOFT)
        p.space_after = Pt(8)
    footer(s, i, total, dark=True)

    # ——— 2 Agenda ———
    s, i = add()
    bg_light(s)
    heading(s, "Demo agenda", "One continuous story — every role")
    card(s, 0.55, 1.4, 3.0, 4.9, "1 · Patient", ["EN / HI / TA", "Journey + care PDF", "Calendar · Reschedule", "Lab image upload", "Invoice PDF"], TEAL)
    card(s, 3.75, 1.4, 3.0, 4.9, "2 · Doctor", ["Desk · Visits first", "Complete → Issue Rx", "Scanned Rx extract", "Care report PDF", "Waiting queue"], BLUE)
    card(s, 6.95, 1.4, 3.0, 4.9, "3 · Medical", ["Today board", "Give medicines", "Desk collect", "Medicine fee", "Stock asks"], ORANGE)
    card(s, 10.15, 1.4, 2.7, 4.9, "4 · Admin", ["Today board first", "Pending · stock", "Lab + Rx notify", "One Analytics", "Care report"], PURPLE)
    footer(s, i, total)

    # ——— 3 Setup ———
    s, i = add()
    bg_light(s)
    heading(s, "Setup & accounts", "Seed + both terminals before you share")
    card(
        s,
        0.55,
        1.4,
        6.1,
        4.9,
        "Open",
        [
            "UI   http://localhost:5180",
            "API  http://localhost:5000/api/health",
            "",
            "server:  npm run seed && npm run dev",
            "client:  npm run dev",
            "",
            "Password for all demos:",
            "Password@123",
            "",
            DEVELOPER_CREDIT,
        ],
        TEAL,
    )
    card(
        s,
        6.9,
        1.4,
        5.9,
        4.9,
        "Logins",
        [
            "Patient   patient@carepilot.local",
            "Doctor    doctor@  or  pulm@",
            "Medical   medical@carepilot.local",
            "Admin     admin@carepilot.local",
            "",
            "Cough + wheeze → often Pulmonology",
            "→ use pulm@ on doctor desk",
        ],
        AMBER,
    )
    footer(s, i, total)

    # ——— 4 Journey ———
    s, i = add()
    bg_light(s)
    heading(s, "Entire clinic flow", "Roles hand off in order")
    steps = [
        ("Sick", "Patient", TEAL),
        ("Suggest", "Patient", TEAL),
        ("Book", "Patient", TEAL),
        ("Visit+Rx", "Doctor", BLUE),
        ("Medicine", "Medical", ORANGE),
        ("Pay", "Patient", TEAL),
    ]
    for idx, (label, role, color) in enumerate(steps):
        left = 0.5 + idx * 2.15
        round_rect(s, left, 1.7, 2.0, 2.0, CARD, BORDER)
        rect(s, left, 1.7, 2.0, 0.12, color)
        a = s.shapes.add_textbox(Inches(left), Inches(2.0), Inches(2.0), Inches(0.45))
        p = a.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = label
        font(r, 16, True, INK)
        b = s.shapes.add_textbox(Inches(left), Inches(2.55), Inches(2.0), Inches(0.7))
        p2 = b.text_frame.paragraphs[0]
        p2.alignment = PP_ALIGN.CENTER
        r2 = p2.add_run()
        r2.text = role
        font(r2, 14, False, color)
    bullets(
        s,
        [
            "Doctor fee after Complete visit · Medicine fee after Give · Invoice PDF after pay",
            "Journey progress Booked → Visit → Rx → Paid · Languages EN / HI / TA",
            "One Analytics menu · Admin Today board · Visits calendar / waiting queue",
        ],
        t=4.2,
        size=16,
    )
    footer(s, i, total)

    # ——— 5 Nav by role ———
    s, i = add()
    bg_light(s)
    heading(s, "Primary nav by role", "What each login sees in the header")
    card(s, 0.55, 1.35, 6.1, 2.4, "Patient", ["Home · Symptoms · Visits · Medicines · Payments · More"], TEAL)
    card(s, 6.9, 1.35, 5.9, 2.4, "Doctor", ["Doctor desk · Visits · Medicines · Patients · Symptoms · More"], BLUE)
    card(s, 0.55, 4.0, 6.1, 2.4, "Medical", ["Pharmacy · Prescriptions · Payments · Patients · More"], ORANGE)
    card(s, 6.9, 4.0, 5.9, 2.4, "Admin", ["Today board · Patients · Visits · Payments · Doctors · More"], PURPLE)
    footer(s, i, total)

    def role_divider(role, email, color, nav, does):
        s, i = add()
        bg_role(s, color)
        badge(s, "ROLE", 0.55, 1.25, color)
        heading(s, role, email)
        card(s, 0.55, 1.9, 6.1, 4.4, "Primary nav", nav, color)
        card(s, 6.9, 1.9, 5.9, 4.4, "In this demo we will", does, AMBER)
        footer(s, i, total)

    def live(role_color, step, title, account, watch, clicks, say):
        s, i = add()
        rect(s, 0, 0, 13.333, 7.5, LIVE_BG)
        rect(s, 0, 0, 13.333, 0.08, role_color)
        rect(s, 0, 0, 0.14, 7.5, role_color)
        heading(s, f"LIVE — {title}", f"Alt+Tab · {account}")
        badge(s, "LIVE APP", 0.55, 1.3, role_color)
        card(s, 0.55, 1.9, 4.0, 4.4, "Watch", watch, TEAL_DEEP)
        card(s, 4.75, 1.9, 4.0, 4.4, "Click", clicks, role_color)
        card(s, 8.95, 1.9, 3.85, 4.4, "Say", [say], AMBER)
        footer(s, i, total)

    # ——— PATIENT ———
    role_divider(
        "Patient",
        "patient@carepilot.local  ·  Password@123",
        TEAL,
        ["Home · Symptoms · Visits · Medicines · Payments · More", "Header: language · 🔔 · theme · Ask AI"],
        [
            "Show journey bar + language",
            "Enter symptoms (cough + wheeze)",
            "Suggest & book → Auto-book",
            "Visits: calendar / Reschedule",
            "Later: pay + download invoice",
        ],
    )
    live(
        TEAL,
        1,
        "Patient · Login & symptoms",
        "patient@carepilot.local",
        ["Patient chip login", "Primary nav + More", "Symptom form / Speak"],
        ["Patient → Sign in", "Tell your symptoms", "cough + wheeze → Submit"],
        "“We navigate care — we do not diagnose.”",
    )
    live(
        TEAL,
        2,
        "Patient · Suggest & book",
        "patient@carepilot.local",
        ["Suggested department", "Doctors in that dept only", "Auto-book · Doctor booked · 🔔"],
        ["Suggest & book screen", "Auto-book next slot", "Open 🔔 briefly"],
        "“Matching doctors only. One click books.”",
    )

    # ——— DOCTOR ———
    role_divider(
        "Doctor",
        "pulm@carepilot.local  (or doctor@)  ·  Password@123",
        BLUE,
        ["Doctor desk · Visits · Medicines · Patients · Symptoms · More"],
        [
            "Open assigned patient",
            "Complete visit → Issue Rx",
            "Upload scanned Rx / lab images",
            "Care report PDF",
        ],
    )
    live(
        BLUE,
        3,
        "Doctor · Complete + Issue Rx",
        "pulm@ / doctor@",
        ["Complete → Issue Rx button", "Calendar / waiting queue", "Doctor fee created", "Guided Rx banner"],
        ["Logout → pulm@", "Visits → Patient attended", "Complete visit → Issue Rx", "Save → Issue"],
        "“One guided path from visit to prescription.”",
    )

    # ——— MEDICAL ———
    role_divider(
        "Medical",
        "medical@carepilot.local  ·  Password@123",
        ORANGE,
        ["Pharmacy · Prescriptions · Payments · Patients · Symptoms · More", "Today board on Home · desk collect"],
        [
            "Pharmacy List / Give / Stock",
            "Give issued Rx",
            "Medicine fee created",
            "Optional: stock ask to Admin",
        ],
    )
    live(
        ORANGE,
        4,
        "Medical · Give medicines",
        "medical@carepilot.local",
        ["Give tab", "Issued prescription", "Medicine fee", "Payments → Mark received"],
        ["Logout → Medical", "Pharmacy → Give", "Payments → desk collect"],
        "“Medicines given → collect Medicine fee at desk or patient pays online.”",
    )

    # ——— PATIENT PAY ———
    live(
        TEAL,
        5,
        "Patient · Pay + invoice PDF",
        "patient@carepilot.local",
        ["Doctor fee + Medicine fee", "Razorpay test · desk collect", "Guest pay link · invoice PDF", "Combined pay banner"],
        ["Logout → Patient", "Payments → Pay now", "Download invoice PDF"],
        "“Pay online, at desk, or via guest link — printable invoice.”",
    )

    # ——— ADMIN ———
    role_divider(
        "Admin",
        "admin@carepilot.local  ·  Password@123",
        PURPLE,
        ["Today board · Patients · Visits · Payments · Doctors · More"],
        [
            "Today board on Home",
            "Pending fees · low stock · unread",
            "Lab images + scanned Rx notify",
            "One Analytics (merged)",
        ],
    )
    live(
        PURPLE,
        6,
        "Admin · Today board",
        "admin@carepilot.local",
        ["Today board cards", "Waiting queue", "One Analytics menu", "Lab upload notifies doctor"],
        ["Login Admin", "Home → Today board", "More → Analytics only"],
        "“Ops snapshot first — one Analytics menu.”",
    )

    # ——— Recap ———
    s, i = add()
    bg_light(s)
    heading(s, "End-to-end recap", "What the client just saw")
    bullets(
        s,
        [
            "Patient: journey bar · Suggest & book · Razorpay/desk pay + invoice PDF",
            "Doctor: Complete visit → Issue Rx · Today board · desk collect",
            "Medical: Give medicines → Medicine fee · Payments desk collect",
            "Admin: Today board · Razorpay · reminders with pay link",
            "Shared: EN/HI/TA · RBAC · Gemini→rules · 🔔/SMTP · theme · Ask AI · ▶ Demo",
        ],
        t=1.5,
        size=18,
    )
    footer(s, i, total)

    # ——— Credits ———
    s, i = add()
    bg_light(s)
    heading(s, "About this build", DEVELOPER_CREDIT)
    card(
        s,
        0.55,
        1.45,
        6.1,
        4.85,
        "Product",
        [
            "CarePilot AI — MERN care navigation platform",
            "Patient · Doctor · Medical · Admin roles",
            "AI routing + clinic ops + Razorpay payments",
            "EN / HI / TA · invoice PDF · guest pay links",
            "Not a medical diagnosis — care navigator only",
        ],
        TEAL,
    )
    card(
        s,
        6.9,
        1.45,
        5.9,
        4.85,
        "Developer",
        [
            DEVELOPER_NAME,
            DEVELOPER_CREDIT,
            "",
            "Full stack: React · Node · MongoDB",
            "Demo script: docs/CAREPILOT_CLIENT_DEMO.md",
            "Regenerate deck: python scripts/generate_client_demo.py",
        ],
        PURPLE,
    )
    footer(s, i, total)

    # ——— Safety ———
    s, i = add()
    bg_light(s)
    heading(s, "Safety & trust", "Always leave this with the client")
    bullets(
        s,
        [
            "CarePilot is a care navigator — not a medical diagnosis",
            "AI suggests department / wording — humans confirm care",
            "Each role sees only what RBAC allows",
            "Ask AI is role-scoped · disclaimer on AI surfaces",
        ],
        t=1.6,
        size=19,
    )
    footer(s, i, total)

    # ——— Thanks ———
    s, i = add()
    bg_dark(s)
    t = s.shapes.add_textbox(Inches(0.8), Inches(2.0), Inches(11.5), Inches(0.85))
    r = t.text_frame.paragraphs[0].add_run()
    r.text = "Thank you"
    font(r, 50, True, WHITE)
    sub = s.shapes.add_textbox(Inches(0.8), Inches(3.0), Inches(11.5), Inches(2.4))
    tf = sub.text_frame
    for j, line in enumerate(
        [
            "Questions?",
            "Patient → Doctor → Medical → Admin",
            "Sick → Suggest → Book → Visit → Rx → Medicine → Pay",
            "Password@123  ·  localhost:5180  ·  Backup: ▶ Demo → Full story",
            DEVELOPER_CREDIT,
        ]
    ):
        p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
        rr = p.add_run()
        rr.text = line
        font(rr, 18, False, TEAL_SOFT)
        p.space_after = Pt(8)
    footer(s, i, total, dark=True)

    assert n == total, f"expected {total}, got {n}"
    save(prs)


if __name__ == "__main__":
    make()
