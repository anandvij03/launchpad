"""Live catalog audit. Run from launchpad with python tests/catalog-audit/audit.py.

Use --ror with a ROR v2 JSON array or release ZIP for a resumable discovery sweep.
Results go under coverage/catalog-audit by default. --retry revisits failed cases.
Use a fresh --out directory for an independent baseline. No application login needed.
"""

import argparse
import hashlib
import json
import re
import subprocess
import sys
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent.parent

# Query, title pattern, level and official host/path. A different award or campus cannot pass.
MANIPAL = [
    ("Aeronautical", r"B\.?\s*Tech.*Aeronautical", "Undergraduate",
     "manipal.edu/academics/programs/btech-aeronautical-engineering-mit-manipal"),
    ("Aeronautical", r"M\.?\s*Tech.*Aeronautical.*Avionics", "Graduate",
     "manipal.edu/academics/programs/mtech-in-avionics-mit-manipal"),
]
KNOWN = {
    "University of Texas at Austin": [
        ("Aerospace", r"Aerospace Engineering \(BSAsE\)$", "Undergraduate",
         "catalog.utexas.edu/undergraduate/programs/aerospace-engineering-bsase/"),
        ("Aerospace", r"Aerospace Engineering \(MSE\)$", "Graduate",
         "catalog.utexas.edu/graduate/programs/aerospace-engineering-mse/"),
    ],
    "Pennsylvania State University": [
        ("Aerospace", r"Aerospace Engineering.*Master of Science.*M\.S\.", "Graduate",
         "bulletins.psu.edu/graduate/programs/majors/aerospace-engineering/"),
    ],
    "Eindhoven University of Technology": [
        ("Applied Physics", r"^Bachelor Applied Physics$", "Undergraduate",
         "tue.nl/en/education/bachelor-college/bachelor-applied-physics"),
        ("Applied Physics", r"^Master Applied Physics$", "Graduate",
         "tue.nl/en/education/graduate-school/master-applied-physics"),
    ],
    "University of Toronto": [
        ("Aerospace", r"Aerospace Science and Engineering.*Master of Applied Science", "Graduate",
         "sgs.calendar.utoronto.ca/degree/Aerospace-Studies"),
    ],
    "Toyota Institute of Technology": [
        ("Master", r"修士課程.*先端工学専攻", "Graduate", "toyota-ti.ac.jp/academics/master/"),
        ("Doctor", r"博士後期課程.*専攻", "Graduate", "toyota-ti.ac.jp/academics/doctor/"),
        ("Undergraduate", r"工学部.*学科", "Undergraduate", "toyota-ti.ac.jp/academics/gakubu/"),
    ],
    "Amrita Vishwa Vidyapeetham": [
        ("Aerospace", r"B\.?\s*Tech\.? in Aerospace Engineering", "Undergraduate", "amrita.edu/program/btech-aero-space-engineering/"),
    ],
    "Georgia Institute of Technology": [
        ("Aerospace", r"Aerospace Engineering \(BS\)$", "Undergraduate", "gatech.edu/academics/degrees/bachelors/"),
        ("Aerospace", r"Aerospace Engineering \(MS\)$", "Graduate", "gatech.edu/academics/degrees/masters/"),
    ],
    "University of Colorado Boulder": [
        ("Aerospace", r"Aerospace Engineering Sciences.*Bachelor of Science \(BSAE\)$", "Undergraduate", "catalog.colorado.edu/undergraduate/"),
        ("Aerospace", r"Aerospace Engineering Sciences.*Master of Science \(MS\)$", "Graduate", "catalog.colorado.edu/graduate/"),
        ("Aerospace", r"Aerospace Engineering Sciences.*Doctor of Philosophy \(PhD\)$", "Graduate", "catalog.colorado.edu/graduate/"),
    ],
    "University of Illinois Urbana-Champaign": [
        ("Aerospace", r"Aerospace Engineering", "Undergraduate", "myillini.illinois.edu/Programs/MajorDetail/"),
        ("Aerospace", r"Aerospace Engineering.*\bM\.?S\b", "Graduate",
         ["catalog.illinois.edu/graduate/engineering/aerospace-engineering-ms/", "aerospace.illinois.edu/academics/graduate/ms-degree-program/"]),
        ("Aerospace", r"Aerospace Engineering.*Ph\.?D", "Graduate",
         ["catalog.illinois.edu/graduate/engineering/aerospace-engineering-phd/", "aerospace.illinois.edu/academics/graduate/phd-program"]),
    ],
    "Manipal Institute of Technology": MANIPAL,
    "Manipal Academy of Higher Education": MANIPAL,
    "Massachusetts Institute of Technology": [
        ("AeroAstro", r"Master of Science in Aeronautics and Astronautics.*SM", "Graduate", "oge.mit.edu/programs/aeronautics-and-astronautics/"),
    ],
    "Illinois Institute of Technology": [
        ("Aerospace", r"^Aerospace Engineering$", "Undergraduate", "catalog.iit.edu/undergraduate/"),
    ],
    "University of Edinburgh": [
        ("Chemical Engineering", r"Chemical Engineering BEng", "Undergraduate", "study.ed.ac.uk/programmes/undergraduate/"),
        ("Advanced Chemical Engineering", r"Advanced Chemical Engineering MSc", "Graduate", "study.ed.ac.uk/programmes/postgraduate-taught/"),
    ],
}


PICKER_TARGETS = {
    "Toyota Institute of Technology": "https://ror.org/001hv0k59",
    "University of Texas at Austin": "https://ror.org/00hj54h04",
}


def export_records(path):
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            files = [n for n in archive.namelist() if n.endswith("-data.json") and "v2" in n]
            if len(files) != 1:
                raise ValueError("Expected one v2 data JSON file in the ROR release ZIP")
            with archive.open(files[0]) as stream:
                return json.load(stream)
    with path.open(encoding="utf-8") as stream:
        return json.load(stream)


def cases(args):
    if args.ror:
        for item in export_records(args.ror):
            if item["status"] == "active" and "education" in [t.lower() for t in item["types"]]:
                name = next(n["value"] for n in item["names"] if "ror_display" in n["types"])
                yield name, item["id"].rsplit("/", 1)[-1], []
    else:
        for name in args.university or KNOWN:
            yield name, None, KNOWN.get(name, [])


def matches(program, pattern, level, official):
    if isinstance(official, list):
        return any(matches(program, pattern, level, source) for source in official)
    source = urlsplit(program["url"])
    host, _, path = official.partition("/")
    return (source.scheme == "https" and (source.hostname or "").removeprefix("www.") == host
            and source.path.startswith("/" + path) and program["level"] == level
            and re.search(pattern, program["title"], re.IGNORECASE))


def run(name, ror_id, expectations):
    queries = list(dict.fromkeys(check[0] for check in expectations))
    payload = json.dumps(dict(name=name, id=ror_id, expectedId=PICKER_TARGETS.get(name), queries=queries))
    command = ["node", "--use-system-ca", "--experimental-strip-types", str(HERE / "lookup.mjs"), payload]
    try:
        proc = subprocess.run(command, cwd=PROJECT, capture_output=True, text=True,
                              encoding="utf-8", timeout=60 + 40 * len(queries), check=True)
        report = json.loads(proc.stdout)
    except subprocess.CalledProcessError as exc:
        # Dependency or runtime failures invalidate the entire run; don't checkpoint them as site failures.
        sys.exit(exc.stderr or str(exc))
    except subprocess.TimeoutExpired:
        report = {"stage": "timeout", "error": "Worker timed out"}
    report.update(university=name, checked_at=datetime.now(timezone.utc).isoformat(), checks=[])
    for query, pattern, level, official in expectations:
        results = report.get("searches", {}).get(query, {}).get("programs", [])
        rank = next((i for i, p in enumerate(results, 1) if matches(p, pattern, level, official)), None)
        report["checks"].append(dict(query=query, expected=pattern, level=level, official=official, rank=rank))
    if report.get("error"):
        status = "error"
    elif report["stage"] != "indexed":
        status = report["stage"]
    elif expectations:
        status = "pass" if all(0 < (c["rank"] or 0) <= 5 for c in report["checks"]) else "degree_miss"
    else:
        status = "indexed_unverified"
    return dict(report, status=status)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument("--ror", type=Path, help="ROR v2 export JSON or ZIP")
    inputs.add_argument("--university", action="append", help="Check a name; repeat for multiple universities")
    parser.add_argument("--out", type=Path, default=PROJECT / "coverage/catalog-audit")
    parser.add_argument("--limit", type=int, default=25, help="Maximum new or retried universities per run")
    parser.add_argument("--retry", action="store_true", help="Rerun failures from a previous run")
    args = parser.parse_args()
    if args.limit < 1:
        parser.error("--limit must be positive")
    args.out.mkdir(parents=True, exist_ok=True)
    ran = skipped = 0
    counts = Counter()
    for name, ror_id, expectations in cases(args):
        key = hashlib.sha256(json.dumps([name, ror_id, expectations, PICKER_TARGETS.get(name)]).encode()).hexdigest()[:12]
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60]
        path = args.out / f"{slug}-{key}.json"
        if path.exists():
            previous = json.loads(path.read_text(encoding="utf-8"))
            if not args.retry or previous["status"] in {"pass", "indexed_unverified"}:
                skipped += 1
                counts[previous["status"]] += 1
                continue
        if ran >= args.limit:
            break
        report = run(name, ror_id, expectations)
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        temp.replace(path)
        ran += 1
        counts[report["status"]] += 1
        print(f"{name}: {report['status']}  {report.get('timings_ms', {})}", flush=True)
    print(f"Ran {ran}, resumed {skipped}. {dict(counts)}")
    return int(any(s not in {"pass", "indexed_unverified"} for s in counts))


if __name__ == "__main__":
    sys.exit(main())
