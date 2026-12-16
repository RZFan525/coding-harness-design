#!/usr/bin/env python3
"""Regenerate the project page's data from the paper's LaTeX result tables.

The page never hard-codes the 176-setting result grid. This script parses the
same .tex tables that the paper compiles and writes:

  docs/assets/js/data.js        data for the interactive results explorer
  docs/assets/data/results.csv  the same 176 settings as a downloadable file
  docs/index.html               the static tables between `<!-- build:NAME -->`
                                and `<!-- /build:NAME -->` markers (recall usage
                                and the two "off -> on" comparison tables)

Usage:
    python3 tools/build_data.py /path/to/paper/tables [docs]

`tables/` must contain results_swe.tex, results_terminal.tex and
recall_usage.tex (the files \\input by the paper).
"""
import csv
import io
import json
import re
import sys
from pathlib import Path

MODELS = [
    {"id": "n30", "name": "Nemotron-3 30B", "short": "30B", "family": "Nemotron-3",
     "priceIn": 0.05, "priceOut": 0.20},
    {"id": "n120", "name": "Nemotron-3 120B", "short": "120B", "family": "Nemotron-3",
     "priceIn": 0.08, "priceOut": 0.45},
    {"id": "n550", "name": "Nemotron-3 550B", "short": "550B", "family": "Nemotron-3",
     "priceIn": 0.50, "priceOut": 2.20},
    {"id": "mistral", "name": "Mistral-Medium-3.5-128B", "short": "Mistral", "family": "Mistral",
     "priceIn": 1.50, "priceOut": 7.50},
]
# Label used in the page's narrow tables (matches the paper's table header).
TABLE_NAME = {"n30": "Nemotron-3 30B", "n120": "Nemotron-3 120B", "n550": "Nemotron-3 550B",
              "mistral": "Mistral-3.5 128B"}
WINDOWS = ["32k", "64k", "96k", "128k"]
TIERS = ["T0", "T1", "T2", "T3", "T4"]
BENCHMARKS = [("swe", "SWE-Bench Verified", 500, "results_swe.tex"),
              ("tb", "Terminal-Bench 2.1", 89, "results_terminal.tex")]
MINUS = "−"
NUM = re.compile(r"(\d+\.\d+)")


# ----------------------------------------------------------------- parsing
def parse_cell(cell):
    """Return (value, significant, bold) for one table cell."""
    m = NUM.search(cell)
    if not m:
        raise ValueError(f"no number in cell: {cell!r}")
    return float(m.group(1)), r"\textsuperscript{*}" in cell, r"\textbf" in cell


def parse_results(path):
    """Parse a results_*.tex table into {model_id: {grid, noplan, bash}}."""
    out = {m["id"]: {"grid": {t: [None] * 4 for t in TIERS}} for m in MODELS}
    window = None
    seen = 0
    for raw in Path(path).read_text().splitlines():
        line = raw.strip()
        if not line.endswith(r"\\") or "&" not in line:
            continue
        cells = [c.strip() for c in line[:-2].split("&")]
        if len(cells) != 10:
            continue
        w = re.search(r"\{(\d+)K\}", cells[0])
        if w:
            window = w.group(1) + "k"
        label = cells[1]
        if window is None or not label.startswith("T"):
            continue
        entries = []
        for i in range(4):
            sr, sig, bold = parse_cell(cells[2 + 2 * i])
            cost, _, _ = parse_cell(cells[3 + 2 * i])
            entries.append({"sr": sr, "cost": cost, "sig": sig, "best": bold})
        for model, entry in zip(MODELS, entries):
            slot = out[model["id"]]
            if label in TIERS:
                slot["grid"][label][WINDOWS.index(window)] = entry
            elif "plan" in label:
                slot["noplan"] = entry
            elif "bash" in label:
                slot["bash"] = entry
            else:
                raise ValueError(f"unknown row label {label!r}")
        seen += 1
    if seen != 22:
        raise ValueError(f"{path}: expected 22 setting rows, parsed {seen}")
    for mid, slot in out.items():
        for tier in TIERS:
            if any(v is None for v in slot["grid"][tier]):
                raise ValueError(f"{path}: missing cell for {mid}/{tier}")
        if "noplan" not in slot or "bash" not in slot:
            raise ValueError(f"{path}: missing ablation rows for {mid}")
    return out


def parse_recall(path):
    """Parse recall_usage.tex into {model_id: {T2: {swe: [...], tb: [...]}, T4: ...}}."""
    out = {}
    current = None
    names = {m["name"]: m["id"] for m in MODELS}
    for raw in Path(path).read_text().splitlines():
        line = raw.strip()
        for name, mid in names.items():
            if line.startswith(name):
                current = mid
        if not line.endswith(r"\\") or "&" not in line:
            continue
        cells = [c.strip() for c in line[:-2].split("&")]
        if len(cells) != 10 or cells[1] not in ("T2", "T4"):
            continue
        vals = [float(c) for c in cells[2:]]
        out.setdefault(current, {})[cells[1]] = {"swe": vals[:4], "tb": vals[4:]}
    if len(out) != 4 or any(set(v) != {"T2", "T4"} for v in out.values()):
        raise ValueError(f"{path}: unexpected recall table shape")
    return out


# ------------------------------------------------------------------- outputs
def build_csv(data):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["benchmark", "model", "context_window", "context_strategy", "planning", "action_space",
                "success_rate_pct", "mean_cost_usd", "significant_vs_baseline_q05", "baseline"])
    for key, name, _, _ in BENCHMARKS:
        for m in MODELS:
            r = data["benchmarks"][key]["results"][m["id"]]
            for wi, win in enumerate(WINDOWS):
                for t in TIERS:
                    c = r["grid"][t][wi]
                    w.writerow([name, m["name"], win, t, "on", "predefined_tools", f"{c['sr']:.2f}", f"{c['cost']:.2f}",
                                "" if t == "T0" else str(c["sig"]).lower(), "" if t == "T0" else f"T0 at {win}"])
            for field, plan, act in (("noplan", "off", "predefined_tools"), ("bash", "on", "bash_only")):
                c = r[field]
                w.writerow([name, m["name"], "128k", "T4", plan, act, f"{c['sr']:.2f}", f"{c['cost']:.2f}",
                            str(c["sig"]).lower(), "T4 at 128k"])
    return buf.getvalue()


def model_cell(mid):
    short = next(m["short"] for m in MODELS if m["id"] == mid)
    return f'<span class="m-full">{TABLE_NAME[mid]}</span><span class="m-short">{short}</span>'


def signed(v):
    r = f"{abs(v):.1f}"
    return r if float(r) == 0 else ("+" if v > 0 else MINUS) + r


def delta_rows(data, field):
    """Rows comparing an ablation (`noplan` or `bash`) with the T4/128k baseline."""
    out = []
    for key, name, tasks, _ in BENCHMARKS:
        out.append('              <tbody role="rowgroup">')
        out.append(f'                <tr class="sub-h" role="row"><th role="columnheader" scope="rowgroup" colspan="4">{name}</th></tr>')
        for m in MODELS:
            r = data["benchmarks"][key]["results"][m["id"]]
            off, on = r[field], r["grid"]["T4"][3]
            # Success rates are k / n, so differences are computed on task counts.
            d = (round(on["sr"] * tasks / 100) - round(off["sr"] * tasks / 100)) / tasks * 100
            cls = "n d" + (" sig" if off["sig"] else "")
            star = "<sup>*</sup>" if off["sig"] else ""
            out.append(
                f'                <tr role="row"><th role="rowheader" scope="row">{model_cell(m["id"])}</th>'
                f'<td role="cell" class="n" data-label="Success rate">{off["sr"]:.1f} <span class="to">→</span> {on["sr"]:.1f}</td>'
                f'<td role="cell" class="{cls}" data-label="Change">{signed(d)}{star}</td>'
                f'<td role="cell" class="n" data-label="Cost">${off["cost"]:.2f} <span class="to">→</span> ${on["cost"]:.2f}</td></tr>')
        out.append("              </tbody>")
    return "\n".join(out)


def heat_class(v):
    if v == 0:
        return "z"
    for limit, cls in ((0.1, "h1"), (0.3, "h2"), (1.0, "h3"), (3.0, "h4")):
        if v < limit:
            return cls
    return "h5"


def recall_rows(data):
    out = []
    for key, name, _, _ in BENCHMARKS:
        out.append("              <tbody>")
        out.append(f'                <tr class="sub-h"><th scope="rowgroup" colspan="6">{name}</th></tr>')
        for m in MODELS:
            for i, tier in enumerate(("T2", "T4")):
                cells = "".join(f'<td class="n {heat_class(v)}">{"0" if v == 0 else f"{v:.3f}"}</td>'
                                for v in data["recall"][m["id"]][tier][key])
                head = f'<th scope="rowgroup" rowspan="2">{model_cell(m["id"])}</th>' if i == 0 else ""
                cls = ' class="grp-top"' if i == 0 else ""
                out.append(f'                <tr{cls}>{head}<th scope="row">{tier}</th>{cells}</tr>')
        out.append("              </tbody>")
    return "\n".join(out)


def patch_html(path, regions):
    """Replace what sits between `<!-- build:NAME -->` and `<!-- /build:NAME -->`."""
    html = path.read_text()
    for name, body in regions.items():
        pat = re.compile(r"(<!-- build:%s -->)(.*?)([ \t]*<!-- /build:%s -->)" % (name, name), re.S)
        if len(pat.findall(html)) != 1:
            raise ValueError(f"{path}: expected exactly one build:{name} region")
        html = pat.sub(lambda m: m.group(1) + "\n" + body + "\n" + m.group(3), html)
    path.write_text(html)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    tables = Path(sys.argv[1])
    docs = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("docs")
    data = {
        "models": MODELS,
        "windows": WINDOWS,
        "tiers": [
            {"id": "T0", "label": "No management", "mech": []},
            {"id": "T1", "label": "Elision", "mech": ["M1"]},
            {"id": "T2", "label": "Elision + recall", "mech": ["M1", "M2"]},
            {"id": "T3", "label": "Summarization", "mech": ["M3"]},
            {"id": "T4", "label": "Elision + recall + summarization", "mech": ["M1", "M2", "M3"]},
        ],
        "benchmarks": {key: {"name": name, "tasks": tasks, "results": parse_results(tables / fname)}
                       for key, name, tasks, fname in BENCHMARKS},
        "recall": parse_recall(tables / "recall_usage.tex"),
    }
    (docs / "assets/js").mkdir(parents=True, exist_ok=True)
    (docs / "assets/data").mkdir(parents=True, exist_ok=True)
    (docs / "assets/js/data.js").write_text(
        "/* Generated by tools/build_data.py from the paper's LaTeX tables. Do not edit by hand. */\n"
        f"window.HARNESS_DATA = {json.dumps(data, indent=1, ensure_ascii=False)};\n")
    (docs / "assets/data/results.csv").write_text(build_csv(data))
    index = docs / "index.html"
    if index.exists():
        patch_html(index, {"recall": recall_rows(data),
                           "delta-planning": delta_rows(data, "noplan"),
                           "delta-tools": delta_rows(data, "bash")})
    n = sum(len(b["results"]) * 22 for b in data["benchmarks"].values())
    print(f"wrote {n} settings to {docs}/assets/js/data.js and {docs}/assets/data/results.csv"
          + ("; refreshed the static tables in index.html" if index.exists() else ""))


if __name__ == "__main__":
    main()
