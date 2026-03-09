#!/usr/bin/env python3
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[1]
PORTFOLIO_DIR = ROOT / "portfolio"
OUTPUT_JSON = ROOT / "prints.json"
OUTPUT_JS = ROOT / "prints-data.js"
MAX_ITEMS = 100

EXT_PRIORITY = [".jpg", ".jpeg"]


def choose_file(files: List[Path]) -> Path:
    ordered = sorted(files, key=lambda p: EXT_PRIORITY.index(p.suffix.lower()))
    return ordered[0]


def collect_images(directory: Path) -> List[Tuple[Path, float]]:
    if not directory.exists():
        return []
    by_stem: Dict[str, List[Path]] = {}
    for path in directory.iterdir():
        if not path.is_file():
            continue
        suffix = path.suffix.lower()
        if suffix not in EXT_PRIORITY:
            continue
        stem = path.stem.lower()
        by_stem.setdefault(stem, []).append(path)

    images: List[Tuple[Path, float]] = []
    for files in by_stem.values():
        chosen = choose_file(files)
        images.append((chosen, chosen.stat().st_mtime))
    return images


def sort_key(item: Tuple[Path, float]) -> Tuple[float, str]:
    path, mtime = item
    return (mtime, path.name.lower())


def format_print_label(number: int, pad: int) -> str:
    return f"Print {number:0{pad}d}"


def extract_number(item: Dict[str, object]) -> Optional[int]:
    raw_id = str(item.get("id", "")).strip().lower()
    raw_title = str(item.get("title", "")).strip().lower()

    match = re.search(r"print-0*([0-9]+)", raw_id)
    if match:
        return int(match.group(1))

    match = re.search(r"print\s*0*([0-9]+)", raw_title)
    if match:
        return int(match.group(1))

    return None


def build() -> int:
    images = collect_images(PORTFOLIO_DIR)
    if not images:
        print(f"No images found in {PORTFOLIO_DIR}")
        print("Add images to the portfolio folder and re-run this script.")
        return 1

    existing_numbers: Dict[str, int] = {}
    used_numbers = set()
    max_existing = 0
    if OUTPUT_JSON.exists():
        try:
            stored = json.loads(OUTPUT_JSON.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            stored = []

        if isinstance(stored, list):
            for item in stored:
                if not isinstance(item, dict):
                    continue
                src = str(item.get("src", "")).strip()
                filename = Path(src).name if src else ""
                if not filename:
                    continue
                number = extract_number(item)
                if not number or number in used_numbers:
                    continue
                existing_numbers[filename] = number
                used_numbers.add(number)
                max_existing = max(max_existing, number)

    unassigned = []
    number_by_name: Dict[str, int] = {}
    for path, mtime in images:
        number = existing_numbers.get(path.name)
        if number:
            number_by_name[path.name] = number
            continue
        unassigned.append((path, mtime))

    next_number = max_existing + 1
    for path, _ in sorted(unassigned, key=sort_key):
        number_by_name[path.name] = next_number
        used_numbers.add(next_number)
        next_number += 1

    max_number = max(number_by_name.values()) if number_by_name else len(images)
    pad = max(2, len(str(max_number)))

    images.sort(key=sort_key, reverse=True)
    images = images[:MAX_ITEMS]

    payload = []
    for index, (path, mtime) in enumerate(images):
        number = number_by_name.get(path.name, index + 1)
        label = format_print_label(number, pad)
        item_id = f"print-{number:0{pad}d}"
        payload.append(
            {
                "id": item_id,
                "title": label,
                "src": f"portfolio/{path.name}",
                "alt": label,
                "collection": "Portfolio",
                "featured": index == 0,
                "created": int(mtime),
            }
        )

    OUTPUT_JSON.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    OUTPUT_JS.write_text(
        "window.PRINTS_DATA = " + json.dumps(payload, indent=2) + ";\n", encoding="utf-8"
    )

    print(f"Wrote {len(payload)} items to {OUTPUT_JSON}")
    print(f"Wrote {len(payload)} items to {OUTPUT_JS}")
    return 0


if __name__ == "__main__":
    sys.exit(build())
