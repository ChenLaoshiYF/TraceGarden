"""Cross-check the 150 proposal IDs against release evidence, including old releases."""
from pathlib import Path
import re

DOCS = Path(__file__).resolve().parents[1] / "docs"


def ledger():
    records = {}
    early = [("rounds", 82, "提示阻焊桥"), ("04", 30, "提案 30"), ("04", 37, "提案 37")]
    for file, item, marker in early:
        if marker not in (DOCS / (file + ".md")).read_text("utf8"):
            raise ValueError(f"Missing {file} evidence for {item}")
        records[item] = file
    # The numbered acceptance tables start at v0.5. Rows may cover ranges.
    for file in sorted(DOCS.glob("[0-9][0-9]*.md")):
        if not file.stem.isdigit() or int(file.stem) < 5:
            continue
        for row in file.read_text("utf8").splitlines():
            cells = [s.strip() for s in row.split("|")]
            if len(cells) < 5 or cells[0] or not re.fullmatch(r"\d+(?:[、–]\d+)*", cells[1]):
                continue
            if not cells[2] or not cells[3]:
                raise ValueError(f"Missing scope or verification in {file.name} for {cells[1]}")
            for span in cells[1].split("、"):
                ends = [int(s) for s in span.split("–")]
                if not (1 <= ends[0] <= ends[-1] <= 150) or len(ends) > 2:
                    raise ValueError(f"Invalid ID range {span} in {file.name}")
                for number in range(ends[0], ends[-1] + 1):
                    records[number] = file.stem
    return records


def check(text, evidence):
    items = re.findall(r"^- \[([ x])\] (\d+)[^\S\r\n]+(\S[^\r\n]*)$", text, re.MULTILINE)
    numbers = [int(number) for _, number, _ in items]
    if sorted(numbers) != list(range(1, 151)):
        raise ValueError(f"Missing, duplicate or invalid IDs: {[i for i in range(1,151) if numbers.count(i)!=1]}")
    checked = {int(number) for mark, number, _ in items if mark == "x"}
    if checked != set(evidence):
        raise ValueError(f"No release evidence: {sorted(checked-set(evidence))}, "
                         f"previously accepted but now unchecked: {sorted(set(evidence)-checked)}")
    return sorted(set(numbers) - checked)


if __name__ == "__main__":
    source = (DOCS / "ideas.md").read_text("utf8")
    records = ledger()
    pending = check(source, records)
    # An accidental drop, duplication, unsupported check or silent uncheck must fail.
    first = next(row for row in source.splitlines() if row.startswith("- [x]"))
    for broken in (source.replace(first, ""), source + "\n" + first,
                   source.replace("[ ]", "[x]", 1), source.replace("[x]", "[ ]", 1)):
        if broken == source:
            continue
        try:
            check(broken, records)
        except ValueError:
            continue
        raise AssertionError("A damaged proposal list passed validation")
    print(f"150 tracked proposals, {len(records)} with release evidence, {len(pending)} pending")
    print("Pending IDs", *pending)

    details = re.findall(r"^- \[([ x])\] D(\d{4}) (.+)$", (DOCS / "improvements.md").read_text("utf8"), re.M)
    assert [int(n) for _, n, _ in details] == list(range(1, 1001))
    assert len({s.strip() for _, _, s in details}) == 1000
    print("Verified detail IDs", len(details), "reviewed", sum(x == "x" for x, _, _ in details))
