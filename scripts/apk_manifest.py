#!/usr/bin/env python3
"""قراءة الإصدار من ملف APK وكتابة/تحديث maarifa-latest.json.

بيقرا AndroidManifest.xml من جوه الـAPK (ملف XML ثنائي) من غير أي مكتبات خارجية،
وبياخد versionCode وversionName، وبيحسب الحجم والبصمة، وبيحدّث المانيفست اللي
التطبيق بيقراه عشان يعرف فيه تحديث.

الاستخدام:
  python3 scripts/apk_manifest.py --apk get/1-maarifa.apk                 # طباعة JSON
  python3 scripts/apk_manifest.py --apk get/1-maarifa.apk --write maarifa-latest.json
"""
import argparse
import hashlib
import json
import os
import struct
import sys
import zipfile

APK_URL = "https://maarifa.rweb.site/get/1-maarifa.apk"

ATTR_INT_DEC = 0x10
ATTR_STRING = 0x03


def _read_string_pool(data, start):
    """بيرجّع دالة بتحوّل فهرس سلسلة لنص."""
    header_size = struct.unpack_from("<H", data, start + 2)[0]
    chunk_size = struct.unpack_from("<I", data, start + 4)[0]
    string_count = struct.unpack_from("<I", data, start + 8)[0]
    flags = struct.unpack_from("<I", data, start + 16)[0]
    strings_start = struct.unpack_from("<I", data, start + 20)[0]
    utf8 = bool(flags & 0x100)
    offsets = [struct.unpack_from("<I", data, start + header_size + 4 * i)[0]
               for i in range(string_count)]
    base = start + strings_start

    def get(index):
        if index < 0 or index >= string_count:
            return None
        pos = base + offsets[index]
        if utf8:
            # u16 (varint) طول الحروف، بعدين u8 (varint) طول البايتات
            n = data[pos]
            pos += 2 if n & 0x80 else 1
            m = data[pos]
            if m & 0x80:
                m = ((m & 0x7F) << 8) | data[pos + 1]
                pos += 2
            else:
                pos += 1
            return data[pos:pos + m].decode("utf-8", "replace")
        n = struct.unpack_from("<H", data, pos)[0]
        pos += 2
        if n & 0x8000:
            n = ((n & 0x7FFF) << 16) | struct.unpack_from("<H", data, pos)[0]
            pos += 2
        return data[pos:pos + n * 2].decode("utf-16-le", "replace")

    return get, chunk_size


def read_manifest(apk_path):
    with zipfile.ZipFile(apk_path) as z:
        data = z.read("AndroidManifest.xml")

    if struct.unpack_from("<H", data, 0)[0] != 0x0003:
        raise SystemExit("مش XML ثنائي متوقع في AndroidManifest.xml")

    pos = struct.unpack_from("<H", data, 2)[0]
    total = struct.unpack_from("<I", data, 4)[0]
    strings = None
    version_code = None
    version_name = None
    package = None

    while pos < min(total, len(data)):
        ctype, header_size, chunk_size = struct.unpack_from("<HHI", data, pos)
        if ctype == 0x0001:  # string pool
            strings, _ = _read_string_pool(data, pos)
        elif ctype == 0x0102 and strings is not None:  # start element
            name_idx = struct.unpack_from("<I", data, pos + 20)[0]
            attr_start = struct.unpack_from("<H", data, pos + 24)[0]
            attr_count = struct.unpack_from("<H", data, pos + 28)[0]
            tag = strings(name_idx)
            for i in range(attr_count):
                off = pos + header_size + attr_start - 20 + i * 20
                a_name = strings(struct.unpack_from("<I", data, off + 4)[0])
                a_raw = struct.unpack_from("<I", data, off + 8)[0]
                a_type = data[off + 15]
                a_data = struct.unpack_from("<I", data, off + 16)[0]
                if tag == "manifest":
                    if a_name == "versionCode":
                        version_code = a_data if a_type == ATTR_INT_DEC else int(strings(a_raw) or 0)
                    elif a_name == "versionName":
                        version_name = strings(a_raw) if a_type == ATTR_STRING else str(a_data)
                    elif a_name == "package":
                        package = strings(a_raw) if a_type == ATTR_STRING else None
            if tag == "manifest":
                break
        pos += chunk_size

    if version_code is None or version_name is None:
        raise SystemExit("مقدرتش أقرا versionCode/versionName من الـAPK")
    return {"versionCode": int(version_code), "versionName": str(version_name), "package": package}


def build_entry(apk_path, notes=None):
    info = read_manifest(apk_path)
    size = os.path.getsize(apk_path)
    sha = hashlib.sha256()
    with open(apk_path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            sha.update(block)
    entry = {
        "versionCode": info["versionCode"],
        "versionName": info["versionName"],
        "url": APK_URL,
        "size": size,
        "sha256": sha.hexdigest(),
    }
    if notes is not None:
        entry["notes"] = notes
    return entry


def main():
    ap = argparse.ArgumentParser(description="قراءة إصدار الـAPK وتحديث maarifa-latest.json")
    ap.add_argument("--apk", required=True, help="مسار ملف الـAPK")
    ap.add_argument("--write", help="مسار المانيفست اللي يتكتب (لو مش موجود بيطبع على الشاشة)")
    ap.add_argument("--notes", help="نص الملاحظات (الافتراضي: يفضل اللي في الملف الحالي)")
    ap.add_argument("--force", action="store_true", help="اسمح بكتابة versionCode أقل من الموجود")
    args = ap.parse_args()

    old = None
    if args.write and os.path.exists(args.write):
        try:
            with open(args.write, encoding="utf-8") as fh:
                old = json.load(fh)
        except Exception:
            old = None

    notes = args.notes if args.notes is not None else (old or {}).get("notes")
    entry = build_entry(args.apk, notes)

    if old and not args.force and entry["versionCode"] < int(old.get("versionCode", 0)):
        raise SystemExit(
            "الـAPK ده versionCode=%s أقدم من الموجود في المانيفست (%s) — مش هكتب حاجة. "
            "لو متأكد استخدم --force." % (entry["versionCode"], old.get("versionCode"))
        )

    text = json.dumps(entry, ensure_ascii=False, indent=0) + "\n"
    if not args.write:
        sys.stdout.write(text)
        return
    with open(args.write, "w", encoding="utf-8") as fh:
        fh.write(text)
    print("كتبت %s: %s (%s) — %d بايت — %s" % (
        args.write, entry["versionName"], entry["versionCode"], entry["size"], entry["sha256"]))


if __name__ == "__main__":
    main()
