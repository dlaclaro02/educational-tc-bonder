"""Verify the original submission ZIP and all manifest entries without extracting files."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
from zipfile import ZipFile


def checksum(data):
    return hashlib.sha256(data).hexdigest()


def members(data, container):
    with ZipFile(io.BytesIO(data)) as archive:
        for member in archive.infolist():
            if member.is_dir():
                continue
            content = archive.read(member)
            yield (container, checksum(member.filename.encode())), (len(content), checksum(content))
            name = PurePosixPath(member.filename)
            if name.suffix.lower() == ".zip":
                yield from members(content, name.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("midterm_zip", type=Path)
    args = parser.parse_args()
    manifest_file = Path(__file__).resolve().parents[1] / "baseline" / "manifest.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    content = args.midterm_zip.read_bytes()
    if (len(content), checksum(content)) != (manifest["archive"]["bytes"], manifest["archive"]["sha256"]):
        parser.exit(1, "Outer archive checksum mismatch\n")
    expected = {(item["container"], item["original_member_path_sha256"]):
                (item["bytes"], item["sha256"]) for item in manifest["items"]}
    actual = list(members(content, manifest["archive"]["id"]))
    if len(actual) != len(expected) or dict(actual) != expected:
        parser.exit(1, "Archive member inventory mismatch\n")
    print(f"Verified original ZIP and {len(actual)} file entries across all archives.")


if __name__ == "__main__":
    main()
