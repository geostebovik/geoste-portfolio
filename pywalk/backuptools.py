"""Shared helpers for the file backup scripts. Not run directly.

Import: backuptools.scan(folder) -> count, total, files, size_by_type
Import: backuptools.fingerprint(path) -> hash value of file content (64-character SHA-256 string)
Import: backuptools.content_differs(s_path, b_path) -> returns True when files' content differs, else False.
"""

import hashlib

def scan(folder):
    """Walk folder (a Path) and its subfolders. Return four results:

    count         number of files
    total         total size in bytes
    files         list of (size, path relative to folder), largest first
    size_by_type  dict {suffix: total bytes}, not sorted
    """
    
    count = 0
    total = 0
    files = []
    size_by_type = {}

    for path in folder.rglob("*"):
        if path.is_file():
            size = path.stat().st_size
            files.append((size, path.relative_to(folder)))
            suffix = path.suffix
            if suffix in size_by_type:
                size_by_type[suffix] += size
            else:
                size_by_type[suffix] = size
            count += 1
            total += size
    
    files = sorted(files, reverse=True)

    return count, total, files, size_by_type


def fingerprint(path):
    """Return the SHA-256 fingerprint of a file's content."""
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def content_differs(s_path, b_path):
    """Returns True when the files' content differs, else False (same fingerprints = same content)."""
    s_print = fingerprint(s_path)
    b_print = fingerprint(b_path)
    if s_print != b_print:
        return True
    else:
        return False