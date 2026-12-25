#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""حارس وسوم الميتا لصفحتي التطبيقات (الأطباء وقطارك).

قواعد صريحة:
- /doctors-app/index.html : ملك الموقع. لو أي وسم من وسوم canonical/og/twitter ناقص،
  بيتضاف في الـ<head> وبس. لو الوسوم موجودة صح، الملف ما بيتلمسش (idempotent).
- /qatarek-app/index.html : ملك وكيل التطبيق (بيتبني من عنده وينزل في كل أبك).
  الحارس بيبلّغ بس — **ما بيعدّلش الملف أبدًا**.

أي حالة غريبة (مفيش </head>، أو وسم مكرر، أو ملف مش موجود) بتطلع كخطأ واضح
وبتوقف الـworkflow بفشل، وما بتعملش أي كتابة.
"""

import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# الوسوم اللي لازم تكون موجودة بالظبط مرة واحدة في كل صفحة.
REQUIRED = [
    'rel="canonical"',
    'property="og:type"',
    'property="og:locale"',
    'property="og:site_name"',
    'property="og:title"',
    'property="og:description"',
    'property="og:url"',
    'property="og:image"',
    'name="twitter:card"',
    'name="twitter:image"',
]

# بلوك وسوم صفحة الأطباء — بيتضاف كامل أو ناقص، مرة واحدة.
DOCTORS_BLOCK = (
    '<link rel="canonical" href="https://maarifa.rweb.site/doctors-app/">\n'
    '<meta property="og:type" content="website">'
    '<meta property="og:locale" content="ar_EG">'
    '<meta property="og:site_name" content="موسوعة المعرفة">\n'
    '<meta property="og:title" content="دليل الأطباء — موسوعة المعرفة">\n'
    '<meta property="og:description" content="دليل الأطباء: أطباء ومعامل ومراكز بالاسم والتخصص والعنوان، مع بحث وفلترة بالمحافظة والمدينة.">\n'
    '<meta property="og:url" content="https://maarifa.rweb.site/doctors-app/">\n'
    '<meta property="og:image" content="https://maarifa.rweb.site/doctors-app/icons/Icon-512.png">\n'
    '<meta name="twitter:card" content="summary">'
    '<meta name="twitter:image" content="https://maarifa.rweb.site/doctors-app/icons/Icon-512.png">\n'
)

summary_lines = []


def note(line):
    print(line)
    summary_lines.append(line)


def fail(line):
    print("::error::" + line)
    summary_lines.append("**خطأ:** " + line)
    write_summary()
    sys.exit(1)


def write_summary():
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    try:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write("\n".join(summary_lines) + "\n")
    except OSError:
        pass


def counts(text, token):
    return len(re.findall(re.escape(token), text))


def check(path, editable, block, label):
    if not os.path.isfile(path):
        fail("%s: الملف مش موجود (%s)" % (label, path))

    with open(path, encoding="utf-8") as fh:
        html = fh.read()

    missing = [t for t in REQUIRED if counts(html, t) == 0]
    duplicated = [t for t in REQUIRED if counts(html, t) > 1]

    if duplicated:
        fail("%s: وسوم مكررة (%s) — محتاج تدخل بشري، الحارس مش بيلمس حاجة."
             % (label, ", ".join(duplicated)))

    if not missing:
        note("%s: كل الوسوم موجودة مرة واحدة — مفيش تغيير." % label)
        return 0

    if not editable:
        # صفحة ملك وكيل التطبيق: بلّغ بس.
        msg = ("%s: ناقص %d وسم (%s) — الصفحة دي ملك وكيل التطبيق، "
               "الحارس ما بيعدّلهاش. لازم تتضاف في مصدر البناء عنده."
               % (label, len(missing), ", ".join(missing)))
        print("::warning::" + msg)
        summary_lines.append("**تحذير:** " + msg)
        return 0

    if "</head>" not in html:
        fail("%s: مفيش </head> — مش هعدّل ملف مش فاهم شكله." % label)

    html = html.replace("</head>", block + "</head>", 1)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(html)
    note("%s: اتضافت %d وسم ناقص (%s)." % (label, len(missing), ", ".join(missing)))
    return 1


def main():
    changed = 0
    changed += check(
        os.path.join(ROOT, "doctors-app", "index.html"),
        editable=True,
        block=DOCTORS_BLOCK,
        label="/doctors-app/",
    )
    check(
        os.path.join(ROOT, "qatarek-app", "index.html"),
        editable=False,
        block="",
        label="/qatarek-app/",
    )
    write_summary()
    print("ملفات اتغيرت: %d" % changed)


if __name__ == "__main__":
    main()
