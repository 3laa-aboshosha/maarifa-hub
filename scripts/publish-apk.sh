#!/usr/bin/env bash
# نشر نسخة جديدة من تطبيق «موسوعة المعرفة» بأمر واحد.
#
#   scripts/publish-apk.sh /path/to/maarifa-x.y.z.apk
#
# بيعمل تلات حاجات: بيحط الملف مكانه في الموقع، وبيجدد maarifa-latest.json من
# الملف نفسه (الإصدار والحجم والبصمة)، وبيعمل كوميت للاتنين مع بعض.
# بعد كده ادفع عادي: git push
set -euo pipefail

apk="${1:-}"
if [ -z "$apk" ] || [ ! -f "$apk" ]; then
  echo "الاستخدام: scripts/publish-apk.sh /path/to/maarifa-x.y.z.apk" >&2
  exit 1
fi

cd "$(dirname "$0")/.."

cp "$apk" get/1-maarifa.apk
python3 scripts/apk_manifest.py --apk get/1-maarifa.apk --write maarifa-latest.json
ver=$(python3 -c "import json;d=json.load(open('maarifa-latest.json'));print(d['versionName']+' ('+str(d['versionCode'])+')')")

git add -- get/1-maarifa.apk maarifa-latest.json
if git diff --cached --quiet; then
  echo "مفيش تغيير: الملف والمانيفست مطابقين للي منشور بالفعل."
  exit 0
fi
git commit -m "التطبيق $ver: الملف الجديد + المانيفست"
echo "جاهز. ادفع: git push"
