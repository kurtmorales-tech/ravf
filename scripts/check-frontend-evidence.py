#!/usr/bin/env python3
"""Check frontend PR evidence. Reads the event as data and never uploads images."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

EVIDENCE = "docs/pr-screenshots/"
MAX_BYTES = 300 * 1024
NAME = re.compile(r"([a-z0-9]+(?:-[a-z0-9]+)*)-(before|after)\.webp")
NOTE = re.compile(r"- ([a-z0-9]+(?:-[a-z0-9]+)*):\s+(\S.*)")
SOURCE = {"ts", "tsx", "js", "jsx", "mjs", "css", "scss", "html", "svg", "json", "mdx"}


def frontend(path):
    if path.startswith("apps/banking/public/"):
        return True
    if not path.startswith("apps/banking/src/"):
        return False
    name = Path(path).name
    return (
        Path(path).suffix[1:] in SOURCE
        and not re.search(r"\.(?:test|spec|stories)\.", name)
        and not name.endswith(".gen.ts")
        and not any(part in {"__tests__", "__fixtures__"} for part in Path(path).parts)
    )


def git(*args):
    return subprocess.check_output(["git", *args])


def changes(base):
    fields = iter(git("diff", "--name-status", "--no-renames", "-z", base, "HEAD", "--")
                  .decode("utf-8", "surrogateescape").rstrip("\0").split("\0"))
    for status in fields:
        if status:
            yield status, next(fields)


def image_error(path):
    records = git("ls-tree", "-z", "HEAD", "--", path).split(b"\0")
    if not records[0].startswith(b"100644 blob ") or records[1:] != [b""]:
        return "must be a regular, non-executable committed file"
    sha = records[0].split(b"\t", 1)[0].split()[2].decode("ascii")
    if int(git("cat-file", "-s", sha)) > MAX_BYTES:
        return "exceeds 300 KiB; resize or compress it before committing"
    image = git("cat-file", "blob", sha)
    if (len(image) < 20 or image[:4] != b"RIFF" or image[8:12] != b"WEBP"
            or int.from_bytes(image[4:8], "little") + 8 != len(image)):
        return "is not a WebP image"
    offset, frames = 12, 0
    while offset + 8 <= len(image):
        chunk = image[offset:offset + 4]
        size = int.from_bytes(image[offset + 4:offset + 8], "little")
        start = offset + 8
        offset = start + size + size % 2
        if offset > len(image):
            return "has a truncated WebP chunk"
        if chunk in {b"ANIM", b"ANMF"}:
            return "must be a still screenshot, not an animation"
        if chunk == b"VP8 ":
            if size < 10 or image[start + 3:start + 6] != b"\x9d\x01\x2a":
                return "has an invalid WebP frame header"
            frames += 1
        if chunk == b"VP8L":
            if size < 5 or image[start] != 0x2f:
                return "has an invalid WebP frame header"
            frames += 1
    if offset != len(image) or frames != 1:
        return "must contain one valid WebP frame"
    return None


def check(changed, body, inspect):
    errors, pairs, additions = [], {}, {}
    ui = any(frontend(path) for _, path in changed)
    for status, path in changed:
        if status == "D" or not path.startswith(EVIDENCE):
            continue
        match = NAME.fullmatch(path[len(EVIDENCE):])
        if not match:
            errors.append(f"Evidence files must use {EVIDENCE}<slug>-before.webp or <slug>-after.webp.")
            continue
        slug, side = match.groups()
        pairs.setdefault(slug, set()).add(side)
        if status == "A":
            additions.setdefault(slug, set()).add(side)
        error = inspect(path)
        if error:
            errors.append(f"{path}: {error}.")

    if ui and not pairs:
        errors.append("Frontend changes need a new committed before/after WebP pair.")
    elif ui and not any(sides == {"before", "after"} for sides in additions.values()):
        errors.append("Add a fresh before/after pair under docs/pr-screenshots/; do not reuse old evidence.")
    if not pairs:
        return errors

    body = re.sub(r"<!--.*?(?:-->|\Z)", "", body.replace("\r\n", "\n"), flags=re.S)
    section = re.search(r"(?ms)^## Frontend evidence[ \t]*\n(.*?)(?=^#{1,2}[ \t]|\Z)", body)
    lines = section.group(1).splitlines() if section else []
    notes = {m.group(1) for line in lines if (m := NOTE.fullmatch(line.strip()))}
    for slug, sides in sorted(pairs.items()):
        if sides != {"before", "after"}:
            errors.append(f"{slug}: commit both before and after screenshots in the PR.")
        if slug not in notes:
            errors.append(f"{slug}: add '- {slug}: <describe what changed>' under '## Frontend evidence' in the PR.")
    return errors


def main():
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as event_file:
        pr = json.load(event_file)["pull_request"]
    base = pr["base"]["sha"]
    if not re.fullmatch(r"[0-9a-f]{40}", base):
        raise ValueError("Invalid base revision")
    errors = check(list(changes(base)), pr.get("body") or "", image_error)
    if errors:
        print("\n".join(dict.fromkeys(errors)), file=sys.stderr)
        return 1
    print("Frontend screenshot policy passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
