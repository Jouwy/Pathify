"""Build the CS301 lecture PDFs from the same catalog used in CoursePath AI."""

import argparse
import json
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
LABEL = "Sample course materials — created for hackathon demonstration."
INK = colors.HexColor("#192B25")
MUTED = colors.HexColor("#435B50")
ACCENT = colors.HexColor("#086450")
TINT = colors.HexColor("#E8F5EE")
LINE = colors.HexColor("#D0E3D9")
WIDTH = A4[0] - 100
# ReportLab's built-in fonts cover the Latin text and em dash through WinAnsi.
PRINT_TEXT = str.maketrans({"−": "-", "≤": "<=", "≥": ">=", "→": "->"})

STYLES = {
    "title": ParagraphStyle("Title", fontName="Helvetica-Bold", fontSize=29, leading=34, textColor=INK, spaceAfter=8),
    "lead": ParagraphStyle("Lead", fontName="Helvetica", fontSize=12, leading=17, textColor=MUTED, spaceAfter=17),
    "heading": ParagraphStyle("Heading", fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=INK, spaceBefore=14, spaceAfter=5, keepWithNext=True),
    "body": ParagraphStyle("Body", fontName="Helvetica", fontSize=11, leading=16, textColor=INK, spaceAfter=6),
    "label": ParagraphStyle("Label", fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=ACCENT, spaceAfter=12),
    "item": ParagraphStyle("Item", fontName="Helvetica", fontSize=11, leading=16, textColor=INK, leftIndent=21, bulletIndent=2, spaceAfter=4),
    "cell": ParagraphStyle("Cell", fontName="Helvetica", fontSize=10, leading=14, textColor=INK),
    "cellHead": ParagraphStyle("CellHead", fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=ACCENT),
    "array": ParagraphStyle("Array", fontName="Helvetica", fontSize=10, leading=14, textColor=INK, alignment=TA_CENTER),
    "arrayHead": ParagraphStyle("ArrayHead", fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=ACCENT, alignment=TA_CENTER),
}


def paragraph(text, style="body", bullet=None):
    markup = escape(str(text).translate(PRINT_TEXT)).replace("₂", "<sub>2</sub>")
    return Paragraph(markup, STYLES[style], bulletText=bullet)


def table(headers, rows, widths, centered=False):
    cells = [[paragraph(value, "arrayHead" if centered and index else "cellHead") for index, value in enumerate(headers)]]
    cells.extend([paragraph(value, "array" if centered and index else "cell") for index, value in enumerate(row)] for row in rows)
    result = Table(cells, colWidths=widths, repeatRows=1, hAlign="LEFT")
    result.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), TINT),
        ("LINEBELOW", (0, 0), (-1, 0), 0.75, LINE),
        ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]))
    return result


def add_example(story, example):
    story.append(paragraph(example["title"], "heading"))
    if "values" in example:
        values = example["values"]
        story.extend([
            table(["Index", *range(len(values))], [["Value", *values]], [64] + [(WIDTH - 64) / len(values)] * len(values), centered=True),
            Spacer(1, 11),
            table(
                ["Bounds", "Mid", "Value", "Decision"],
                [[f"[{step['low']}, {step['high']}]", step["mid"], values[step["mid"]], step["explanation"]] for step in example["steps"]],
                [64, 46, 56, WIDTH - 166],
            ),
        ])
    else:
        headers = example["headers"]
        initial_width = WIDTH * 0.33
        widths = [initial_width] + [(WIDTH - initial_width) / (len(headers) - 1)] * (len(headers) - 1)
        story.append(table(headers, example["rows"], widths))


def generate(course, chapter, index):
    destination = ROOT / "public" / "materials" / course["id"].lower() / f"{chapter['id']}.pdf"
    destination.parent.mkdir(parents=True, exist_ok=True)
    title = chapter["title"]
    doc = SimpleDocTemplate(
        str(destination), pagesize=A4, title=f"{course['id']} | {title}", author="CoursePath AI",
        subject=LABEL, leftMargin=44, rightMargin=44, topMargin=84, bottomMargin=65,
    )

    def chrome(canvas, document):
        width, height = document.pagesize
        canvas.saveState()
        canvas.setFillColor(ACCENT)
        canvas.roundRect(50, height - 55, 13, 13, 3, fill=1, stroke=0)
        canvas.setFont("Helvetica-Bold", 11)
        canvas.drawString(70, height - 53, "COURSEPATH AI")
        canvas.setFont("Helvetica", 10)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(width - 50, height - 53, f"{course['id']}  /  CHAPTER {index}")
        canvas.setStrokeColor(LINE)
        canvas.line(50, height - 65, width - 50, height - 65)
        canvas.line(50, 52, width - 50, 52)
        canvas.setFont("Helvetica", 9)
        canvas.drawString(50, 35, LABEL)
        canvas.drawRightString(width - 50, 35, str(document.page))
        canvas.restoreState()

    sections = {section["id"]: section for section in chapter["noteSections"]}
    story = [
        paragraph("LECTURE NOTES", "label"),
        paragraph(title, "title"),
        paragraph(chapter["description"], "lead"),
        paragraph("Learning objectives", "heading"),
        *(paragraph(objective, "item", "•") for objective in chapter["objectives"]),
    ]
    for section in (sections["concept"], sections["example"]):
        story.extend([paragraph(section["title"], "heading"), paragraph(section["body"])])
    add_example(story, chapter["workedExample"])
    story.extend([
        PageBreak(),
        paragraph(title.upper(), "label"),
        paragraph("Method and practice", "title"),
        paragraph("Step-by-step method", "heading"),
        *(paragraph(step, "item", f"{number}.") for number, step in enumerate(chapter["lesson"]["steps"], 1)),
        paragraph(sections["detail"]["title"], "heading"),
        paragraph(sections["detail"]["body"]),
        paragraph("Practice exercise", "heading"),
        paragraph(chapter["exercise"]["prompt"]),
        paragraph("Worked answer", "heading"),
        paragraph(chapter["exercise"]["answer"]),
        paragraph("Quick review", "heading"),
        paragraph(chapter["lesson"]["summary"]),
    ])
    doc.build(story, onFirstPage=chrome, onLaterPages=chrome)
    print(destination.relative_to(ROOT))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("chapter_id", nargs="?", help="Generate only this CS301 chapter")
    args = parser.parse_args()
    catalog = json.loads((ROOT / "src" / "data" / "catalog.json").read_text(encoding="utf-8"))
    course = next(item for item in catalog if item["id"] == "CS301")
    selected = [
        (index, chapter) for index, chapter in enumerate(course["chapters"], 1)
        if not args.chapter_id or chapter["id"] == args.chapter_id
    ]
    if not selected:
        parser.error(f"Unknown CS301 chapter: {args.chapter_id}")
    for index, chapter in selected:
        generate(course, chapter, index)


if __name__ == "__main__":
    main()
