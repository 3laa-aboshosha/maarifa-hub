# أدوات الموقع

## gen_dalil.py — مولّد صفحات دليل الأطباء

النسخة المرجعية من المولّد. أي تعديل في صفحات الدليل يتعمل هنا الأول.

    python3 _tools/gen_dalil.py \
      --src doctors-app/assets/assets/directory.json \
      --out dalil/preview \
      --base https://maarifa.rweb.site \
      --url-prefix /dalil/preview \
      --noindex \
      --doctor-pages-for "أسنان" \
      --identity-css dalil/assets/site-identity.css

الفرق عن النسخ اللي كانت بتتبعت قبل كده:

1. البحث: السكربت بيتلف في `init()` وبيتنفّذ بعد `DOMContentLoaded`، لأن النسخة القديمة كانت بتشتغل في `<head>` وتقع على `getElementById('q')`.
2. الخطوط: `body` على نفس خطوط الموقع بالحرف، `h1` بخط `TitleC`، `.brand` بخط `TajawalC` وزن 800، والفوتر بيورّث الخط من الصفحة.
3. الفوتر: توقيع هوية الموقع (دايرة AA، سطر CURATED & CREATED BY، شعار التطبيق، اسم البراند بتدرّج دهبي، عداد الزوار من goatcounter، أعمدة مرتبة، بانل قانوني، سطر إقفال AmiriFooter).
