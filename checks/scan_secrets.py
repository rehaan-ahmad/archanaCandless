"""Check Git snapshots offline. Report paths, lines and rule names only."""
import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = {
    "PostgreSQL credentials": rb"postgres(?:ql)?(?:\+[a-z0-9_]+)?://[^\s:/]+:[^\s/]+@[^\s/]+",
    "Payment key": rb"\b(?:[sr]k_(?:live|test)|whsec|rzp_(?:live|test))_[a-zA-Z0-9]{12,}",
    "Private key": rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----",
    "Secret assignment": (
        rb"(?im)^[ \t]*(?:export[ \t]+)?(?:AWS_SECRET(?:_ACCESS)?_KEY|PGPASSWORD|POSTGRES_PASSWORD|"
        rb"RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|CLOUDINARY_API_SECRET|MAIL_SERVICE_SECRET|"
        rb"SESSION_SECRET|STRIPE_SECRET_KEY)[ \t]*=[ \t]*['\x22]?[a-z0-9_+/.-]{6,}"
    ),
}
PATTERNS = {name: re.compile(rule, re.I) for name, rule in RULES.items()}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def entries(revision):
    if revision:
        listing = git("ls-tree", "-rz", revision)
    else:
        listing = git("ls-files", "--stage", "-z")
    for item in listing.split(b"\0"):
        if not item:
            continue
        info, path = item.split(b"\t", 1)
        mode, second, third = info.split()
        if mode != b"160000":
            yield (third if revision else second).decode(), os.fsdecode(path)


def findings(data):
    for name, pattern in PATTERNS.items():
        for hit in pattern.finditer(data):
            yield name, data.count(b"\n", 0, hit.start()) + 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--history", nargs="?", const="HEAD", help="Scan snapshots from HEAD or a full commit ID.")
    group.add_argument("--all-refs", action="store_true", help="Include old and remote-tracking branches.")
    group.add_argument("--staged", action="store_true", help="Scan only the Git index.")
    options = parser.parse_args()
    if options.history is not None and not re.fullmatch(r"HEAD|[0-9a-f]{40}|[0-9a-f]{64}", options.history):
        parser.error("Expected a full Git object ID.")
    if options.history or options.all_refs:
        commits = git("rev-list", "--reverse", "--all" if options.all_refs else options.history).decode().splitlines()
    else:
        commits = [None]
    seen = set()
    count = 0
    for commit in commits:
        for oid, name in entries(commit):
            if oid in seen:
                continue
            seen.add(oid)
            for rule, line in findings(git("cat-file", "blob", oid)):
                print(f"{(commit or 'index')[:10]} {ascii(name)} line {line} | {rule}")
                count += 1
    if not (options.staged or options.history or options.all_refs):
        for raw in git("ls-files", "--modified", "--others", "--exclude-standard", "-z").split(b"\0"):
            if not raw:
                continue
            path = ROOT / os.fsdecode(raw)
            if not path.is_symlink() and path.is_file():
                for rule, line in findings(path.read_bytes()):
                    print(f"worktree {ascii(os.fsdecode(raw))} line {line} | {rule}")
                    count += 1
    print(f"Checked {len(seen)} unique Git blobs. Found {count} credential patterns.")
    return int(count != 0)


if __name__ == "__main__":
    sys.exit(main())
