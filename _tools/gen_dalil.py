#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مولّد موقع دليل الأطباء (المعرفة) — كل حاجة من directory.json، مفيش أي اختراع بيانات.

الاستخدام:
  python3 gen_dalil.py --src doctors-app/assets/assets/directory.json --out dalil/preview \
      --base https://maarifa.rweb.site --url-prefix /dalil/preview --noindex

بيطلّع: index.html (الرئيسية) + t/<slug>/ (صفحة لكل تخصص) + d/<id>/ (صفحة لكل دكتور) + sitemap.xml + search.json
"""
import argparse, json, os, re, html, shutil, urllib.parse

SRC = "/downloads/directory18.json"
OUT = "/workspace/out"
BASE = "https://maarifa.rweb.site"
URL_PREFIX = "/dalil"
NOINDEX = False
AR_MONTHS = {1: "يناير", 2: "فبراير", 3: "مارس", 4: "أبريل", 5: "مايو", 6: "يونيو",
             7: "يوليو", 8: "أغسطس", 9: "سبتمبر", 10: "أكتوبر", 11: "نوفمبر", 12: "ديسمبر"}


def pretty_date(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} {AR_MONTHS[int(m)]} {y}"


PHONE_STATUS = {
    "confirmed": ("متأكد من أكتر من مصدر", "ok"),
    "single_source": ("مصدر واحد", "warn"),
    "unverified": ("لسه ما اتأكدش", "gray"),
    "conflicting": ("أرقام متعارضة", "bad"),
    "no_phone": ("مفيش رقم مسجل", "gray"),
}
PHONE_FLAGS = {
    "landline_untested": "أرضي، مش متأكد منه", "unclear": "رقم مش واضح",
    "prefix_added": "اتضاف له مفتاح", "malformed": "الرقم مش مظبوط",
    "added_from_source": "متضاف من المصدر", "landline_or_short": "أرضي أو قصير",
    "confirmed_landline": "أرضي متأكد منه",
}
KIND_LABEL = {"doctor": "طبيب", "center": "مركز / عيادة"}

# التخصصات: الاسم → (slug, صيغة العنوان)
SPECIALTIES = {
    "أسنان": ("asanan", "أطباء أسنان"), "نساء وتوليد": ("nisa-wa-tawlid", "أطباء نساء وتوليد"),
    "معامل تحاليل": ("maamel-tahlil", "معامل تحاليل"), "باطنة": ("batna", "أطباء باطنة"),
    "أطفال": ("atfal", "أطباء أطفال"), "جراحة عامة": ("giraha-amma", "أطباء جراحة عامة"),
    "عظام": ("ezam", "أطباء عظام"), "مستشفيات ومراكز": ("mostashfayat", "مستشفيات ومراكز"),
    "عيون": ("oyoun", "أطباء عيون"), "جلدية": ("geldia", "أطباء جلدية"),
    "علاج طبيعي": ("elag-tabiee", "مراكز وأطباء علاج طبيعي"), "أنف وأذن وحنجرة": ("anf-wazn", "أطباء أنف وأذن وحنجرة"),
    "قلب": ("alb", "أطباء قلب"), "مخ وأعصاب": ("mokh-waasab", "أطباء مخ وأعصاب"),
    "مستلزمات طبية": ("mostalzamat-tebbia", "مستلزمات طبية"), "مسالك بولية": ("masalek", "أطباء مسالك بولية"),
    "صيدليات": ("saidalyat", "صيدليات"), "أشعة": ("asheaa", "مراكز أشعة"),
    "صدرية": ("sadria", "أطباء صدرية"), "مراكز طبية": ("marakez-tebbia", "مراكز طبية"),
    "جهاز هضمي": ("gehaz-hadmi", "أطباء جهاز هضمي"), "تخاطب": ("takhateb", "مراكز تخاطب"),
    "حضانات": ("hadanat", "حضانات"), "نفسية": ("n4afsia", "أطباء نفسية"),
    "تغذية علاجية": ("taghzia", "تغذية علاجية"), "كلى": ("kla", "أطباء كلى"),
    "أوعية دموية": ("awja-damawia", "أطباء أوعية دموية"), "روماتيزم": ("romatizm", "أطباء روماتيزم"),
    "غدد صماء": ("ghodad", "أطباء غدد صماء"), "أورام": ("awram", "أطباء أورام"),
    "تجميل": ("tagmil", "مراكز تجميل"), "تمريض": ("tamrid", "خدمات تمريض"),
    "أمراض الدم": ("amrad-dam", "أطباء أمراض الدم"),
}
SPECIALTIES["نفسية"] = ("nafsia", "أطباء نفسية")

GROUPS = [
    ("عيادات أطباء", ["أسنان", "نساء وتوليد", "باطنة", "أطفال", "عظام", "عيون", "جلدية",
                        "أنف وأذن وحنجرة", "قلب", "مخ وأعصاب", "مسالك بولية", "صدرية",
                        "جهاز هضمي", "نفسية", "تغذية علاجية", "كلى", "أوعية دموية",
                        "روماتيزم", "غدد صماء", "أورام", "تخاطب", "أمراض الدم"]),
    ("عيادات جراحة", ["جراحة عامة", "تجميل"]),
    ("مستشفيات ومعامل وخدمات طبية", ["مستشفيات ومراكز", "معامل تحاليل", "أشعة", "صيدليات",
                                "مستلزمات طبية", "مراكز طبية", "علاج طبيعي", "حضانات", "تمريض"]),
]

INTRO = {
    "أسنان": [
        "قسم الأسنان بيجمع أطباء ومراكز الأسنان في قنا وسوهاج وأسيوط، مرتبين بالمحافظة والمدينة، وكل واحد جنبه عنوانه وأرقامه ومواعيده اللي اتلقت في المصدر.",
        "طب الأسنان بيتعامل مع الأسنان واللثة والفم: الكشف والتنظيف، وعلاج التسوس والعصب، والخلع، والتركيبات، والتقويم، وزراعة الأسنان. الصفحة بتساعدك توصل لعنوان ورقم أقرب طبيب أو مركز، وهي مش بديل عن استشارة طبيب.",
        "قبل ما تروح، كلم الأول وتأكد من العنوان والمواعيد، لأن المكتوب هنا منقول من المصادر وممكن يكون اتغير.",
    ],
}

# ---------- أدوات ----------
def esc(s):
    return html.escape(str(s), quote=True)


def digits(s):
    return re.sub(r"\D", "", s or "")


def e164(num):
    d = digits(num)
    if d.startswith("00"):
        return "+" + d[2:]
    if d.startswith("0"):
        return "+20" + d[1:]
    return "+" + d


def badge(text, kind):
    return f'<span class="badge {kind}">{esc(text)}</span>'


def ps_badge(status):
    label, cls = PHONE_STATUS.get(status, (status or "—", "gray"))
    return badge(label, cls)


def spec_slug(name):
    return SPECIALTIES.get(name, (None, None))[0]


def url(path=""):
    return f"{BASE}{URL_PREFIX}/{path}"



ICONS = {
 "tooth": '<path d="M12 3c-2.5 0-3.2 1.4-5 1.4S4 3.7 4 7c0 3 1.2 4.3 1.8 7.4.4 2.2.6 5.6 2 5.6 1.2 0 1.2-2.6 1.6-4.6.2-1 .8-1.7 1.6-1.7s1.4.7 1.6 1.7c.4 2 .4 4.6 1.6 4.6 1.4 0 1.6-3.4 2-5.6.6-3.1 1.8-4.4 1.8-7.4 0-3.3-1.2-2.6-3-2.6S14.5 3 12 3Z"/>',
 "steth": '<path d="M6 3v5a4 4 0 0 0 8 0V3"/><path d="M10 16v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="13" r="2.5"/>',
 "baby": '<circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/><path d="M10 8h.01M14 8h.01"/>',
 "eye": '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/>',
 "bone": '<path d="M8 4a2.5 2.5 0 1 0-3 3 2.5 2.5 0 1 0 3 3l8 8a2.5 2.5 0 1 0 3 3 2.5 2.5 0 1 0-3-3l-8-8a2.5 2.5 0 0 0 0-6Z"/>',
 "heart": '<path d="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.7-7 9-7 9Z"/>',
 "brain": '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8V15a3 3 0 0 0 4 2.8V20h3V4H9Z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8V15a3 3 0 0 1-4 2.8V20h-3"/>',
 "skin": '<path d="M7 3v4M17 3v4"/><rect x="5" y="7" width="14" height="14" rx="4"/><path d="M9 13h6M9 17h4"/>',
 "ear": '<path d="M7 9a5 5 0 1 1 10 0c0 3-2 3.5-3 5.5-.6 1.2-.6 3.5-2.5 3.5S9 16 9 14"/><path d="M12 12a1.5 1.5 0 1 0-1.5-1.5"/>',
 "flask": '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>',
 "pill": '<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="M9 15l6-6"/>',
 "hospital": '<path d="M4 21V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15"/><path d="M9 21v-5h6v5"/><path d="M12 7v4M10 9h4"/>',
 "surgery": '<path d="M4 20l7-7"/><path d="M9.5 11.5l3-3 3 3-3 3z"/><path d="M14 4l6 6-2.5 2.5-6-6z"/>',
 "lungs": '<path d="M12 3v9"/><path d="M8 8c-2 2-3 4-3 6v3a2 2 0 0 0 2.8 1.8L11 17V10L8 8Z"/><path d="M16 8c2 2 3 4 3 6v3a2 2 0 0 1-2.8 1.8L13 17V10l3-2Z"/>',
 "kidney": '<path d="M8 5c3 0 4 2 4 5s-1 5-4 5a4 4 0 0 1 0-10Z"/><path d="M16 9c2 0 3 1.5 3 3.5S18 16 16 16c-1.4 0-2-1-2-2.5"/>',
 "stomach": '<path d="M8 4v5a5 5 0 0 0 5 5h1a4 4 0 0 1 0 8 5 5 0 0 1-5-5"/><path d="M8 4h4"/>',
 "physio": '<circle cx="13" cy="4.5" r="2"/><path d="M11 21l2-6 3 2 1-4-4-2-3 3-3-1"/><path d="M4 21l3-7"/>',
 "drop": '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/>',
 "mother": '<circle cx="9" cy="6" r="3"/><path d="M4 21v-3a5 5 0 0 1 10 0v3"/><circle cx="17" cy="12" r="2.2"/><path d="M14 21v-1.5a3 3 0 0 1 6 0V21"/>',
 "leaf": '<path d="M5 19c0-8 6-13 14-13 0 8-6 13-14 13Z"/><path d="M5 19c3-3 6-5 10-6"/>',
 "speech": '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4V6Z"/>',
 "nurse": '<path d="M12 21s-6-3.5-6-8a3.5 3.5 0 0 1 6-2.3A3.5 3.5 0 0 1 18 13c0 4.5-6 8-6 8Z"/><path d="M12 9v4M10 11h4"/>',
 "cross": '<path d="M12 4v16M4 12h16"/>',
}
GRADS = ["linear-gradient(135deg,#2563eb,#06b6d4)", "linear-gradient(135deg,#059669,#0ea5e9)", "linear-gradient(135deg,#4f46e5,#9333ea)",
         "linear-gradient(135deg,#0e7490,#059669)", "linear-gradient(135deg,#0369a1,#4f46e5)", "linear-gradient(135deg,#0d9488,#2563eb)",
         "linear-gradient(135deg,#0891b2,#2563eb)", "linear-gradient(135deg,#0ea5e9,#22c55e)"]
SPEC_ICON = {
 "أسنان": "tooth", "باطنة": "steth", "أطفال": "baby", "عيون": "eye", "عظام": "bone", "روماتيزم": "bone",
 "قلب": "heart", "أوعية دموية": "heart", "مخ وأعصاب": "brain", "نفسية": "brain", "جلدية": "skin",
 "أنف وأذن وحنجرة": "ear", "معامل تحاليل": "flask", "أشعة": "flask", "صيدليات": "pill",
 "مستلزمات طبية": "pill", "مستشفيات ومراكز": "hospital", "مراكز طبية": "hospital",
 "جراحة عامة": "surgery", "تجميل": "surgery", "صدرية": "lungs", "كلى": "kidney", "مسالك بولية": "kidney",
 "جهاز هضمي": "stomach", "علاج طبيعي": "physio", "أمراض الدم": "drop", "نساء وتوليد": "mother",
 "تغذية علاجية": "leaf", "تخاطب": "speech", "تمريض": "nurse", "حضانات": "baby", "أورام": "cross",
 "غدد صماء": "steth",
}


def icon_svg(key, cls="ico"):
    path = ICONS.get(key) or ICONS["cross"]
    return (f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">{path}</svg>')


def font_css(prefix):
    p = prefix + "/assets/fonts/"
    fam = "'PlexArabic','IBM Plex Sans Arabic'"
    out = []
    for w in (400, 500, 600, 700):
        out.append(f"@font-face{{font-family:'PlexArabic';font-style:normal;font-weight:{w};font-display:swap;"
                   f"src:url({p}plex-arabic-{w}.woff2) format('woff2');"
                   f"unicode-range:U+0600-06FF,U+0750-077F,U+0870-0891,U+08A0-08FF,U+200C-200E,U+2010-2011,U+FB50-FDFF,U+FE70-FEFF}}")
    for w in (400, 700):
        out.append(f"@font-face{{font-family:'PlexArabic';font-style:normal;font-weight:{w};font-display:swap;"
                   f"src:url({p}plex-latin-{w}.woff2) format('woff2');"
                   f"unicode-range:U+0000-00FF,U+2000-206F,U+20AC,U+2122}}")
    return "".join(out)


TITLE_CSS = '''
@font-face{font-family:'CairoBlack';font-style:normal;font-weight:900;font-display:swap;
src:url(data:font/woff2;base64,d09GMgABAAAAADbEABAAAAAAoZAAADZgAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGoQSG6NEHJFGBmA/U1RBVEAAiiIRCAqBviiBoFYLhhQAATYCJAOMJAQgBYRSB6VgDAcbko4H2DaNfgbdgZAq164hBezYE+5W1xoVoImicrNP9v9/SoISOcw/uzSKFrMFLjNdq61634/o/dhPrRpTmz/ZpaLFzhWN2OKWW89zefpcfQ73YIeMJBNB2YhscbeOPE9kdDAIpqQsNfpdMj/1jhy9n195DYL5CQbBID1qI772Gc8bsAAlcPQ0KN2Quc6OEhNJAwSyEakEgUHAkHgySv9xm1/+DpkzaklzfBAx3GWTBe8lc42yR2jsk1wiYO1/s3cPc0kqEaqYROonmiSSS8KTacITWdv9PK+bf+57LwkkIQQSQpiJLEOAMAVEZG2RJWHtRAgQhjhADWwVV8SNA7G4kFrE2ZTiRsQJgmN967e4RmEL/Pu/9/83s1aS/e7/FGFQdNUUwpcuDHiExuI0SuEZCEl3Z7xDEgH8E5zo+3dpC17QEpYGOJp0MjCaUcI/xeL+2z1K1pKRhWpIQq+iua393pKWkyIoQEXj60DVbTYFJPvtW1siPiB1PDDXsgaxkjPpXCbqJ2KTUPlS3g/v9d5lLSpoDlBLUORwx0r+GJwX8oiD+IG2+bewsDiTOPKMRNKkjgptZI4wKSOCta4eiwh+R+p6QG9n7z2kySoP23bu5bYYhVEYEVP7Xme+b69Hmbf+kkwYQOqBJevuFJ8CCHIr1SEsU5RYZVKU2dT9OwLR7Tmb5VGSrfLc8V0e0k9K89ToD4P0599HQDeX7j20RGj4e5tm+5/ljVc+3ABVh1illQMAdZpmQdbqa70im/eIZB2BzqH9K/CXtJLtQ/uAqjBid8cBxOmJmjZlnTplkapLUaYpM6lyqVp+iRWEORDizQiHT5mNdF859Rq7bcRdkBII8WxR4gfyo+T8OcspVh53bUih/NqVSxPktuxfEhIxk5tEkqMVR9OPbi5Lun5Jaf7mpMP9QvgqKPALQCHwVr7VNaVWXAHNnL2XGfv/CQj8y+91ti053bEIJz59YV52HF8zpp5LItcSBqOBx2T98iVc3hzWzp+aKSUEdNd30pfmSWEPYO/+gwmOmCqqcB1Xdc3UWYblmH7+e5hTd4YSby45kUFoncAE8fpPX9YCS0GgOciNRhQXd4KIFYJ4gSu5iixjO2EEIlQ+JGmHAzKYCIZvw5V1Q011pTARjJNEiLjBAEO4mkWQgSzLzIpV2dlwLQeOiU4NKqdGZM3mPIsoLKuJuZZ5sEGRxgRn7m6QdUzHVWsMQ0PQgrCwIDpWQVa7AkWxYBbMgvFvXUdLCo+UtHGu2jOEYMAsoCnEwO3aNF6U1ehOzoqyqpt+mOZ124/Hy9vH168UJ0iKlubdSB9mNoHGwlTBZ9wXLOT0XbxsObNP+s7N2AhAVTFQwGVOlCcxyob39s3sFpfwF2UTJr95myS9fqEmkKzrJAig/zNCbvlhFjV0mAhtMZAxIVQISoyYkLfoDAy6o9dlKmedctxh++2i1KiOwiqlCkhlSBIrQgg/HlwhlZMZ8nieQwrnBqR+o0Mq5oi35YyGQOdqhQtWfDc06O0a1xtUpU/qi25Ub73PX8BvQqq+5VtVs28g0KwW6YTuVEXd790Avu41ZvJ88XwaGACNPjAI6k8IGIFncA/6oBs6od22G9rgIDTBJqYKKtSyrMoT5EJWFaXMjrwlCFaDBhogRZyaMw/ACzecECHABEM4IxIE27PSuCvV2AXL0qI4ru/PDt0/7frG2lR507SgG28XQgUoowO8hxfwAK5DF3MU1ptbMc1AerYD1ABpnIcOGL0AwcVfWlxbFlCAHNJOL6KcSlgMYjw/55vsfeKrGyg782g2ZlnKMiPD0ietk5N0AsO/e8SP3Otud3kXUAEyyGACwB2swQS0EWbFxuEz9COVw+dTG7ADGqECiiEDoiAIedTP3keMRDITW4RhrPuQggMNa/x2Hofgal78grcQEEM4QfigjTN2CEG4WVZAgLsMmGEM1ylHyHN3Ln652HwRidVlH1GDAGtNH+kiAgI3BQbGenU6Tj8YsDV0es9ZMKBi/af7nAcRRl4mPZPdD9z1FDvHz3qjK3r9uOi+3Y8eKvcUWKR6HTYOlVJzVtxqLxvVGK8bq18aB8mvb4b9UJgBGK6Eql5lAqR2eynuhBy/86OU5YAz8ugu0KpHlDMuzpL8EeO4qJFd/zqGkcXhHvIew8OgqJlw60QmJiht3CZyeFBx/UjwoOPMzKbSKor7lJpWIe0+4jogpXukCEkhHfATPp+4kPhwEXJiyOIbc0gjAYQnu3AL/mZnKAAM+Oh3BVRA6O3/E4ABEypZJut6xTYv36iFYGCNBVTQB8FQKV56GbNgBofmpFJoYV10SzyZokb7G+AaNbU+a/asbyY1psR3Iz88+ii/G9U90UGxp+KJAWW+Tu2OJaI6CaGWY3KpVMkyK8Lp2EJ8UMyhMAIG58VpC/jV1tHoQcG0dkiMWpBKSJJKrK7OoRk0T2czhMTrqINIVm4VF2VUTPnsjquQ8lvG359M4Srd22cRFZwABk9mnSD6gOg2wzg/FvVSfdhFJn6OejMxnaNjYvH/xHojV2UGcnJBgLNUsL0/smoz+TNyiUVSbeG6vjEP78i23FQ355YZd8zkaT2t7dq6OUqds2P0o1PPmDfBIfS7DrbjCLMbNjirbYAWFpUZMkY2OMWnl9KM5huohGCDWWpX+snuTk0/gU4F0d5WmUo6nLXz6InmwOFk0zBFcUBhkXT9BeopBFN43cbHlrtBkt1tMire96t8fsl640VUU7Nti8SqtmLzt+1ZU4HY3TdThlr+DeRG6KDqlI7rqA47iwAT1V7GrcOEkxG1wJi0oRE1x5g004iaqgnSr7Vxz7y+twDmY701r1rgnhSEGwTh7sRcr60vl4rM2Tp1D/xx3AN/GG4/CLcLhFFWo6gDBawypVUgpJDxQlLFVgQIE1J+xqNcnQMIZw3CWBTf6BfbMUA4NRArGFmAs08wX1vg3iui+02+yEf54Pz+vJ49eRHogi7oqI/mIZjm3OG2gHDrQbgaEG4NCLMii4XM5OQOk5YJJqYOm/AMSgE+4F47px2MMM2McXKNdtI1mYAI8En/NJ/bcDjCJU2Q3rZJ/kG/9jMP+Z77fNXdPo+HdrrdbT7oPdAEm6ChrnIF12WWeyEXstJUpziORJQOcwB4gdtepyZw0diCFggwAlLiGVjXGppjpqk4kaV+fQw2ru8gqNidpyB+mt/lwoQzVDobc4tZ3oTeottau0kec3g2qv3X318aV1vTnh2wZZDHyCUai5qqQDHaya48aGXH7gx0zDdn3qy53lHnaAXxjX7jO74sxFAKLyZ5CcLTbyzTjfqt8plS2DakeafMg3hQnSynPrzN/tholtaYIHebu1eLpmKRWrIVLu9OacZNKHuUIGxB9pFeTeDlWt+JbVfnKTS9GZGwJ9fABG4JQqcq5EAXs4y+C2wzZujx1GRqlmXQFJsg5bt9EFTmM4Jm3dTCJrxw4Qlc7IUuLyz2CbwSMRG08jHgYn+T+XN3LBSrUgyhPWTrMR6Y4kJGY6jAC6DwQI9iTXB5OD7hJ2weUtY35MrQZjvO4A3ebErI8BK3wIY3+CGXHth0P8i+xci+1mhpab9f8xuiic8Nhar1U+sXM+vnYBb5JZ1lmnMxd39TthYW69Z199yI7VO7d+zZbVxx1waBlWaen3SNOvN/sev+a8yNVynKqNtINpLNmWk/GIvaN+qcVIePus7JpU7i4PUOVzVPHOU5cAbX/KhlzEFmhOKRYSI4wFCwgJ6gD22B8csbAqQAZBr4C/kK/AJ+SnodaPDZfSrwAJ7BU+jJ7xHcyC8hP8NwGk5lR46+rQobeNEfh1417EB3pegwglrrRjbHXa7jdVbem7lOho64qhu8gudCXIlmDSjrzqr0fVpV//CgOAad1Deo+16tyhOCyWgyVz/pGIb0GyAcgPqgi6Ol1NrYVaqND6MGUYNhI4CBjCEYQODQOCwVrwe/FiDVd9Q40ic3vmcgq9ZJjf+uNW8+fPnxFyBQEBm5UqvcdseQYc8899o/Rrzz2RejxoybCEM4IhAJMWnRxsI3hwUBGyL2HGI4Q9GYTo10aeSsxpzXiEojPRq53I1gCDKNyDVSqpFVOfrtmw0pznMvzv5hL4bQoueMnkAFVaV/E6cmId+JQnmEAOsluJiy4rVpq5jFh/0XKoWAX5+9iddny4qN3P5VkRs4/cnWrWFdQCfaAmKOOOYJ5DDa3wIa1H9yV105l+7D7+DHRGzPg0XlC6y9t/tXtm6rht2ZpskYO6NIZb04nAYdopDCGvmdI/BrNsZYK7+cRzhuXtJd2WufHLUyGju5TpL3lhMkcno7j9lswvZpEgwLfViWs9o0NIc5M3wmTD/VjtgzjL1heNLfGDDQOum76dCbGhWuNzW4mpGL8Rh5aNAtN91wbROYNn1cTOyM0yMWA3q06NB9U34TaDGD8GOgww61tSvIRX0qEk0acOooCS1ghfGAwq/CaGHyj2m3CcisMVPpTLDC58nPex+NXN8x+VrUf++L/3zyzg/fsg8B45/Kv9567U32f7fn/ueVZ170Xhr21BNDHvUeu+OB+267614+3pcFx0CIuERotMEeCAuJLgNzmAsVZrEI0WKIxdmg0TZ/OOPCEc+Pk6Qatq6AVGQHMRclXCD/l6SiY2Di0MdnRsCaHSeu3Hnw4sNPgCAhwkWJlSBFhhy5ChQrs8IaVeqst4nSLnvsd0ib49p1OKVTl/NUelx2zQ033fLQoHc++OSLb374z5gJU2bMBuGIhChIHdGQBtJEWlh06NJjwAgvJAEJhToaDZp06OExNZcVW45cLLCQJ2++/AUKtkikJeIlS5dtqXxFlllutUq11tloq+1226fFb4454aTf/eG0c/70t0uuuq5Xn34DRrz30WdffffTqHGTpv0KUIEIREZqiIroiIGYtLFxcOkzZDz0YUeZ09rMu86SDXvzzBdqsWhiiVJlkshTqMRKa1Wrt8Fm2+yw1wGtjjDabvov3FYRzLFwGTJhQUjEgTM3YSLEiJMkTRbpNfmdr1CjQaMtmuzU7KDDjjJ21kXdEPPBhh9lRCd5gLqALwYdnsW8RYTgCRYqbGqbRDta3t4v9LvoqB1qFEtjwRBCpDgssl0Premd5SoTt0oFt8xaboXVXBkFt1KVkttYIbu4ciVq/sqigAJGZllrK7esoUsLLKttCy0VtkVKaayMkuJIv12s0LvQqhUFtcgthRkFUp9QFSwPof2Bg5L/Bw3K8ju8arw41RFl/tZEAsX+iQvMTwecxTlk3ZPW86EAp6FbbNQ7ZpYe/HO6dP/XQL2es+AG3lID+Y2pAj0R0FZpoO0Z9b0EO76bdwYB7PlZuzMAwfR0DWmE1wTSr4hxT2xBKUs1HEocUY/x7+UrCmQR+LwddClsNdtiL3RWuU2K6/n4l9oAyYh6NF31D05ciyy+peW3unVVq9euH56Yml7YtH/N3vns8y56+eXXX715596D/8+okWkZBYq/f1XJKSipaejoASAIDIFEoTE4AmNzV/Xqd8+gR5555Y0RH3329df07NINkzmOcutZCSy4B187Ficpr3KuWZfjk6+K2aS/ZqZ9z1py/iWvvO7K9dsf+P35JcWnc3LlgAq01jgAwVC4q2bxRKaWrutzxwNDLZ0n82Jez9t5/wF9v6fx8fbQud4nArboZ79nb4Bos5l8CsyOa+917Dp3dV2/X/eum9eja+h6ev0LzC/AWpJ/8eTV50p2XjhFPQEQGS3A7NLV2+lJ5gF6R27P5tybe+AXRZuHmPW3Xs0IVQXZGxTtDV8OLKjJfNQk97uMDjFPtYd+mua6luHWAm2F5MWN1Mfvne5M4PoS4MFoE7kdZJtOEiCcXli+oAtEiZMiS25dWKmsPrSVy8iVdpaNmO9lFRRqNGi0RZNdmh102FHtAbkQZLGMCDQUv1N3DomOY3hMWV0FpZPhfq1dsfRk36nLdju5RxvuLvlq9pyzziMxn5v0NC0rN41d3XXimviQLTl9hgwICFkqIFfIjgN7VWpUq9Og3n4HHdDmqCMuFy2GWJxESeIlZMyISre/DGTIkZN5h8XgXffcvwu+8NKrQ6M2mNGVV5v26wp7UhzcRo2EIeY7CW3G7DuG/zzp0mvMu3Ck1XkXXcDBpYvPxBxmLJizJmLDibN5XLmZL0SYUOEiLBYlRrRYccQSJEmUIk2qDFky5ZCSyCWTZ4VVVlpDYa31Gm2wyRabKTXZZo9me3U564w+t1x3Q6+brroGQdV6HZC6gLJ1kOtBh3/Q/Qug2b6gwWOAAlbtdREEr57EdV8EwhEr6kuItEIi56kCUdMoy3Acfok6wlsCXJJtamFwK5L4SbF2sqZvIUo5kXHtwaRWGSSipaAq1qlhffMRy4NVNE8MMx1PQy8rlFfDdeR+e2Q5EzJ2Gw4pNlJIn8Ka3ANdjWfA3ZjQb708LEkVn9RIRRbgki5PrlE1yRUumoQkmKELMB50zg/MQQvzhWQbbUIdguo46iiWgktV8Q3R164MgluhzrpWUOHragO3AaHRu+G4pJcO+ugEW9IHWVV7AKbegMp2a9/3BmULugqrCO2yq5uwiR10CB1yqGuxllw7lABUrGPpAIO2D6C37sXeoi3hEuUC0Xa4ZCGo7abW2adCnXW1BtpNzF78nk6MeNeUP6j+hPoBDn4ooa7QANwKWEl4y8YjnSStbIDBRy/7iF9GfWF1Dh4wQFuU/n0/Oqh8FL9bIu8WR2Cz9HNZ1lE8VfP9/HJzqqi2WmhWHdVeE41dLUXXAUZYhGYTHqgiXMSNweW9OP3hp5NytQ9fE0ITsMTEjnWkQcQzGv1JkS8bHqa5xNJwHmX7U5CqeQ3vnrBEWEMplwiavD83BykwOxmepUPIR6+sJEoPWYXU/PaQxkUWKobi6sRYrKK0RZMN5udxAi+wGAZFlPlOlMuweYZalwWGPAieMpRAixPPhmlsJinVi52sb17oQxDKzpBeSjmfKD2mHBUpSkMLB1QHTrFotMEoFgFRvgrOKBwolzE1kIuqZbmhnR9rnlxXAqoIh8gT53o74QE8+kZKgnl6RkQI+vVRyVy5wuUSBCNRZ17pcdlaZTlfoUAijQdLJzwbUBLIa2xpbf8f5kkcD47wl+ZOv6NRiHjF+qOt0QYaygdJaniWeijrMgMzof4ZK5o8hELNUB7y67HjaPX4pie9RtnPN9zVfotzWSYd6frYMOg7ehToRV/3tu4pa4/aw7arbOBuIwm9bHrMGSOzecbEeAy76/Nn4RpTKljOc1LgmtMzHGmBROVR5OtVphhJ6QkeqUc8yVqH0Vgu4sQJvybPRhvzGmbeMD0xccLO6e8rp5EJf/QVn6seam/3b0rhXWEswJ9V95oPaTw3Dppk+sVtCocK4jP72/Ty04CUtRHec5BKZthcK9J3fXMktRve7bgcdorvFb6suFx2FRxCql6xOEOe9mNDa5bjTWrbHs1hCZ2Q3IaSO7WmfqPFep6eFL10oUeJFqT7ZqifjsI7TA26pyk3xzQnX6mLhuoomtE/2IoyTyepYEUPNI+lTETUKK+5t8Zcam4kIY5ZeVKj0Hp7kl2xEsGY01grgOCqHNV9yFBcSd0XNAtq0LvVjWZpSThTihiP7bOXiMb0yVxTmdskHHq4XFE2VPlWN8ALpr91SuxmLx8RFza9lZkpoGJw0qJjBkV+g52e77qPGXsz75c6t6eTawmyKrzJbqq9JaMAHTGrSTKsvehKR+/zrV9kQcolAfOv517lN9kZUPk+PVJ2knHpaJDp1LViBmGKgcbOlrd8i/ljtXUkGESuJVv2ubvzT5b3BImr4KwI+5JpTYekTZe8aOkQO0kOR9unTDgEWcZU6j3cHkq5GDp1gkXoRtrgx3j5GIREjZ2ewYcXaDl/k2M+rWgUYtjT6ZinZtbm4QmnM/tdw8lqmObceDPgdCknQArGm3crNENatGNHTWw0hIvriQGifKOHy1Jn3SQotzlhbTgi0hTPUhlvZ6VYABMdWoSE5y/kk74H7BXe6dTRv8Tof5LOLKTi1VXWt7/3H24Hw/M5VotOPShxU3aemylmO1OCMDpTOFqJ+d4fFuETW7Q9p6cn7lGi2JV655DbtFFLxOkiC31f9506VTZ57Khmw3T02EFTXtiVM3pcKIU4a5RwYEeRgGVJwomiNJXLjbbxkphm614XhcuJ7nRDfbJl/+0q0Ps0Vnab7plaJcwR58ZICblfMml2KA7G2DZ1qiUCZ7xivGIQ8zdtNdIg8pkpWkWV2emMzLV9SfX225RM/OdHOHekR5TTSLnYHMZl1sl1KlqS6bOOFZ2X+B7Lunm9Elyf16xo37yt4XJOTupB5IkcWUsptlA+2VTYWiaxHZcJCdqstxyCI4Oc0+llyYahl7hklTQKTPLNY1PVPKqkWagcRIINYclKOcKdm7sQaZ/lnF/o/TjrwBk31kTollRQwblXWWa7pbqnR8hTpDxIn1K+C5RN57IKKT52Z6f+khPLB2Pd6fQawdndK+MGv0LfNALDsrHgLMcjDhI+kfBYZ0OKTtC+cGY+IZ1w7ucIs57XlQuSRVxSmyFw43++YyukTmMMhln0/H45ilge455BeSfMLywkToFzW5zPcPLZPUp/hk+ip7+LmnH78wmTwO5ms9noUxYnHgYliwfBnUqxkO9cD34oj/sF09I656QXocAkrCgOlwT5ClSTHyohoDd+iUVwUmHYtpW4guLk5KeBzBk176bF99N1PbKTh/b43MC9vLvJEaSIkGH4zuWaAX/oVfxn4KGRfH2uJAt7GPPbmghdUs1TsTVWFyQ3jVGwIrZeapByHimxb3WL5g6XQCcRZcwuBGgHe3xCVIIsiE3F29ATSGy+/CBF/x+c0uQvv5TGKEPSjD+SJKRU4l7Aexft2Ikm+g+aC88gNW6LnIwTiXrtBai3yi9dzv3EcmD8lep52UHUEYATS3qAuPhufCihrA9CqnyVClLvpUPGCmaOkypIPIj6zfVZ/3t/7SLr1BfAPuU+IJ06w2s9fNqo8GV6ofhq8wJDLnIC+1sQLy7Nd1q0HVnfV7Qh9d2AydyJNG7FnXP0ZYbICqWeEmJVJ1SAoBu4I58+1ZJWOuShaJ5wHKnvO+oRMWan1M4MUc/xRdvT03JOGviTrCaz28egFCTAzeWdEyIv9aGhKE3lR9gxpVzm8aUr5ilKeBCwP37SldXwDCpQNijBZi/14cP0tZJg0799DBAOD5tcCBBTBYe3W+MdWb3td+wQB12DAkajwR90FWvcpbryqnRDxKhXcy2eYSXe5Bk+VPPXV88NItGSp3rLqzVbTrZcgovVzh9TP2UdOgGvd1/rQAqwNRgqNQshRlPfra7T1JEeXhveTW1Ln05H+Ogit+F8FGkuawH4Ue2Rq4nwIIWF7d+k+sD9ZlX0RdXUnaj3F+GAFNbU6sVo+2ujq395dYp67faEuotRcZaxIS1tf+aAwsOR8o4EAWR1OTb5UQ2POkdCZMeij24x/xG4BVKgZdJSPO9EV1LsXxVsR9IrikmOOCIcEew+0KVEtKBKGQ/VyaQO/U9/mWOJm32qh4yp7phF9BjxRR0qoZFLCdLG//IyKBJNubHt7RtDLX2bPe6PYVulxqtflradbMsonu6qaOAUreNWewLxHqyn0+reSVxLiyq/oJsZn6C2WBdFJpVS8Hw1Lpjw67AakMAHDw6/bKsogav0XllepP1Mg0I6qF+YDcqt5mbhLaCU8v7uk7a1t2VIKqH3SkpzGavHpjhKP67yb/vPvzV9sVT2lPj4BF9ozVSXlRIHXrLlV/3jjrUFoUKlK09pYXqkn8JOkMJ8uxWRhO+AR9d1ZROzvA3OBgLrgI5vzQ5nd+zu3DHiKWbtrmgewIYHMXvh7in8bmm1ah24QuHWdWl0bKuwXQgk8EE8LanbvvQKJBDIR33Xr7aTHHpKfOiU1fNRpWraUH6OKx+CU25E1FYu47VWGXyZZayrN3nrzDlo1uz7GbxN9fDoAnfd1HM+tUrPkNwcaboEe9k0GFNXbhqXGvB4m3Pl8WX2pXc3scO8GeXZ8M32+bWVrbmtuSUXJBwPOS+/g+zlXHAR5ToNjW69b+DhD14y5SdX49zb3HW1Eeh2TU8fgMRr5+c66eqqTeNLDXiF4lyRBfClOwPsMI+Ax+RacjgP2eO0rPgG3+Sd4vBnXBDX6cnabZSvFp4MU0m6WbROh5OUGfcyL4dPi655zWyfWz8H/n2KcqMZH2DkFtGn8cWYEYGs01Yt6xspr/9jGT4BCZxkIpdq8LM9MQUu0HjMAxXlZ9WZJKrHbfCu6jekRCipi2m98smpE4yllGA2/vvNgk/WSxbnKEWEqMG3flgi7xk5ed/wsjsuKLhnw8I4RK6UQvmfyd2hvt0ZLTtgD7arLiPPJ+4h33bwIzCWkCdK19M/y9zhIu0Spl7YEj7wOlcx7f6btytHbma2V7zNmSrQevIlO1A3SVNOjRYMtqmpEybEuzNQirJLBOxmc3jr60KFZnV0GIF1SgnM56Qljnth+aXuElmKq/Kl1kLFPwNXS20FVroUY91OrAskAOdACtejBYO6MU/+7+5yReBjcrIsQiCrjcq5pTL8nW7xfbouLHgrPNR+4VACW0EC2yirL1juQMO4IAWFuvnM26pqV3GVMmCvgFTZMSVD9Y9dnuYgI9vSpp2Z1TYkGlnJeL/9NvfXf3amlpi4vJZGkj8pyIgdoavXa7X2eIMSYyeIWa8RsuTh3ET30DbGOzwvUpDZsijFpkggx+XZeHici+IFxUoJ7BJZ/YvZTkjL6v0qwFb4+f60tfHbVgJzTFxeawPJlxxqyozQ1+sdsg5/grLEThjt0AhZsmUpSrgmBLLe5pV1YXoRZ7rTtjJ9YQtIGzV6ShJuRMEnWcTUbLnLNefmNdX+ScivyrJlsWWnkyZmzy9IFIN9/YhE1l1XJ+sfe5/0hXbRuVTsaIGAV77IFwNYeXwA//j7hYVG7wgt+6bSvJb6GGSymrbesrVrtRhbYcx6Roi/VeW80Xvcyxw24U+oU/8Ws0iYHa07E3bCwdxpS6E2nfPuarZZo4VWnyLjG+13q2SuidwHT/0o0Dru+d3bDfrgqubLkRmO2mxt5vrVibi3ZuGxlJS2eFufSbytpmJR+unSVmN7QU2jQCxpyE9SwJxhpiKXUebbTB3mR1uhF11wLdKjb6Ss7o8tUfNKyl/1jQfMFZ/yp46Y+OFJE5a0Rdss7uPoGth7ik2qJ5TGqJlerqd5Cafw8bvKfMc5cNliHbLSU58IP/J2Hk3UZjrlR89paaTkq78nwe6kZk0S3JzUl99nBe4xVafsZtODhzf52FAbIoADlrdZk63LbFodv7pW78FUq/cUUz6isMYmkEjqMw/MrtaJaj19mEPGlRJwYa85tHuu6clVgiipKcKCsggyiKCSAQ3LXttdN0ghwXPnPUWdG0nqpTSQ/Ahdr0newa52KM7IRBddaqYFGQILrsAHKWxgqOFIGtG+dhjzX5bVqBU4SpLsMcF5Fzl7qXEstlqDFdErJGKMl5WgZruyDp239FPYB/OtGc3RYepam0Oi4tX4vNx3mIy21Fe9d8XnnzMK4Jt0fdNKm7R+otywgObJWpadUyiL6WOkxmdSfyhhbvxQhKFN+1YNmbqahPl3zwgb2xvtuE1SfSC3VmE2u3FJ0Sldz9BDLTfISDUlq4Zq3FWZcbd2wSelvih8PKx6t/tA+4HTn7i7R/RvtTMJSOSsQJkKTbvbWPqbeBexC0XeTNH6C+kLRU4g294IwVj7GMDeNfnF/Xidf0Bq8PRq+mMpZn0pJ1ZdTDvKJKzd2j28a5OapW7I/nNxn7vcatStcXhNmBp5aKOLXFyC+l9UpPAeAj5InRvXgJj3asduAReSVCLkrEEfM+3p+WbBO5ZI0hClF8S79uaz3O3NcTTkjxP5R2B3v/k9E3M6+lhjv/1sMLCKXFrkJM/vgmuyYiNNT03JDFI1faBZ2Vh6zovv2Fb/A0ABGW213XkKOJQUdISzz69zM5t2ilx6p0iN0uNTsnUM0W9uCKlf/uzQwMoyL46c5F95Gfj5Bv7+4p5ceSB2bM/g1Fh7d679bfjfre4boUvtZ8KL1LJb7x8lhsL67QshOS1Tfe1waXXWwZPV3Y5V5kiLpRD0Ukbzm2jswr5lq3bVkLV2az9oZ+GMufjp8DjpUeYu7h/lzca7lY46A57cgC0cG6t0Q7syETaoTqgask07NtDKQg3JpZOUc34rjwtWluAiPHNFgz3SwWXUm7lOOpq78ojcYyPJGiuL95eRJeOxb/Y4NZm0btGy5QVg9aa+utGlH6pmD925B3KbTjR9feg6lIoKjx/Rp5V4sr5a3fb5Izpalp28ve17/cVtLeJr+k0nm3T1JS347ys9nx5iaTn0+y1isFZfJCKcchnh7BVp0XuGcNLWJF+Uu8OYd5sZflzbKyacMjnh6BfrQ2YnecY7TLRUSRFb8KEuOj1kCkE+7pbLrdfyPeqCNF+hV29zi2VytyiHFHrTfAUavgfe++NVtltY8VKBdXpDpv7lFNYr5oHpDfn5L61GWIPb5HPKlib4PhzqUHr55HemEvt8b38Rgm/bzr4IdezwdRN3SuXgdTuERDisc65vhUJ1HrlDk7Vj+5je4r7y8g6FVt0xWVL3xh7oiAooYzdKixqLT5w4KFqUZyn9uozVcVu20eRfcj1KabrcdDb2K6uuXFGnJ9CIv/2I6tXfSnwjjI6xkf8w1tfvK3StYql8bHispozQ3/QNuIPlz8uITKez/t/T0vLmdywamZOVnd28Wv+45MyyspW1rvTgZPt4vQQ7V2rNUfSmlt4t81/siRbtLMCOs8lCD2WyvCvtN81+Z0dtyf2axzxmfnXrTxGdS81JsPV95QLz/qjwWYAAE0DWBQ/7NltpGS3BtTOdKgJhSOrJ6IKYZgaz5l7yBWC+sq3Vat+vo+ZKYAmDJ6uBxqw+XG1f3VoNzKdbq1sHFg7b0HQcCgGw0wtd4/nDVRkZI1Y91wuFa9pC2D58PsDykvQSfGMakR8JISPTTkZofmKgvduO/3Ecwga2cPGyS8K8a/YBhbXuTBPHGOurmUMqZ5XUpxeNM5O39p1VkxBc7vP053fuOwUlK2/hY8Zw0ryvOmnOqBh33Nh/BcuiDCesnF+WMMkdwTzPIZfHj13DcigjCeV1yDh3GGt/5tiMehkDKtxwzt98cONOhNXNJD8SSkYGXcxOu1Za65Q7ZdL6Rg2js42V5e9dKy1Ya56LvKd5JX/5p1dqTuXcFsWPFYqtCvB82lTnDlOzO3RMdeksKvnmXOZ6JcEmEK8jgefB04ynfQFxRqUwqZQESrZ+cqzntzlug9gBg4N2VLO+8g6ZoF3shkM3eAPagHhQmMRDPJ8lx1RRTKLJxCHNPUQJadHrnzbQv/40SHX86gisFNEfjpDJJn9aZMgyS7/4r1N7Acca2d/M3HXCyazR7eOPN6TglBHtScz4DQ0j4+unjA3vnHqQPtts32q1EimcW+IhX/syR/PV9Rzdw0+ED48es9T72AoUPdja5T45n5cWn0Um/6ev/x+TkmqQw8qPxMYIOPvFSLJv/BQXTn9V6p/NIiIySbqf9Q0/p2SRSGYOnNJvLsDxYf4wCxAAOVTHKrBZ79RTDaRWhiby5WTV/fSfCsVhzQ4ERaE4XLqTzCYAzTY6ou/XnIlaCGeBZpvAt9ksziTtoLWFxJ4zWZDrTZJjDeXHYt6BqRDMLG+/dj5LVv+9RN4oK3YSP4+sOJTyHXoSJq1AhwFiBx6vbV63cKB2hs0DeNTOMEdX+A2D2gk0L6xFnzu7BY19+YlJ6brbgkBgYu4U5vD/lbdn68fSh837vDT3b/u8tnQUEXcSXzivZRfcuE86DPEQDPVhw8Mgso3WM+bwKIz2kdeJaXgV/0fb0ABYvPqqhOB1AlNikzotcF3XjVbp5PlIGfCVZ1IW/I1FXpt5MZZ4xnnpqqh3VF0MLPHs4KWw7I44bvAyLPHs5aVQ3sqCtX92K/bJsHaSlooB4vZH/ACs3kVOq7GL76I/Z+XvZNC+GD+TYXcF2N3KOMFG2y9gJx34eHNXRKk5xgSF7SGXn9X5fjtZZ7mnat3B9sdYAu/517NO3Lyppo2gc48WbGjJoWzH1jOBaVWHOSULCzJPkuv8h9r49yO01+p5DztXuhpS+JNfU337/qSI+GVRzZuzp2nW8/7ST5e/DYtZ//r2fi1Qhov9TVia3qFmRdffoOhAU2UY0N/MpdHzARpDea39au4OdytqRSx62/X1Smh6vV9Z856PrWT78oq0HaBNnhLHOpz1LOiF12e02rMpinaaKgO0ydmJUStrxclEvT+RaGMRipyieM/7+XX0+oMoR3bt8l2uv1+85Q+WWlpZoCyQuO6i3CtHHSVpl1/Dd2nUF/rkXf5Dce97AUfYB9FR0t7znPdpX6P0NrARzamlixdq54nh6s+pA587wGlAHSrXNADWRus7VI47DCWJkl/XakP7FZ2VmEQbVVbU6j5f1jThqCi5PlA282lfI4pe8tl9thgUeVuKBMrJLrWHiWAET2Jy/x+oEYpUyTQZ6ulucXr9PaprxfKLQGvvDrA4lkUXG1GSuL3prWdW9F1BGQkUqaLYJ6Pshrsbv2Dh7nwh9+A+3Bf8cGo1HNHzaJ4httBNc5+GXYXhtmcQg+SFREjTv987lrPQZpaLma4zbTjqkOPIeStRg/eY9geAtcswGejHVqANEKZFyjGtENuXViOKcM2taI0D91XJ5+a3tEMpsuDQR8hDES9dwzGOKWyUe+PvLgeoF88l9MxO8Wp90qKy34YzRZnv9OqYm6bnmFxxp6RW/idXvOFcVfN5qaL493OJ59LHQ5nd8cO/K8XNOzffqhyc8pRfByZzx3a2/bp3X5/d/efxOptea/hed8b2FUBkADjPBam9AtNtcPJ0o2qf6QonqVjVI/YngDTvYlUBBsbd16BqX8Hq2DXG2Gm5H5djc8bWiqm0iAjzaRQVK5Wxewp4Q0ACE7WCnUbexlRseDiIRWiX0C4tPG/4kATCcmRZu2X3qsBhkaSUxCNOhFJKeE7Ekxfkrvtg56l2rdQ9MA5iilsRxhwoJEOHXePwnZ7/kE2LSBxxEs9RYWcI67c5D6M+vWo5SbLKEKWaRV5jmc0aNjRsON+DJu88/iYVbMtIhLySlxL9cC+5Go3+ppBvBPg0dCZUT0sdi9Sz5ofQeaHzEs78Im6eUVxOeKuPpXZLhYqr6hE9wzBfsbeZtuocpOl2yyyVYNd4E+qM7GdpajmAbe5z0VzVe9l7p++k5dKtajYPZGNznznGd0DizbUh3joDJy3xZ/TNSE6dZdhT02afLEzsWTJbPCALKLVM/JJ0ocX8wp7EGzyDq6FvkbNSKEVbNV3aLJUyjSyhlWvJbOHsPI2bxBjb2Zhm/egmxY/uDTmnSbTyyNF7WqmutC8lRJ9xHiVmWum9EzxN2hbMNyWqNToKWXzbKtRw6rEzvoz7iqOMj15KT9Lki1bkmRjDlLKyVUhihqTUeZfpHOAb0OIo4h6EziPcL21pQuIbn4lJW1simdMsTqMac6JNPcx+EnJaFF83MhPZSh15NLB0pEwoF9LLqSWGLXulFisS1rYgmdOsJZq33FpkuB0LSgQinZEFszLYOtEjet7Y4yW+f8v5uRjr2e+AZGsiEMq2hJwmfy57lfSZViICEKA95ALQURMC5kImjIJ+bz1jK4x2bB1dQl1KUzpXzpfjhEBvBaj9IZ2ZRJvQghepsVb3W53Pjg8Eaq3uWcQcz+EN3eIj+MASi9wR4gAblPM4wLNZ0iGEcKxFbksA3jDxWJsdj9bQtYDZSbqnEmO/VNptoS/u6HBZZ/wzwxBQ9nqc7SNNbeH+U8PxEcDXJzrJP/RCeLsN5lYeZoH6twIYwX8IO26wymEDsdz/9AWp6wOdkUd6fWh85omLraCfwbTHVJ5fn9gygz4dK02wB7oqP7cYBTH7437t9WIaqazF1By9n97sfA12QmqFnMNy1nzAikIQE8xxcXpBdv6xbbsPR1ui8jnllOCWIR374dp8bSFk3g+OMah73LSYPYGxN98F8gQO5ykowZzAnS5vMZ9uzLk5Hz45T//vsA5PuZPUGbCPCJKswUo4IEEABqED9iTpkdbloUlWD9gZZ1NYIwFOo8fs9BbpkCVvtUSOWRA132zZoMHZI6yFkoRyNLQRsYu1m29TRU3w5pbKHiVdyondp422V54lQYDmpkUytjAd9FPIYOG30CcMoLGI0WcZs/drZ1mS4EYvodW24T8ueAQfbMEWmjyLOJ6myWURgq0XxVYoezzZR7YjOcD2Ofb+3A7JAppcYugxqiF72dq/bL6yJwEIQ8UyYCDnBNDClURO8ngEBZop2hgljbLV5ZEkWTTWiMp99WWCVt5kUYFtELuIIlpb7jiUuyZldt2cGeQ7goynJf3XJOEe39KLs40d9A08TnJyy+oDpseAt4y2TFPbVmfUrotZRgW9OJl1N5e1xIvXO8s0RWHk0Jb4U5onkFxaq7bqNAoLuicy20xC9R+FOiZ3rc1ZTEFeJaTD4dpAV4mAHN12Nbh+KKUsa67j0y5q6gCORc8tEY5RjPnMSEucNZUt0ZLETRUmtxhZSwYnri2ZqERYSzLNOkIATXExgmHQ6oyN3y4ImCFbjnTLyJSKJtNAgVJiDSwlIUXx4bYz5fGVrhUrpBFLybmxXUpLZAq3lJwvnEgJlmVcKFji7X6xAGGFtE29YKxsxe4rVqgAnyMRe47sLCCRo1ShQjK4RHZ4/rYHB06SXYIGQsUIGCNoAFGaxDJJF9u2fOzLMLmVirsO8DmwWwLz8cVUkE2UKREJ57aUTGept2WiSHvGJdYjGJFacqdJLDVLl8kQnBnC+Q0caIPZHGUEw+mqa9DXEuZpx6pTHDROXT37mtt9u9HQZbFw8AiISMgoqGg3H7qxMKGMC6m0sc4HYRQnaXZjXGup1LcpGr3rh/G/r/7OXbf9OK/7eb8fACH4fLne7giK4QRJ0QzL8YIoyYqq6YZp2Y7r+UEYxUma5bckrtN2/423/tbE1PPuz+hCsVSuVGv1RrPV7nR7/cEQACEYQTGcICmaYTleECVZUTXdMC3bcT0/CKPReDKdzSHChDKFq5pumJbtuMLzgzCKkzSTeVFWddN2/TBO87Ju+3Fej+fr/fn+/nNt+3G+0AVESVZUTTdMy3ZcDwBCMIJiOEFSNMNyvEAoEkukMrlCqVJrtDq9wWgyW6w2u8Ppcnu8Pj8ACAI7u7i6uUOgMDgCGdS8aAwWhycQSWQKlUZnMFlsTmjt+Xl8gVAklkhlcoVSpdZodXqD0WS2WG12h4enl7ePbwG+xh/8k4z0xUQFo1NG7C8FinwbWBwewJgZRJ3ka9WhHNJMdSOsyc+q/wXrwSnWq3reGFOTrAYjrlC+mkEmlTDSX52iCJKBlxQ/esNMAYCiBYGwkWKtDJFCRm3YiqMyGUCoKRKRxaWWHY0cZDlqKkDAEV0iDd0qcWuDhGShVcjMkFQm7VUGIAI2SuRI1gooACDiQRgiWHFWiEVnI4dobQDDbbYEw20OrYAMD50mk8mJbjZEiSy2Uh/i/DfLAPXkZ9W3Q7m0kDEp7TEE4FA8TO1hXjWhX9jwpN6ehRdYsSAs0k+pvuck8aSliiILKw9ysnFWvCgJyIcyYM6LJUQCzEWoCQ/hvMeGhCMUiEUvaDwsJLYqMYYkQVGaQzhfUwM2k9/OQVJhFSXkGOaWMjnR2Ae2YcLSmJxxCkWWUlQaLJ5EEEwCJnDYb5ySASlVr2aTdhSzSRpQEKwIAAnE/x9OMnvRqeeD4c/6Y17XW6g5YAKRKQfltjsYd/5u25/rxb/6t2Kcb+Mu/JUhXAovJZaOq5uNbfneOln6V3M+Pb5crZrXE/x//qhnH+32svO3eXtdfTKqBI3FvcHfNswEIgn8Nd0143gtqxLIUK8KpV1HeBkOzrejuGNh5emXCJKc6JsIiZ+en8GP0bhdLrn4+kgel5ek3G15dzeOnvJ/6bCNdCrPvsWykicVKiQIp7ZStpSm8gqvqPNa2H3GhrqR/KH91u5f2MnncCdkuRNI7uwU1EsXXR2kisibTlN4ZS44cgiL2+NR1DtaneB973FexyMvow9FsgTnuYu+BBsOX3I340WeUYNx2AE0SihTeSV3yMe5y+t+vj5BXOGe1K9dyxty4qwkK3m45AFUDnseGXGu/p4n3NE6DZl0gsFZ8ODwROBxenfMdVtOLeY0OFk19cd4NhjMNy8igFFoDBaHJxABSy4KjcHi8AQiUNcwHV7mqnbbb7/xSIWXK1T7XtmYjZ/0S2TWnbhufq/M2seZzNhwMSmhFLf3nI2MvVxMHNz7y19Lg5d4xjJEuZCQUC2dl+364r7D5C5ZwhOfhIpLTUlTwpDTsba0BdKiHGmP+J1xySbIY1OUPiTClf4g3d/e7+Srl3tLDy17A75HeYcrzoIEiyxKU9Y8lPoIkO9DlT5IvZ6/enNv6ZEBktdrq4UR9hNhz3bbZlD16vXefhw/Xnd4Vjo3dub/Z38GNgIAAA==) format('woff2');}
h1.gtitle{font-family:'CairoBlack','TitleC',serif;font-weight:900;line-height:1.5;color:#c8932f;
background:linear-gradient(100deg,#f2c46b 0%,#fdf1d3 14%,#f2c46b 28%,#c8932f 44%,#f2c46b 60%,#fdf1d3 74%,#f2c46b 88%,#c8932f 100%);
background-size:240% 100%;background-position:0% 50%;
-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
-webkit-text-stroke:.35px rgba(242,196,107,.5);filter:drop-shadow(0 2px 8px rgba(200,147,47,.28));
animation:gshine 7s linear infinite}
[data-theme="light"] h1.gtitle{background:linear-gradient(100deg,#a87a1c 0%,#d9a83f 16%,#b8871f 30%,#8d6410 46%,#b8871f 62%,#d9a83f 78%,#a87a1c 90%,#8d6410 100%);
background-size:240% 100%;background-position:0% 50%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
-webkit-text-stroke:.4px rgba(109,76,9,.4);filter:drop-shadow(0 1px 4px rgba(109,76,9,.16))}
@keyframes gshine{0%{background-position:0% 50%}100%{background-position:240% 50%}}
.sfoot .fcols h5{font-family:'CairoBlack','TitleC',serif;font-weight:900;font-size:17px;line-height:1.7;margin:0 0 var(--s1);color:#c8932f;
background:linear-gradient(100deg,#f2c46b 0%,#fdf1d3 16%,#f2c46b 32%,#c8932f 48%,#f2c46b 64%,#fdf1d3 80%,#f2c46b 100%);
background-size:240% 100%;background-position:0% 50%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
animation:gshine 7s linear infinite}
[data-theme="light"] .sfoot .fcols h5{background:linear-gradient(100deg,#a87a1c 0%,#d9a83f 16%,#b8871f 30%,#8d6410 46%,#b8871f 62%,#d9a83f 78%,#a87a1c 90%,#8d6410 100%);
background-size:240% 100%;background-position:0% 50%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
@media(prefers-reduced-motion:reduce){.sfoot .fcols h5{animation:none}}
@media(prefers-reduced-motion:reduce){h1.gtitle{animation:none}}
.search #go{background:linear-gradient(100deg,#f2c46b 0%,#f7dc9e 18%,#f2c46b 34%,#e3b95f 50%,#f2c46b 66%,#f7dc9e 82%,#f2c46b 100%);
background-size:260% 100%;background-position:0% 50%;color:#241804;border-color:transparent;font-weight:800;
animation:gshinebtn 9s linear infinite}
[data-theme="light"] .search #go{background:linear-gradient(100deg,#c8952a 0%,#e2bd72 18%,#d9a83f 34%,#b8871f 50%,#d9a83f 66%,#e2bd72 82%,#c8952a 100%);
background-size:260% 100%;background-position:0% 50%;color:#2a1c00}
.search #go:hover{filter:brightness(1.04)}
@keyframes gshinebtn{0%{background-position:0% 50%}100%{background-position:260% 50%}}
@media(prefers-reduced-motion:reduce){.search #go{animation:none}}
'''.replace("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").replace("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")

FIT_JS = """<script>(function(){
function tw(h){var r=document.createRange();r.selectNodeContents(h);var b=r.getBoundingClientRect();return b.width;}
function fit(){
 var hs=document.querySelectorAll('h1.gtitle'),i,h,avail,base,lo,hi,mid,best,pad=4;
 for(i=0;i<hs.length;i++){
  h=hs[i];
  h.style.fontSize='';h.style.letterSpacing='';h.style.whiteSpace='';
  avail=Math.round(h.getBoundingClientRect().width);
  base=parseFloat(getComputedStyle(h).fontSize);
  if(!avail||!base||avail<80){continue;}
  h.style.whiteSpace='nowrap';
  if(tw(h)<=avail-pad){continue;}
  lo=16;hi=base;best=0;
  while(hi-lo>0.2){
   mid=(lo+hi)/2;h.style.fontSize=mid+'px';
   if(tw(h)<=avail-pad){best=mid;lo=mid;}else{hi=mid;}
  }
  if(best){h.style.fontSize=(best-0.1).toFixed(1)+'px';continue;}
  h.style.fontSize='16px';h.style.letterSpacing='-.3px';
  if(tw(h)>avail-pad){h.style.whiteSpace='';h.style.letterSpacing='';}
 }
}
function go(){try{fit();}catch(e){}}
if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',go);}else{go();}
if(document.fonts){
 if(document.fonts.load){try{document.fonts.load('900 24px CairoBlack').then(go).catch(go);}catch(e){}}
 if(document.fonts.ready){document.fonts.ready.then(go).catch(go);}
}
window.addEventListener('load',go);
setTimeout(go,250);setTimeout(go,900);setTimeout(go,2200);
var t;window.addEventListener('resize',function(){clearTimeout(t);t=setTimeout(go,120);});
window.addEventListener('orientationchange',function(){setTimeout(go,300);});
document.addEventListener('visibilitychange',function(){if(!document.hidden){go();}});
})();</script>"""

CSS = """
:root{
--fs-sm:13px;--fs-base:15px;--fs-lead:17px;--fs-h2:21px;--fs-h1:clamp(26px,3.4vw,34px);
--s1:8px;--s2:16px;--s3:24px;--s4:32px;--s5:48px;
--r-sm:10px;--r:14px;--r-lg:20px;--max:1040px;
--bg:#050a18;--bg-glow:#102455;--panel:#0b1330;--panel2:#0f1a3d;--line:#1b2a57;--line2:#24376a;--ink:#e8eefc;--mut:#8b9bc4;--acc:#3b82f6;--acc2:#60a5fa;--gold:#60a5fa;
--ok-ink:#34d399;--ok-bd:rgba(52,211,153,.4);--ok-bg:rgba(52,211,153,.08);--warn-ink:#fbbf24;--warn-bd:rgba(251,191,36,.35);--warn-bg:rgba(251,191,36,.08);
--bad-ink:#f87171;--bad-bd:rgba(248,113,113,.4);--bad-bg:rgba(248,113,113,.08);--gray-ink:#94a3b8;--gray-bd:rgba(148,163,184,.35);--gray-bg:rgba(148,163,184,.08);
--kind-ink:#60a5fa;--kind-bd:rgba(96,165,250,.35);--kind-bg:rgba(96,165,250,.08);--spec-ink:#f2c46b;--spec-bd:rgba(242,196,107,.3);--spec-bg:rgba(242,196,107,.07);
--hero1:#0d1a42;--hero2:#0a1330;--tel-ink:#dbe7ff;--body-ink:#cfd9f2;--foot:#5d6d99;--foot-a:#7d8db8;--primary-ink:#04231a;--shadow:0 20px 50px -30px rgba(59,130,246,.6)}
[data-theme="light"]{--bg:#eef2f8;--bg-glow:#dbe6f7;--panel:#ffffff;--panel2:#f1f5fb;--line:#d3dcec;--line2:#c0cde2;--ink:#0b1730;--mut:#4a5a78;--acc:#1d6fe0;--acc2:#1558b8;--gold:#1558b8;
--ok-ink:#0b6b47;--ok-bd:#b7e0cc;--ok-bg:#e9f7f0;--warn-ink:#8a5a06;--warn-bd:#efdca6;--warn-bg:#fdf6e3;--bad-ink:#b42318;--bad-bd:#f2c0ba;--bad-bg:#fdecea;
--gray-ink:#475467;--gray-bd:#d5dde9;--gray-bg:#f2f5f9;--kind-ink:#0a6b60;--kind-bd:#bfe0db;--kind-bg:#e9f5f3;--spec-ink:#8a5a06;--spec-bd:#e6d3a4;--spec-bg:#fbf5e6;
--hero1:#ffffff;--hero2:#f1f6fc;--tel-ink:#0d1526;--body-ink:#26364e;--foot:#5a6a85;--foot-a:#3f5d7a;--primary-ink:#ffffff;--shadow:0 18px 40px -30px rgba(15,42,90,.35)}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;color:var(--ink);font-family:"Segoe UI","Noto Sans Arabic",Tahoma,Arial,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;font-size:var(--fs-base);line-height:1.8;
background:radial-gradient(1100px 520px at 50% -240px,var(--bg-glow) 0,transparent 62%),var(--bg);color-scheme:dark}
[data-theme="light"] body{color-scheme:light}
a{color:var(--acc2);text-decoration:none}
a:hover{text-decoration:underline}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:var(--r-sm)}
.wrap{max-width:var(--max);margin:0 auto;padding:0 var(--s2) var(--s5)}
h1{font-family:'TitleC',serif;font-size:var(--fs-h1);line-height:1.45;margin:var(--s1) 0 var(--s2);font-weight:400}
h2{font-size:var(--fs-h2);line-height:1.5;margin:0 0 var(--s2);padding-right:12px;border-right:4px solid var(--gold);font-weight:700}
h3{font-size:var(--fs-lead);margin:var(--s3) 0 var(--s2);font-weight:700}
p{margin:0 0 var(--s2)}
.ico{width:16px;height:16px;flex:none;stroke-width:1.8}
header.top{padding:var(--s2) 0 var(--s1)}
.nav{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);padding:8px 12px;border-radius:16px;background:var(--panel);border:1px solid var(--line);flex-wrap:wrap}
.links{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.links a,.links button{display:inline-flex;align-items:center;gap:7px;border:0;background:none;color:var(--mut);font:inherit;font-size:var(--fs-base);padding:9px 14px;border-radius:12px;cursor:pointer}
.links a:hover,.links button:hover{color:var(--ink);background:var(--panel2);text-decoration:none}
.links a.on{color:var(--acc2)}
.brand{display:flex;align-items:center;gap:var(--s1);flex:1 1 auto;min-width:0;margin:-8px -8px -8px 0;padding:8px;border-radius:14px;cursor:pointer;text-decoration:none;transition:background .16s ease,color .16s ease;font-family:'TajawalC',"Segoe UI","Noto Sans Arabic",Tahoma,Arial,sans-serif;font-weight:800;font-size:var(--fs-lead);color:var(--ink)}
.brand:focus-visible{background:var(--panel2);text-decoration:none;outline:2px solid var(--acc2);outline-offset:2px}
.brand span{text-decoration:none}
@media(hover:hover){.brand:hover{background:var(--panel2);text-decoration:none}
.brand:hover span{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px;text-decoration-color:var(--line2)}}
.brand img{width:36px;height:36px;border-radius:var(--r-sm)}
.brand span small{display:block;font-weight:400;font-size:var(--fs-sm);color:var(--mut);line-height:1.4}
.themebtn .sun{display:none}.themebtn .moon{display:block}
[data-theme="light"] .themebtn .sun{display:block}[data-theme="light"] .themebtn .moon{display:none}
.back{display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-sm);color:var(--mut);border:1px solid var(--line2);background:var(--panel);border-radius:999px;padding:5px 14px;margin:var(--s2) 0 0}
.back:hover{color:var(--acc);border-color:var(--acc);text-decoration:none}
nav.crumb{font-size:var(--fs-sm);color:var(--mut);margin:var(--s2) 0 var(--s1)}
nav.crumb a{color:var(--mut)}
nav.crumb a:hover{color:var(--acc)}
nav.crumb .sep{margin:0 6px;opacity:.6}
.lead{font-size:var(--fs-lead);color:var(--mut);margin:0 0 var(--s2);max-width:780px;line-height:1.75}
.lead.tight{margin:var(--s1) 0 0;font-size:var(--fs-base)}
.hero{background:linear-gradient(180deg,var(--hero1),var(--hero2));border:1px solid var(--line2);border-radius:var(--r-lg);padding:var(--s4) var(--s3);margin:var(--s2) 0 0;box-shadow:var(--shadow)}
.hero h1{margin:0 0 var(--s1)}

.hero p{margin:0 0 var(--s2);color:var(--mut);font-size:var(--fs-lead);max-width:720px}
.search{display:flex;gap:var(--s1);background:var(--panel2);border:1px solid var(--line2);border-radius:var(--r);padding:6px;align-items:center}
.search input{flex:1;background:none;border:0;outline:none;color:var(--ink);font:inherit;font-size:var(--fs-lead);padding:12px 14px;min-width:0}
.search input::placeholder{color:var(--mut);opacity:.85}
#res{margin:var(--s2) 0 0}
.ritem{display:flex;justify-content:space-between;gap:var(--s2);align-items:baseline;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 14px;margin:6px 0;color:var(--ink);font-size:var(--fs-base)}
.ritem:hover{text-decoration:none;border-color:var(--acc)}
.ritem small{color:var(--mut);font-size:var(--fs-sm)}
.band{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--s3);margin:var(--s3) 0 0}
.band.alt{background:var(--panel2)}
.band > h2{margin-top:0}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2);margin:0}
.rows{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:0 var(--s2)}
.rows li a{display:flex;justify-content:space-between;gap:var(--s1);align-items:center;padding:11px 2px;border-bottom:1px solid var(--line);color:var(--ink);font-size:var(--fs-base)}
.rows li a:hover{color:var(--acc);text-decoration:none}
.rows li a span{color:var(--gold);font-size:var(--fs-sm);font-variant-numeric:tabular-nums}
.specgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2)}
.cat{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:12px;padding:8px;background:var(--panel2);color:var(--ink)}
.cat:hover{border-color:var(--acc2);text-decoration:none}
.cat:hover .cn{color:var(--acc2)}
.ci{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#fff;background:var(--g);flex:none}
.ci svg{width:20px;height:20px;stroke-width:1.6}
.cn{flex:1;font-size:15px;line-height:1.5}
.cc{font-size:12px;color:var(--mut)}
.sico{width:38px;height:38px;flex:none;border-radius:var(--r-sm);display:grid;place-items:center;background:var(--panel);border:1px solid var(--line);color:var(--acc)}
.sico svg{width:20px;height:20px}
.govstrip{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2)}
.govstrip a{display:block;background:var(--panel2);border:1px solid var(--line);border-radius:var(--r);padding:var(--s2);color:var(--ink)}
.govstrip a:hover{border-color:var(--gold);text-decoration:none}
.govstrip b{display:block;font-size:var(--fs-lead);margin-bottom:2px}
.govstrip small{color:var(--mut);font-size:var(--fs-sm)}
.card{display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:var(--s2);height:100%}
.card:target{border-color:var(--gold)}
.card h4{margin:0 0 var(--s1);font-size:var(--fs-lead);line-height:1.5;font-weight:700}
.card h4 a{color:var(--ink)}
.card h4 a:hover{color:var(--acc);text-decoration:none}
.badges{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 var(--s1)}
.badge{font-size:var(--fs-sm);border-radius:999px;padding:2px 10px;border:1px solid;line-height:1.7;white-space:nowrap}
.badge.ok{color:var(--ok-ink);border-color:var(--ok-bd);background:var(--ok-bg)}
.badge.warn{color:var(--warn-ink);border-color:var(--warn-bd);background:var(--warn-bg)}
.badge.bad{color:var(--bad-ink);border-color:var(--bad-bd);background:var(--bad-bg)}
.badge.gray{color:var(--gray-ink);border-color:var(--gray-bd);background:var(--gray-bg)}
.badge.kind{color:var(--kind-ink);border-color:var(--kind-bd);background:var(--kind-bg)}
.badge.spec{color:var(--spec-ink);border-color:var(--spec-bd);background:var(--spec-bg)}
.row{margin:0 0 6px;font-size:var(--fs-base);color:var(--body-ink)}
.row .lbl{color:var(--mut);font-size:var(--fs-sm);display:block;line-height:1.6}
.tel{display:inline-flex;align-items:center;gap:6px;background:var(--panel2);border:1px solid var(--line2);border-radius:var(--r-sm);padding:3px 10px;margin:0 0 5px 6px;font-size:var(--fs-base);color:var(--tel-ink);direction:ltr;font-variant-numeric:tabular-nums}
.tel:hover{border-color:var(--acc);color:var(--acc);text-decoration:none}
.nophone{color:var(--mut);font-size:var(--fs-base)}
.note{font-size:var(--fs-sm);color:var(--mut);margin:var(--s2) 0 0;line-height:1.7}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2);margin:0}
.btn,.cta{display:inline-flex;align-items:center;gap:var(--s1);background:var(--acc);color:#fff;font:inherit;font-size:var(--fs-base);font-weight:700;border:1px solid transparent;border-radius:999px;padding:10px 20px;cursor:pointer;line-height:1.5}
.btn:hover,.cta:hover{filter:brightness(1.08);text-decoration:none}
.btn.ghost,.cta.ghost{background:var(--panel2);border-color:var(--line2);color:var(--ink)}
.btn.ghost:hover,.cta.ghost:hover{border-color:var(--acc);color:var(--acc);filter:none}
.cta{margin:var(--s2) 0 0}
.kv{display:grid;grid-template-columns:140px 1fr;gap:6px var(--s2);background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:var(--s2) var(--s3);margin:var(--s2) 0 0}
.kv dt{color:var(--mut);font-size:var(--fs-sm);margin:0;line-height:1.9}
.kv dd{margin:0;font-size:var(--fs-base);color:var(--ink);line-height:1.9}
.legend{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:var(--s2) var(--s3);margin:var(--s2) 0 0}
.legend b{color:var(--ink);font-size:var(--fs-base)}
.legend ul{margin:var(--s1) 0 0;padding:0 18px 0 0;color:var(--mut);font-size:var(--fs-sm)}
.legend li{margin:5px 0;line-height:1.9}
.legend p{color:var(--body-ink);font-size:var(--fs-sm)}
.jump{display:flex;flex-wrap:wrap;gap:var(--s1);margin:0}
.jump a{background:var(--panel2);border:1px solid var(--line2);border-radius:999px;padding:5px 13px;font-size:var(--fs-sm);color:var(--ink)}
.jump a:hover{border-color:var(--acc);color:var(--acc);text-decoration:none}
.cnt{color:var(--mut);font-weight:400;font-size:var(--fs-sm)}
.dhead{background:linear-gradient(180deg,var(--hero1),var(--hero2));border:1px solid var(--line2);border-radius:var(--r-lg);padding:var(--s3);margin:var(--s2) 0 0;box-shadow:var(--shadow)}
.dhead h1{margin:0 0 var(--s1)}
.acts{display:flex;flex-wrap:wrap;gap:var(--s1);margin:var(--s2) 0 0}
.dlcard{display:flex;gap:var(--s2);align-items:center;justify-content:space-between;flex-wrap:wrap;background:linear-gradient(135deg,var(--hero1),var(--hero2));border:1px solid var(--line2);border-radius:var(--r-lg);padding:var(--s3);margin:var(--s3) 0 0}
.svcgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2)}
.svccard{display:flex;flex-direction:column;align-items:flex-start;text-align:right;gap:var(--s1);background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:var(--s3);height:100%}
.svccard b{font-size:var(--fs-lead);line-height:1.5}
.svccard p{margin:0 0 var(--s2);color:var(--mut);font-size:var(--fs-sm);line-height:1.8;flex:1}
.svccard .btn{align-self:flex-start;margin:auto 0 0}
.dlacts{display:flex;align-items:center;gap:var(--s2);flex-wrap:wrap}
.tlink{font-size:var(--fs-sm);color:var(--acc2)}
.dlcard b{display:block;font-size:var(--fs-lead)}
.dlcard small{color:var(--mut);font-size:var(--fs-sm)}
.dlcard .btn{margin:0}
.sfoot{margin:var(--s5) auto 0;color:var(--foot);font-size:var(--fs-sm);line-height:1.9;max-width:var(--max)}
.sfoot a{color:var(--foot-a)}
.sfoot .frule{height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,#c8932f 14%,#f0c877 50%,#c8932f 86%,transparent);opacity:.95;margin:0 0 var(--s4)}
.sfoot .fbrand{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px}
.sfoot .fmono{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:linear-gradient(135deg,#2563eb,#7c3aed);color:#fff;font-weight:700;font-size:17px;box-shadow:0 0 0 3px rgba(37,99,235,.16);margin:0 0 var(--s1)}
.sfoot .fwho small{display:block;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--foot)}
.sfoot .fwho b{display:block;font-size:16px;color:var(--ink);letter-spacing:.2px;line-height:1.7}
.sfoot .fname{display:flex;align-items:center;justify-content:center;gap:10px;margin:var(--s2) 0 2px}
.sfoot .fbname{font-family:'TitleC',serif;font-weight:400;font-size:clamp(25px,7vw,34px);line-height:1.4;letter-spacing:.5px;color:#c8932f;background:linear-gradient(180deg,#fdf1d3 0%,#f2c46b 48%,#c8932f 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
[data-theme="light"] .sfoot .fbname{background:linear-gradient(180deg,#b8871f 0%,#8d6410 55%,#6d4c09 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.sfoot .ftag{margin:0;font-size:var(--fs-sm);color:var(--foot)}
.sfoot .fsep{display:flex;align-items:center;gap:10px;margin:var(--s3) 0}
.sfoot .fd{width:7px;height:7px;background:linear-gradient(135deg,#f0c877,#c8932f);transform:rotate(45deg);border-radius:1px;flex:none;display:block}
.sfoot .fsep::before,.sfoot .fsep::after{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,var(--line2),transparent)}
.sfoot .fvc{display:flex;align-items:center;justify-content:center;gap:8px;width:max-content;max-width:100%;margin:0 auto;padding:7px 14px;border:1px solid var(--line2);border-radius:999px;background:var(--panel2);color:var(--mut);font-size:13px}
.sfoot .fvc[hidden]{display:none}
.sfoot .fvc b{color:var(--ink)}
.sfoot .fcols{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s3);margin:0 auto;max-width:760px;text-align:start}
.sfoot h5{margin:0 0 var(--s1);font-size:var(--fs-sm);color:var(--ink);font-weight:700}
.sfoot .fcols a{display:block;padding:3px 0;font-size:var(--fs-sm)}
.sfoot .fcols a.fic{display:inline-flex;align-items:center;gap:6px}
.sfoot .fcols a.fic svg{flex:none;opacity:.9}
.sfoot .fcols a.fic .ficon{flex:none;width:15px;height:15px;border-radius:4px;display:block}
.sfoot .legal{border:1px solid var(--line);border-radius:var(--r);background:var(--panel);padding:var(--s3);margin:0}
.sfoot .legal p{font-size:var(--fs-sm);line-height:1.8;margin:0 0 var(--s1)}
.sfoot .legal p:last-child{margin:0}
.sfoot .fkh{margin:var(--s2) 0 0;font-family:'AmiriFooter',serif;font-size:clamp(11px,3.6vw,14px);line-height:1.9;color:var(--foot);text-align:center}
.sfoot .copyright{margin:var(--s1) 0 0;font-size:var(--fs-sm);color:var(--foot);text-align:center}
.sfoot .copyright div{margin:2px 0}
[data-theme="light"] .sfoot .frule{background:linear-gradient(90deg,transparent,#b8871f 14%,#d9a83f 50%,#b8871f 86%,transparent)}
[data-theme="light"] .sfoot .fd{background:linear-gradient(135deg,#c8952a,#8d6410)}
[data-theme="dark"] .sfoot .legal p{color:#9fb2d6}
[data-theme="dark"] .sfoot .copyright{color:#8ea0c6}

.form{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--s3);max-width:680px;margin:var(--s2) 0 0}
.form label{display:block;margin:0 0 var(--s2);font-size:var(--fs-base);color:var(--body-ink)}
.form label span{color:var(--bad-ink)}
.form input,.form textarea{display:block;width:100%;margin-top:6px;background:var(--panel2);border:1px solid var(--line2);border-radius:var(--r-sm);padding:11px 13px;color:var(--ink);font:inherit;font-size:var(--fs-base);outline:none}
.form input::placeholder,.form textarea::placeholder{color:var(--mut);opacity:.8}
.form input:focus,.form textarea:focus{border-color:var(--acc);box-shadow:0 0 0 3px rgba(59,130,246,.18)}
.okbox{margin:var(--s2) 0 0;background:var(--ok-bg);border:1px solid var(--ok-bd);border-radius:var(--r);padding:var(--s2);font-size:var(--fs-base);color:var(--ok-ink)}
.okbox p{margin:4px 0;color:var(--body-ink);font-size:var(--fs-sm)}
.okbox ul{margin:var(--s1) 0 0;padding:0 18px 0 0;color:var(--body-ink);font-size:var(--fs-sm)}
@media(max-width:1023px){.cards,.rows,.grid,.govstrip,.specgrid,.svcgrid{grid-template-columns:repeat(2,1fr)}
.svcgrid>:last-child:nth-child(odd),.govstrip>:last-child:nth-child(odd){grid-column:1 / -1}}
@media(min-width:640px){.sfoot .legal{max-width:72ch;margin-inline:auto}}
@media(max-width:639px){.sfoot .fcols{grid-template-columns:1fr 1fr;gap:var(--s3) var(--s4)}
.sfoot .fcols>div:last-child{grid-column:1/-1;text-align:center;margin-top:var(--s1);padding-top:var(--s3);border-top:1px solid var(--line2);display:grid;grid-template-columns:repeat(2,auto);justify-content:center;column-gap:28px}
.sfoot .fcols>div:last-child h5{grid-column:1/-1}
.sfoot .fmono{width:48px;height:48px;font-size:15px}
.sfoot .legal{padding:var(--s2)}
.wrap{padding:0 var(--s2) var(--s4)}
.cards,.rows,.grid,.govstrip,.specgrid,.svcgrid{grid-template-columns:1fr}
.hero{padding:var(--s3) var(--s2)}
.band{padding:var(--s2)}
.kv{grid-template-columns:1fr;gap:0;padding:var(--s2)}
.kv dt{margin-top:var(--s1)}
.search{flex-wrap:nowrap}
.search input{font-size:var(--fs-base)}
.search button,.search .btn{padding:11px 16px}
.topnav{gap:6px}
.topnav a,.themebtn{padding:5px 11px}
}
"""

FB = "https://www.facebook.com/Alaa.AbOshOsha12"

def fburl(u):
    """ينضّف لينكات فيسبوك اللي البيانات بقت بتحط اسمها جوه اللينك، وبيرمّي أي زوائد."""
    if not u:
        return u
    u = str(u).strip()
    m = re.match(r"^(https?://(?:[a-z0-9-]+\.)?facebook\.com/(?:profile\.php\?id=\d+|[A-Za-z0-9_.\-]+/?)(?:[?&](?:mibextid|rdid|share_url)=[A-Za-z0-9_\-%]+)?)", u, re.I)
    if m:
        return m.group(1)
    if u.lower().startswith("facebook.com/"):
        u = "https://www." + u
    return urllib.parse.quote(u, safe=":/?#[]@!$&'()*+,;=%~")
GOV_SLUG = {"قنا": "qena", "سوهاج": "sohag", "أسيوط": "asyout"}


def header():
    return (f'<header class="top"><div class="nav">'
            f'<a class="brand" href="/" title="موسوعة المعرفة — الرئيسية"><img src="/assets/1-appicon192.png" alt="موسوعة المعرفة"><span>موسوعة المعرفة<small>دليل الأطباء والمراكز الطبية</small></span></a>'
            f'<div class="links"><a href="{url()}">الدليل</a><a href="/doctors-app/">التطبيق</a>'
            f'<a href="{FB}" rel="noopener" target="_blank">فيسبوك</a>'
            f'<button type="button" class="themebtn" id="themebtn" aria-label="تبديل الوضع الليلي والنهاري">'
            f'<svg class="ico moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>'
            f'<svg class="ico sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'
            f'<span>الوضع</span></button></div></div></header>')

COUNTER_JS = """<script>(function(){var v=document.getElementById('fvc'),n=document.getElementById('fvcn');if(!v||!n)return;fetch("https://alaa-maarif.goatcounter.com/counter/TOTAL.json").then(function(r){return r.ok?r.json():Promise.reject();}).then(function(j){var x=parseInt(String(j.count).replace(/[^0-9]/g,""),10);if(isNaN(x))return;n.textContent=x.toLocaleString("ar-EG");v.hidden=false;}).catch(function(){});})();</script>"""


def footer(updated):
    return f"""<footer class="sfoot">
<div class="frule"></div>
<div class="fbrand">
<span class="fmono">AA</span>
<div class="fwho"><small>Curated &amp; created by</small><b dir="ltr">Alaa Aboshosha</b></div>
<div class="fname"><b class="fbname">موسوعة المعرفة</b></div>
<p class="ftag">شروحات تقنية وحماية بالعربي</p>
</div>
<div class="fsep" aria-hidden="true"><i class="fd"></i></div>
<div class="fvc" id="fvc" hidden aria-label="عدد الزوار"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg><span>عدد الزوار</span><b id="fvcn"></b></div>
<div class="fsep" aria-hidden="true"><i class="fd"></i></div>
<div class="fcols">
<div><h5>الدليل</h5><a href="{url()}">الرئيسية</a><a href="{url("g/qena/")}">قنا</a><a href="{url("g/sohag/")}">سوهاج</a><a href="{url("g/asyout/")}">أسيوط</a></div>
<div><h5>الصفحات</h5><a href="{url("register.html")}">سجل عيادتك</a><a href="{url("free-check.html")}">طلب كشف مجاني</a><a href="{url("insurance.html")}">حجز التأمين الصحي</a><a href="/doctors-app/">تطبيق دليل الأطباء</a></div>
<div><h5>تواصل معانا</h5><a class="fic" href="{FB}" rel="noopener" target="_blank"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>فيسبوك</a><a class="fic" href="{url("privacy.html")}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5.5c0 4.2-2.9 7.7-7 9.5-4.1-1.8-7-5.3-7-9.5V6z"/><path d="M9 12l2 2 4-4"/></svg>سياسة الخصوصية</a><a class="fic" href="{url("terms.html")}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>شروط الاستخدام</a><a class="fic" href="/"><img class="ficon" src="/assets/1-appicon192.png" alt="" width="15" height="15">موسوعة المعرفة</a></div>
</div>
<div class="fsep" aria-hidden="true"><i class="fd"></i></div>
<div class="legal">
<p>البيانات متجمّعة من مصادر عامة منشورة، وآخر تحديث لها: {pretty_date(updated)}. الأرقام اللي جنبها «متأكد من أكتر من مصدر» اتطابقت من أكتر من مصدر، وغيرها مكتوب جنبه حالته. المواعيد والأرقام ممكن تتغير؛ كلم المكان قبل ما تروح.</p>
<p>الصفحة دليل معلومات للوصول للعنوان والرقم، ومش بديل عن استشارة طبيب. لو لقيت معلومة غلط، ابعتلنا تصحيح.</p>
</div>
<p class="fkh">أُنشئ هذا الموقع لنفع الناس، دون إعلانات ودون مقابل.</p>
<div class="copyright"><div>إعداد وتطوير: مهندس علاء أبوشوشة</div><div>© 2027 موسوعة المعرفة — دليل الأطباء</div></div>
</footer>""" + COUNTER_JS


def page(title, desc, canonical, body, jsonld, extra_head="", variant=""):
    ld = "".join(f'<script type="application/ld+json">{json.dumps(j, ensure_ascii=False)}</script>' for j in jsonld)
    robots = "noindex,follow" if NOINDEX else "index,follow"
    return f"""<!doctype html>
<html lang="ar" dir="rtl"{(" class=" + variant + "") if variant else ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{canonical}">
<link rel="icon" href="/assets/1-appicon192.png">
<link rel="stylesheet" href="/assets/1-site-font.css">
<link rel="stylesheet" href="/assets/2-footer-font.css">
<link rel="stylesheet" href="/assets/sitefooter.css">
<link rel="stylesheet" href="{URL_PREFIX}/assets/site-identity.css">
<meta property="og:type" content="website"><meta property="og:locale" content="ar_EG"><meta property="og:site_name" content="موسوعة المعرفة">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{canonical}">
<meta property="og:image" content="{BASE}/assets/2-appicon512.png">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#050a18">
{ld}{extra_head}
<script>(function(){{try{{var t=new URLSearchParams(location.search).get('theme');if(t!=='light'&&t!=='dark'){{t=localStorage.getItem('dalil.theme');}}if(!t){{t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';}}document.documentElement.setAttribute('data-theme',t);}}catch(e){{document.documentElement.setAttribute('data-theme','dark');}}}})();</script>
<style>{CSS}</style><style>{TITLE_CSS}</style>{FIT_JS}
</head>
<body>
<div class="wrap">
{body}
</div>
<script>(function(){{var b=document.getElementById('themebtn');if(!b)return;b.addEventListener('click',function(){{var d=document.documentElement,n=d.getAttribute('data-theme')==='light'?'dark':'light';d.setAttribute('data-theme',n);try{{localStorage.setItem('dalil.theme',n);}}catch(e){{}}}});}})();</script>
</body>
</html>
"""


# ---------- كارت دكتور (في صفحات التخصص) ----------
def doctor_card(e, has_page):
    name = e["name"]
    h = (f'<h4><a href="{url("d/" + str(e["id"]) + "/")}">{esc(name)}</a></h4>' if has_page
         else f"<h4>{esc(name)}</h4>")
    bs = [badge(KIND_LABEL.get(e.get("kind"), e.get("kind") or ""), "kind"), ps_badge(e.get("phone_status"))]
    rows = []
    for c in e.get("clinics") or []:
        if c.get("address"):
            rows.append(f'<div class="row"><span class="lbl">العنوان</span>{esc(c["address"])}</div>')
        tels = []
        for p in c.get("phones") or []:
            num = p.get("number")
            if not num:
                continue
            if p.get("callable"):
                lbl, cls = PHONE_STATUS.get(p.get("status"), ("", "gray"))
                show = lbl if p.get("status") != e.get("phone_status") else ""
                tels.append(f'<a class="tel" href="tel:{esc(digits(num))}" dir="ltr">{esc(num)}</a>' + (badge(show, cls) if show else ""))
            else:
                tels.append(f'<span class="nophone" dir="ltr">{esc(num)}</span>')
        if tels:
            rows.append('<div class="row"><span class="lbl">الأرقام</span>' + " ".join(tels) + "</div>")
        if c.get("hours"):
            rows.append(f'<div class="row"><span class="lbl">المواعيد</span>{esc(c["hours"])}</div>')
    if not any((c.get("phones") for c in e.get("clinics") or [])):
        rows.append('<div class="row nophone">مفيش رقم مسجل للمكان ده في الدليل.</div>')
    if e.get("rating"):
        rows.append(f'<div class="row"><span class="lbl">التقييم (منقول من المصدر)</span>{esc(e["rating"])}</div>')
    if e.get("facebook"):
        rows.append(f'<div class="row"><span class="lbl">فيسبوك</span><a href="{esc(fburl(e["facebook"]))}" rel="nofollow noopener" target="_blank">صفحة فيسبوك</a></div>')
    more = (f'<div class="row"><a class="cta ghost" href="{url("d/" + str(e["id"]) + "/")}">التفاصيل ←</a></div>' if has_page else "")
    return f'<article class="card" id="e{e["id"]}">{h}<div class="badges">{"".join(bs)}</div>{"".join(rows)}{more}</article>'


# ---------- صفحة تخصص ----------
def render_specialty(data, spec, gm, has_page, gov_order):
    slug, h1 = SPECIALTIES[spec]
    entries = [e for e in data["entries"] if spec in (e.get("specialties") or [])]
    if not entries:
        return None
    n_doc = sum(1 for e in entries if e.get("kind") == "doctor")
    n_cen = len(entries) - n_doc
    n_conf = sum(1 for e in entries if e.get("phone_status") == "confirmed")
    cities = sorted({e["city"] for e in entries}, key=lambda c: (-sum(1 for e in entries if e["city"] == c), c))
    govs = {}
    for e in entries:
        govs.setdefault(gm.get(e["city"], ""), {}).setdefault(e["city"], []).append(e)
    used_govs = [g for g in gov_order if g in govs]
    title = f"{h1} في {' و'.join(used_govs)} — دليل موسوعة المعرفة الطبي"
    desc = (f"{h1} في {' و'.join(used_govs)}: {len(entries)} طبيب ومركز بعناوينهم وأرقامهم ومواعيد العمل لما تكون متاحة، "
            f"وحالة كل رقم ومصدره.")
    canonical = url(f"t/{slug}/")
    parts = [f'<a class="back" href="{url()}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6l6 6-6 6"/></svg>الرئيسية</a>',
             f'<nav class="crumb"><a href="{url()}">الدليل</a><span class="sep">›</span><span>{esc(h1)}</span></nav>',
             f'<h1 class="gtitle">{esc(h1)} في {esc(" و".join(used_govs))}</h1>',
             f'<p class="lead">{len(entries)} طبيب ومركز في {len(cities)} مدينة، مرتبين بالمحافظة والمدينة. كل واحد جنبه عنوانه وأرقامه ومواعيده لو موجودة، وحالة كل رقم ومصدره.</p>',
             '<div class="stats">' +
             f'<div class="stat"><b>{n_doc}</b><small>طبيب</small></div>'
             f'<div class="stat"><b>{n_cen}</b><small>مركز وعيادة</small></div>'
             f'<div class="stat"><b>{len(cities)}</b><small>مدينة</small></div>'
             f'<div class="stat"><b>{n_conf}</b><small>رقم متأكد من أكتر من مصدر</small></div></div>']
    if INTRO.get(spec):
        parts.append('<div><h2>عن التخصص</h2>' + "".join(f"<p>{esc(p)}</p>" for p in INTRO[spec]) + '</div>')
    parts.append('<div class="legend"><b>إزاي تقرا الأرقام</b><ul>'
                 + "".join(f'<li>{badge(lbl, cls)} — {txt}</li>' for lbl, cls, txt in [
                     ("متأكد من أكتر من مصدر", "ok", "الرقم اتطابق من أكتر من مصدر."),
                     ("مصدر واحد", "warn", "الرقم مذكور في مصدر واحد بس."),
                     ("لسه ما اتأكدش", "gray", "الرقم موجود بس لسه ما اتأكدش."),
                     ("مفيش رقم مسجل", "gray", "المكان موجود في الدليل بس من غير رقم."),
                     ("أرقام متعارضة", "bad", "أكتر من مصدر ذكروا أرقام مختلفة.")])
                 + '</ul><p class="note">حالة الطبيب اللي جنب اسمه بتلخّص حالته في الدليل، وكل رقم جنبه حالة الرقم نفسه زي ما هي في البيانات.</p></div>')
    parts.append('<h2>الوصول السريع</h2><div class="jump">' + "".join(
        f'<a href="#c{esc(c)}">{esc(c)} ({sum(1 for e in entries if e["city"] == c)})</a>' for c in cities) + '</div>')
    for g in used_govs:
        parts.append(f'<h2>{esc(g)}</h2>')
        for city in sorted(govs[g], key=lambda c: (-len(govs[g][c]), c)):
            items = sorted(govs[g][city], key=lambda e: e["name"])
            parts.append(f'<h3 id="c{esc(city)}">{esc(city)} <span class="cnt">({len(items)})</span></h3>')
            parts.append('<div class="cards">' + "".join(doctor_card(e, e["id"] in has_page) for e in items) + '</div>')
    jsonld = [
        {"@context": "https://schema.org", "@type": "CollectionPage", "name": f"{h1} في {' و'.join(used_govs)}",
         "description": desc, "url": canonical, "inLanguage": "ar",
         "isPartOf": {"@type": "WebSite", "name": "موسوعة المعرفة", "url": BASE + "/"},
         "about": {"@type": "MedicalSpecialty", "name": spec},
         "mainEntity": {"@type": "ItemList", "numberOfItems": len(entries)}},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "الدليل", "item": url()},
            {"@type": "ListItem", "position": 2, "name": h1, "item": canonical}]},
    ]
    out = os.path.join(OUT, "t", slug)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(
        page(title, desc, canonical, header() + "\n".join(parts) + footer(data["updated"]), jsonld))
    return len(entries)


# ---------- صفحة دكتور ----------
MED_SPEC = {"أسنان": "Dentistry", "نساء وتوليد": "Obstetric", "باطنة": "InternalMedicine", "أطفال": "Pediatric",
            "عظام": "Orthopedic", "عيون": "Ophthalmologic", "جلدية": "Dermatology", "قلب": "Cardiovascular",
            "مخ وأعصاب": "Neurologic", "أنف وأذن وحنجرة": "Otolaryngologic", "مسالك بولية": "Urologic",
            "صدرية": "Pulmonary", "أشعة": "Radiography", "جهاز هضمي": "Gastroenterologic", "نفسية": "Psychiatric",
            "كلى": "Renal", "أورام": "Oncologic", "غدد صماء": "Endocrine", "روماتيزم": "Rheumatologic",
            "أمراض الدم": "Hematologic"}


def render_doctor(data, e, gm, same):
    spec = (e.get("specialties") or [None])[0]
    slug, h1 = SPECIALTIES.get(spec, (None, None))
    gov = gm.get(e["city"], "")
    name = e["name"]
    canonical = url(f"d/{e['id']}/")
    spec_url = url(f"t/{slug}/") if slug else None
    kind = KIND_LABEL.get(e.get("kind"), e.get("kind") or "")
    first_addr = next((c.get("address") for c in e.get("clinics") or [] if c.get("address")), None)
    title = f"{name} — {spec or ''} في {e['city']} | موسوعة المعرفة"
    desc = f"بيانات {name}: تخصص {spec or ''}، {e['city']}" + (f" · {first_addr}" if first_addr else "") + " — من دليل الأطباء في موسوعة المعرفة."
    phones = [p["number"] for c in e.get("clinics") or [] for p in (c.get("phones") or []) if p.get("number") and p.get("callable")]
    tel_href = f"tel:{digits(phones[0])}" if phones else None
    maps = "https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote_plus(
        (name + " " + e["city"] + " " + (first_addr or "")).strip())

    body = [f'<a class="back" href="{url()}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6l6 6-6 6"/></svg>الرئيسية</a>',
            f'<nav class="crumb"><a href="{url()}">الدليل</a><span class="sep">›</span>'
            + (f'<a href="{spec_url}">{esc(spec)}</a>' if spec_url else f"<span>{esc(spec or '')}</span>")
            + f'<span class="sep">›</span><span>{esc(name)}</span></nav>',
            '<div class="dhead">',
            f'<h1 class="gtitle">{esc(name)}</h1>',
            '<div class="badges">' + badge(kind, "kind") + badge(spec or "", "spec") + badge(e["city"], "spec") + ps_badge(e.get("phone_status")) + '</div>',
            (f'<p class="lead tight">تقييم منقول من المصدر: {esc(e["rating"])} — مش تقييم من الدليل.</p>' if e.get("rating") else ""),
            '<div class="acts">']
    if tel_href:
        body.append(f'<a class="btn primary" href="{tel_href}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/></svg>اتصل</a>')
    body.append(f'<a class="btn ghost" href="{maps}" rel="noopener" target="_blank"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>افتح في خرائط جوجل</a>')
    body.append('<button type="button" class="btn ghost" id="share"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg><span>مشاركة الصفحة</span></button></div></div>')

    for c in e.get("clinics") or []:
        rows = []
        if c.get("name"):
            rows.append(("العيادة", esc(c["name"])))
        if c.get("address"):
            rows.append(("العنوان", esc(c["address"])))
        tels = []
        for p in c.get("phones") or []:
            num = p.get("number")
            if not num:
                continue
            lbl, cls = PHONE_STATUS.get(p.get("status"), ("", "gray"))
            flags = [PHONE_FLAGS[f] for f in (p.get("flags") or []) if f in PHONE_FLAGS]
            extra = f' <small class="cnt">{esc(" · ".join(flags))}</small>' if flags else ""
            if p.get("callable"):
                tels.append(f'<a class="tel" href="tel:{esc(digits(num))}" dir="ltr">{esc(num)}</a> ' + (badge(lbl, cls) if lbl else "") + extra)
            else:
                tels.append(f'<span class="nophone" dir="ltr">{esc(num)}</span>' + extra)
        rows.append(("الأرقام", "<br>".join(tels) if tels else '<span class="nophone">مفيش رقم مسجل للمكان ده في الدليل.</span>'))
        if c.get("hours"):
            rows.append(("المواعيد", esc(c["hours"])))
        body.append('<dl class="kv">' + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in rows) + '</dl>')

    if e.get("hours_source_value") and e.get("hours_conflict"):
        body.append('<div class="legend"><b>مواعيد مذكورة في المصدر</b><p>'
                    + esc(e["hours_source_value"]) + '</p><p class="note">' + badge("متعارضة", "bad")
                    + ' المواعيد دي متعارضة مع مواعيد تانية في نفس المصدر، فاتأكد بالتليفون قبل ما تروح.'
                    + (f' <a href="{esc(e["hours_source_url"])}" rel="nofollow noopener" target="_blank">المصدر</a>' if e.get("hours_source_url") else "")
                    + '</p></div>')

    extra = [("المدينة", esc(e["city"]) + (f" — محافظة {esc(gov)}" if gov else ""))]
    if e.get("facebook"):
        extra.append(("فيسبوك", f'<a href="{esc(fburl(e["facebook"]))}" rel="nofollow noopener" target="_blank">صفحة فيسبوك</a>'))
    if e.get("source"):
        src = esc(e["source"])
        if e.get("source_url"):
            src = f'<a href="{esc(e["source_url"])}" rel="nofollow noopener" target="_blank">{src}</a>'
        extra.append(("المصدر", src))
    extra.append(("آخر تحديث للبيانات", pretty_date(data["updated"])))
    body.append('<dl class="kv">' + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in extra) + '</dl>')

    body.append('<div class="legend"><b>عن الأرقام</b><ul>'
                + "".join(f'<li>{badge(lbl, cls)} — {txt}</li>' for lbl, cls, txt in [
                    ("متأكد من أكتر من مصدر", "ok", "الرقم اتطابق من أكتر من مصدر."),
                    ("مصدر واحد", "warn", "الرقم مذكور في مصدر واحد بس."),
                    ("لسه ما اتأكدش", "gray", "الرقم موجود بس لسه ما اتأكدش.")])
                + '</ul><p class="note">حالة الطبيب اللي فوق بتلخّص حالته في الدليل، وكل رقم جنبه حالته لوحده زي ما هي في البيانات. الأرقام والعناوين منقولة من مصادر عامة وممكن تتغير. الصفحة مش بديل عن استشارة طبيب.</p></div>')

    if same:
        body.append(f'<h2>أطباء ومراكز {esc(spec)} تانيين</h2><div class="cards">')
        for o in same[:8]:
            body.append(doctor_card(o, True))
        body.append('</div>')
    if spec_url:
        body.append(f'<p><a class="cta" href="{spec_url}">كل {esc(h1)} في قنا وسوهاج وأسيوط ←</a></p>')

    entity = {"@context": "https://schema.org", "@type": "Physician" if e.get("kind") == "doctor" else "MedicalClinic",
              "name": name, "url": canonical, "inLanguage": "ar"}
    if spec in MED_SPEC:
        entity["medicalSpecialty"] = MED_SPEC[spec]
    if first_addr:
        entity["address"] = {"@type": "PostalAddress", "streetAddress": first_addr, "addressLocality": e["city"],
                             "addressRegion": gov, "addressCountry": "EG"}
    if phones:
        entity["telephone"] = e164(phones[0])
    if e.get("facebook"):
        entity["sameAs"] = [fburl(e["facebook"])]
    if e.get("source_url"):
        entity["isBasedOn"] = e["source_url"]
    crumb = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "الدليل", "item": url()}]}
    if spec_url:
        crumb["itemListElement"].append({"@type": "ListItem", "position": 2, "name": h1, "item": spec_url})
    crumb["itemListElement"].append({"@type": "ListItem", "position": len(crumb["itemListElement"]) + 1, "name": name, "item": canonical})

    share_js = """<script>
(function(){var b=document.getElementById('share');if(!b)return;b.addEventListener('click',function(){
 var t=document.title,u=location.href;
 if(navigator.share){navigator.share({title:t,url:u}).catch(function(){});return;}
 if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){b.querySelector('span').textContent='اتنسخ اللينك';setTimeout(function(){b.querySelector('span').textContent='مشاركة الصفحة';},1600);});}
});})();
</script>"""
    out = os.path.join(OUT, "d", str(e["id"]))
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(
        page(title, desc, canonical, header() + "\n".join(body) + footer(data["updated"]), [entity, crumb], share_js))


# ---------- الرئيسية ----------
def render_home(data, counts, total_cities, gov_counts, variant=None):
    n = len(data["entries"])
    title = "دليل الأطباء والمراكز الطبية في قنا وسوهاج وأسيوط | موسوعة المعرفة"
    desc = (f"دليل بيجمع {n} طبيب ومركز ومستشفى في قنا وسوهاج وأسيوط: تخصصات، عناوين، أرقام ومواعيد، "
            f"وحالة كل رقم ومصدره. بحث سريع في كل الدليل.")
    parts = ['<section class="hero">',
             '<h1 class="gtitle">دليل الأطباء والمراكز الطبية</h1>',
             f'<p>ابحث باسم دكتور أو تخصص أو مدينة — {n} طبيب ومركز في {total_cities} مدينة.</p>',
             '<form class="search" role="search" onsubmit="return false"><input id="q" type="search" placeholder="اكتب اسم دكتور أو تخصص أو مدينة…" aria-label="بحث"><button type="button" id="go" class="btn">ابحث</button></form>',
             '<div id="res" aria-live="polite"></div>',
             '</section>']

    parts.append('<div class="band"><h2>المحافظات</h2><div class="govstrip">')
    for g in data["governorates"]:
        gname = g["name"]
        if not gov_counts.get(gname):
            continue
        parts.append(f'<a href="{url("g/" + GOV_SLUG.get(gname, "x") + "/")}"><b>{esc(gname)}</b>'
                     f'<small>{gov_counts[gname]["cities"]} مدينة · {gov_counts[gname]["n"]} طبيب ومركز</small></a>')
    parts.append('</div></div>')

    for i, (gname, specs) in enumerate(GROUPS):
        avail = [s_ for s_ in specs if counts.get(s_)]
        if not avail:
            continue
        parts.append(f'<div class="band{" alt" if i % 2 else ""}"><h2>{esc(gname)}</h2><div class="specgrid">')
        for s_ in sorted(avail, key=lambda x: -counts[x]):
            slug, h1 = SPECIALTIES[s_]
            grad = GRADS[list(SPECIALTIES).index(s_) % len(GRADS)]
            parts.append(f'<a class="cat" href="{url("t/" + slug + "/")}">'
                         f'<span class="ci" style="--g:{grad}">{icon_svg(SPEC_ICON.get(s_, "cross"), "ico2")}</span>'
                         f'<span class="cn">{esc(h1)}</span><span class="cc">{counts[s_]}</span></a>')
        parts.append('</div></div>')

    parts.append('<h2>خدمات</h2><div class="svcgrid">'
                 f'<div class="svccard"><span class="sico">{icon_svg("cross")}</span><b>طلب كشف مجاني</b>'
                 f'<p>اكتب اسمك ورقمك والتخصص، وهنراجع الطلب ونتواصل معاك.</p>'
                 f'<a class="btn" href="{url("free-check.html")}">اطلب</a></div>'
                 f'<div class="svccard"><span class="sico">{icon_svg("heart")}</span><b>حجز التأمين الصحي الشامل</b>'
                 f'<p>سيب بياناتك والتخصص، وهنراجع طلب الحجز ونتواصل معاك.</p>'
                 f'<a class="btn" href="{url("insurance.html")}">اطلب</a></div>'
                 f'<div class="svccard"><span class="sico">{icon_svg("hospital")}</span><b>سجل عيادتك في الدليل</b>'
                 f'<p>لو عندك عيادة أو مركز، ضيف بياناتك وهنراجعها قبل النشر.</p>'
                 f'<a class="btn" href="{url("register.html")}">سجّل</a></div></div>')

    parts.append('<div class="dlcard"><div><b>تطبيق دليل الأطباء</b><small>نفس البيانات على الموبايل، وشغال من غير نت بعد أول فتح.</small></div>'
                 f'<div class="dlacts"><a class="btn" href="/get/doctors/">حمّل التطبيق</a>'
                 f'<a class="tlink" href="/doctors-app/">أو افتح نسخة المتصفح</a></div></div>')

    if variant:
        parts.insert(2, '<div class="stats">'
                     f'<div class="stat"><b>{n}</b><small>طبيب ومركز</small></div>'
                     f'<div class="stat"><b>{len(SPECIALTIES)}</b><small>تخصص وخدمة</small></div>'
                     f'<div class="stat"><b>{total_cities}</b><small>مدينة</small></div>'
                     f'<div class="stat"><b>{sum(1 for e in data["entries"] if e.get("phone_status") == "confirmed")}</b><small>رقم متأكد</small></div></div>')
    search_js = """<script>
(function(){
 function init(){
 var q=document.getElementById('q'),res=document.getElementById('res'),go=document.getElementById('go'),data=null,loading=false;
 function load(){if(data||loading)return;loading=true;fetch('__SEARCH__').then(function(r){return r.json();}).then(function(j){data=j;run();}).catch(function(){loading=false;});}
 function run(){
  if(!data)return;var s=(q.value||'').trim();
  if(s.length<2){res.innerHTML='';return;}
  var out=[],i,e;
  for(i=0;i<data.length&&out.length<20;i++){e=data[i];
   if(e[1].indexOf(s)>-1||e[2].indexOf(s)>-1||e[3].indexOf(s)>-1){out.push(e);}}
  res.innerHTML=out.length?out.map(function(e){return '<a class="ritem" href="'+e[4]+'"><b>'+e[1]+'</b><small>'+e[2]+' · '+e[3]+'</small></a>';}).join(''):'<p class="note">مفيش نتايج بالاسم ده. جرّب تخصص أو مدينة.</p>';
 }
 q.addEventListener('focus',load);q.addEventListener('input',function(){load();run();});
 go.addEventListener('click',function(){load();run();});
 }
 if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',init);}else{init();}
})();
</script>"""
    jsonld = [{"@context": "https://schema.org", "@type": "WebSite", "name": "دليل موسوعة المعرفة الطبي",
               "url": url(), "inLanguage": "ar",
               "potentialAction": {"@type": "SearchAction", "target": url() + "?q={search_term_string}",
                                   "query-input": "required name=search_term_string"}}]
    search_js = search_js.replace("__SEARCH__", url("search.json"))
    outdir = os.path.join(OUT, variant) if variant else OUT
    os.makedirs(outdir, exist_ok=True)
    extra = ("<style>" + VARIANTS[variant] + "</style>") if variant else ""
    body = header() + "\n".join(parts) + footer(data["updated"])
    if variant:
        body = body.replace('<div class="wrap">', '<div class="wrap">', 1)
    open(os.path.join(outdir, "index.html"), "w", encoding="utf-8").write(
        page(title, desc, url(), body, jsonld, extra + search_js, {"a": "va", "b": "vb"}.get(variant, "")))


def render_governorate(data, gov, gm, counts, has_page, gov_order):
    entries = [e for e in data["entries"] if gm.get(e["city"]) == gov]
    if not entries:
        return None
    slug = GOV_SLUG.get(gov, "x")
    cities = sorted({e["city"] for e in entries}, key=lambda c: (-sum(1 for e in entries if e["city"] == c), c))
    specs = {}
    for e in entries:
        for s_ in e.get("specialties") or []:
            specs[s_] = specs.get(s_, 0) + 1
    title = f"دليل الأطباء والمراكز في {gov} — تخصصات وأرقام | موسوعة المعرفة"
    desc = f"أطباء ومراكز ومستشفيات محافظة {gov}: {len(entries)} مدخل في {len(cities)} مدينة و{len(specs)} تخصص، مع حالة كل رقم."
    canonical = url(f"g/{slug}/")
    parts = [f'<a class="back" href="{url()}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6l6 6-6 6"/></svg>الرئيسية</a>',
             f'<nav class="crumb"><a href="{url()}">الدليل</a><span class="sep">›</span><span>{esc(gov)}</span></nav>',
             f'<h1 class="gtitle">دليل الأطباء والمراكز في {esc(gov)}</h1>',
             f'<p class="lead">{len(entries)} طبيب ومركز ومستشفى في {len(cities)} مدينة. اختار التخصص اللي محتاجه، أو شوف المدن.</p>',
             '<div class="band"><h2>المدن</h2><ul class="rows">']
    for c in cities:
        k = sum(1 for e in entries if e["city"] == c)
        parts.append(f'<li><a href="{url()}"><span>{esc(c)}</span><span>{k}</span></a></li>')
    parts.append('</ul></div>')
    parts.append('<div class="band alt"><h2>التخصصات في ' + esc(gov) + '</h2><div class="specgrid">')
    for s_ in sorted(specs, key=lambda x: -specs[x]):
        slug_, h1_ = SPECIALTIES.get(s_, (None, None))
        if slug_:
            grad = GRADS[list(SPECIALTIES).index(s_) % len(GRADS)]
            parts.append(f'<a class="cat" href="{url("t/" + slug_ + "/")}">'
                         f'<span class="ci" style="--g:{grad}">{icon_svg(SPEC_ICON.get(s_, "cross"), "ico2")}</span>'
                         f'<span class="cn">{esc(h1_)}</span><span class="cc">{specs[s_]}</span></a>')
    parts.append('</div></div>')
    parts.append(f'<p><a class="cta" href="{url()}">ابحث في كل الدليل ←</a></p>')
    jsonld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": f"دليل الأطباء في {gov}",
               "url": canonical, "inLanguage": "ar", "description": desc},
              {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                  {"@type": "ListItem", "position": 1, "name": "الدليل", "item": url()},
                  {"@type": "ListItem", "position": 2, "name": gov, "item": canonical}]}]
    out = os.path.join(OUT, "g", slug)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(
        page(title, desc, canonical, header() + "\n".join(parts) + footer(data["updated"]), jsonld))
    return len(entries)




def request_body(kind, title, lead, fields_note, home, specs, cities):
    tpl = """<nav class="crumb"><a href="__HOME__">الدليل</a><span class="sep">›</span><span>__TITLE__</span></nav>
<h1 class="gtitle">__TITLE__</h1>
<p class="lead">__LEAD__</p>
<form id="req" class="form">
<label>الاسم <span>*</span><input name="name" required placeholder="اسمك"></label>
<label>التليفون <span>*</span><input name="phone" required inputmode="tel" placeholder="01xxxxxxxxx"></label>
<label>التخصص <input name="spec" list="specs" placeholder="مثال: أسنان"></label>
<datalist id="specs">__SPECS__</datalist>
<label>المدينة <input name="city" list="cities" placeholder="مثال: نجع حمادي"></label>
<datalist id="cities">__CITIES__</datalist>
<label>ملاحظات <textarea name="notes" rows="2" placeholder="أي تفاصيل تحب تضيفها"></textarea></label>
<button type="submit" class="btn">ابعت الطلب</button>
<p class="note">__NOTE__</p>
<div id="ok" class="okbox" hidden></div>
</form>
<script>
(function(){
 var f=document.getElementById('req'),ok=document.getElementById('ok'),K='dalil.req.__KIND__';
 function render(){var a=[];try{a=JSON.parse(localStorage.getItem(K)||'[]');}catch(e){}
  if(!a.length){ok.hidden=true;return;}
  ok.hidden=false;ok.innerHTML='<b>وصلنا طلبك — شكرًا.</b><p>هنكلمك على الرقم اللي كتبته.</p><ul>'+a.map(function(r){return '<li>'+r.name+' — '+(r.spec||'')+(r.city?' · '+r.city:'')+' <small>('+r.at+')</small></li>';}).join('')+'</ul>';}
 f.addEventListener('submit',function(ev){ev.preventDefault();var d={};new FormData(f).forEach(function(v,k){d[k]=String(v).trim();});
  d.at=new Date().toLocaleDateString('ar-EG');var a=[];try{a=JSON.parse(localStorage.getItem(K)||'[]');}catch(e){}
  a.unshift(d);localStorage.setItem(K,JSON.stringify(a.slice(0,20)));f.reset();render();ok.scrollIntoView({behavior:'smooth',block:'center'});});
 render();})();
</script>"""
    out = tpl
    for k_, v_ in (("__HOME__", home), ("__TITLE__", title), ("__LEAD__", lead), ("__NOTE__", fields_note), ("__SPECS__", specs), ("__CITIES__", cities), ("__KIND__", kind)):
        out = out.replace(k_, v_)
    return out


REGISTER_BODY = """<nav class="crumb"><a href="{home}">الدليل</a><span class="sep">›</span><span>سجل عيادتك</span></nav>
<h1 class="gtitle">سجل عيادتك أو مركزك في الدليل</h1>
<p class="lead">لو عندك عيادة أو مركز ومش موجود في الدليل، أو بياناتك محتاجة تصحيح، اكتبها هنا. كل طلب بيتراجع قبل ما يظهر، ومحتاجين رقم نتأكد منه.</p>
<form id="reg" class="form">
<label>الاسم <span>*</span><input name="name" required placeholder="اسم الطبيب أو المركز"></label>
<label>التخصص <span>*</span><input name="spec" required list="specs" placeholder="مثال: أسنان"></label>
<datalist id="specs">{specs}</datalist>
<label>المدينة <span>*</span><input name="city" required list="cities" placeholder="مثال: نجع حمادي"></label>
<datalist id="cities">{cities}</datalist>
<label>العنوان <input name="addr" placeholder="الشارع وأقرب علامة"></label>
<label>التليفون <input name="phone" inputmode="tel" placeholder="01xxxxxxxxx"></label>
<label>ملاحظات <textarea name="notes" rows="3" placeholder="مواعيد العمل، صفحة فيسبوك، أي تفاصيل تحب تضيفها"></textarea></label>
<button type="submit" class="btn primary">ابعت الطلب</button>
<p class="note">نسخة تجريبية: الطلبات بتتحفظ على جهازك في الصفحة دي بس، لحد ما نحدد مكان استقبال الطلبات.</p>
<div id="ok" class="okbox" hidden></div>
</form>
<script>
(function(){{var f=document.getElementById('reg'),ok=document.getElementById('ok');
function render(){{var a=[];try{{a=JSON.parse(localStorage.getItem('dalil.requests')||'[]');}}catch(e){{}}
 if(!a.length){{ok.hidden=true;return;}}
 ok.hidden=false;ok.innerHTML='<b>تم استلام طلبك — شكرًا.</b><p>هيتراجع قبل ما يظهر في الدليل.</p><ul>'+a.map(function(r){{return '<li>'+r.name+' — '+r.spec+' · '+r.city+' <small>('+r.at+')</small></li>';}}).join('')+'</ul>';}}
f.addEventListener('submit',function(ev){{ev.preventDefault();var d={{}};new FormData(f).forEach(function(v,k){{d[k]=String(v).trim();}});
 d.at=new Date().toLocaleDateString('ar-EG');var a=[];try{{a=JSON.parse(localStorage.getItem('dalil.requests')||'[]');}}catch(e){{}}
 a.unshift(d);localStorage.setItem('dalil.requests',JSON.stringify(a.slice(0,20)));f.reset();render();ok.scrollIntoView({{behavior:'smooth',block:'center'}});}});
render();}})();
</script>"""

PRIVACY_BODY = """<nav class="crumb"><a href="{home}">الدليل</a><span class="sep">›</span><span>سياسة الخصوصية</span></nav>
<h1 class="gtitle">سياسة الخصوصية</h1>
<p class="lead">الصفحة دي بتوضح إيه البيانات اللي بيعرضها الدليل، منين جت، وإيه حقوقك عليها.</p>
<h2>إيه البيانات اللي بنعرضها</h2>
<p>الدليل بيعرض بيانات مهنية عامة عن الأطباء والمراكز الطبية: الاسم، التخصص، المدينة، العنوان، أرقام التليفون، ومواعيد العمل لما تكون متاحة. البيانات دي متجمّعة من مصادر عامة منشورة، زي أدلة الأطباء والخرايط، ومش بنجمع بيانات عن المرضى ولا عن الزيارات.</p>
<h2>حالة كل رقم</h2>
<p>كل رقم جنبه حالته: «متأكد من أكتر من مصدر»، «مصدر واحد»، «لسه ما اتأكدش»، أو «أرقام متعارضة». بنوضح الحالة زي ما هي، ومش بنعرض رقم على إنه مؤكد وهو مش كذلك.</p>
<h2>التقييمات</h2>
<p>لو ظاهر تقييم جنب اسم، فهو منقول من الموقع المصدر ومكتوب جنبه إنه من المصدر، ومش تقييم من الدليل.</p>
<h2>الملفات والكوكيز</h2>
<p>الصفحات مش بتطلب تسجيل ولا بتجمع بيانات شخصية. الصفحة الوحيدة اللي فيها إدخال بيانات هي «سجل عيادتك»، واللي بتكتبه فيها بيتحفظ على جهازك لحد ما نفعّل استقبال الطلبات.</p>
<h2>حقوق الأطباء والمراكز</h2>
<p>لو انت طبيب أو صاحب مركز وعايز تعدّل بياناتك أو تشيلها من الدليل، كلمنا وهنراجع الطلب وننفذه. مش بنعرض أي بيانات مش موجودة في مصادرنا، ومفيش عندنا إعلانات مدفوعة بتغيّر ترتيب النتايج.</p>
<h2>التواصل</h2>
<p>لأي طلب تعديل أو حذف أو استفسار، راسلنا على صفحتنا على فيسبوك.</p>"""

TERMS_BODY = """<nav class="crumb"><a href="{home}">الدليل</a><span class="sep">›</span><span>شروط الاستخدام</span></nav>
<h1 class="gtitle">شروط الاستخدام</h1>
<p class="lead">استخدامك للدليل معناه إنك موافق على الشروط دي. اقرأها، هي قصيرة.</p>
<h2>الدليل مش خدمة طبية</h2>
<p>الدليل بيساعدك توصل لعنوان ورقم طبيب أو مركز. هو مش بديل عن استشارة طبيب، ومش بيقدم تشخيص ولا نصيحة علاجية، ومش مسؤول عن نتيجة أي كشف أو علاج عند أي جهة معروضة.</p>
<h2>دقة البيانات</h2>
<p>البيانات منقولة من مصادر عامة وممكن تتغير في أي وقت: رقم بيتقفل، مواعيد بتتغير، عيادة بتتنقل. بنكتب حالة كل رقم، وبنسهّل تصحيح البيانات، لكن مش بنضمن إن كل حاجة محدّثة لحظة بلحظة. كلم المكان قبل ما تروح.</p>
<h2>استخدام مقبول</h2>
<p>ممنوع استخدام الدليل في جمع الأرقام آليًا لإرسال رسائل جماعية أو إعلانات، أو في أي استخدام يضر أصحاب البيانات أو الزوار.</p>
<h2>بيانات الأطباء</h2>
<p>لو بياناتك معروضة وعايز تعدّلها أو تشيلها، اطلبها وهننفذها. بنعرض بيانات مهنية عامة بس، وبنحترم طلب أي طبيب أو مركز بإزالة بياناته.</p>
<h2>التغييرات</h2>
<p>ممكن نحدّث الشروط دي، وآخر نسخة هي اللي بتنطبق. أي تعديل مهم هنكتبه على الصفحة.</p>"""

FORM_CSS = ""

VARIANTS = {
 "a": """/* نسخة A — فخمة داكنة */
[data-theme="dark"].va{--bg:#060a16;--bg-glow:#16305f;--panel:#0b142e;--panel2:#101c3c;--line:#22315a;--line2:#3b4f80;--ink:#f5f7ff;--mut:#a9b6d4;
--gold:#e9c87f;--acc:#e9c87f;--acc2:#f1d7a2;--primary-ink:#20180a;--foot:#7c8bb0;--foot-a:#a9b6d4;--body-ink:#dbe3f6;--tel-ink:#f5f7ff;
--shadow:0 34px 80px -40px rgba(0,0,0,.95)}
[data-theme="light"].va{--bg:#fbf8f1;--bg-glow:#f1e3c4;--panel:#ffffff;--panel2:#f7f2e6;--line:#e8dfc9;--line2:#d8c9a6;--ink:#141a26;--mut:#5a5443;
--gold:#8d6410;--acc:#8d6410;--acc2:#7a560d;--primary-ink:#ffffff;--foot:#6b6552;--foot-a:#4a4436;--body-ink:#2b2f3a;
--shadow:0 26px 60px -40px rgba(90,70,20,.45)}
.va{--fs-display:clamp(34px,6vw,58px)}
.va .hero{min-height:min(60vh,540px);display:flex;flex-direction:column;justify-content:center;padding:var(--s5) var(--s4);
background:radial-gradient(680px 300px at 78% 12%,rgba(233,200,127,.16),transparent 62%),linear-gradient(165deg,#0b1738 0%,#060a16 62%,#0a142c 100%);
border-color:rgba(233,200,127,.28);box-shadow:var(--shadow)}
[data-theme="light"].va .hero{background:radial-gradient(680px 300px at 78% 12%,rgba(141,100,16,.12),transparent 62%),linear-gradient(165deg,#fffdf8 0%,#fbf8f1 70%,#f4ecdb 100%)}
.va .hero h1{font-size:var(--fs-display);line-height:1.25;margin:0 0 var(--s2)}
.va .hero p{font-size:var(--fs-lead);max-width:640px}
.va .search{background:rgba(255,255,255,.04);border-color:rgba(233,200,127,.3)}
[data-theme="light"].va .search{background:#fff;border-color:#d8c9a6}
.va .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s2);margin:var(--s3) 0 0}
.va .stat{background:rgba(255,255,255,.03);border:1px solid rgba(233,200,127,.22);border-radius:var(--r);padding:var(--s2);text-align:center}
[data-theme="light"].va .stat{background:#fff;border-color:#e8dfc9}
.va .stat b{display:block;font-size:clamp(26px,3vw,36px);color:var(--gold);line-height:1.2;font-variant-numeric:tabular-nums}
.va .stat small{color:var(--mut);font-size:var(--fs-sm)}
.va .card{border-color:rgba(233,200,127,.22);box-shadow:0 22px 50px -38px rgba(0,0,0,.95)}
[data-theme="light"].va .card{border-color:#e8dfc9;box-shadow:0 18px 40px -34px rgba(90,70,20,.5)}
.va .card:hover{border-color:rgba(233,200,127,.55)}
.va .band{border-color:rgba(233,200,127,.18)}
""",
 "b": """/* نسخة B — حديثة */
[data-theme="light"].vb{--bg:#ffffff;--bg-glow:#e9f7f4;--panel:#ffffff;--panel2:#f4f8fa;--line:#e6edf3;--line2:#d5e2ea;--ink:#0b1520;--mut:#4d6070;
--gold:#0f766e;--acc:#0d7a6e;--acc2:#0a6b60;--primary-ink:#ffffff;--foot:#5b6b7a;--foot-a:#3d5568;--body-ink:#22303c;
--shadow:0 18px 40px -34px rgba(12,45,70,.35)}
[data-theme="dark"].vb{--bg:#0a1220;--bg-glow:#123049;--panel:#101a2c;--panel2:#152135;--line:#22334a;--line2:#2e4460;--ink:#eaf2f8;--mut:#9fb2c6;
--gold:#5eead4;--acc:#2dd4bf;--acc2:#5eead4;--primary-ink:#04231f;--foot:#7d8fa3;--foot-a:#9fb2c6;--body-ink:#cfdde9;
--shadow:0 22px 50px -34px rgba(0,0,0,.8)}
.vb .hero{padding:var(--s5) var(--s3)}
.vb .hero h1{font-size:clamp(30px,5vw,46px);line-height:1.3;margin:0 0 var(--s2)}
.vb .hero p{font-size:var(--fs-lead)}
.vb .search{border-radius:999px}
.vb .search input{padding:14px 20px}
.vb .search .btn{border-radius:999px}
.vb .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s2);margin:var(--s3) 0 0}
.vb .stat{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--s3) var(--s2);text-align:center;box-shadow:var(--shadow)}
.vb .stat b{display:block;font-size:clamp(24px,3vw,32px);color:var(--acc);line-height:1.2;font-variant-numeric:tabular-nums}
.vb .stat small{color:var(--mut);font-size:var(--fs-sm)}
.vb .card{border-radius:var(--r-lg);box-shadow:var(--shadow)}
.vb .govstrip a{border-radius:var(--r-lg)}
@media(max-width:1023px){.va .stats,.vb .stats{grid-template-columns:repeat(2,1fr)}}
@media(max-width:639px){.va .stats,.vb .stats{grid-template-columns:repeat(2,1fr)}.va .hero,.vb .hero{padding:var(--s4) var(--s2);min-height:auto}}
"""
}

def render_static(data, name, title, desc, body_html):
    canonical = url(name)
    jsonld = [{"@context": "https://schema.org", "@type": "WebPage", "name": title, "url": canonical, "inLanguage": "ar"}]
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(
        page(title, desc, canonical, header() + '<a class="back" href="' + url() + '"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6l6 6-6 6"/></svg>الرئيسية</a>' + body_html + footer(data["updated"]), jsonld))


def write_search_index(data, has_page):
    rows = []
    for e in data["entries"]:
        spec = (e.get("specialties") or [""])[0]
        slug = SPECIALTIES.get(spec, (None,))[0]
        link = url(f"d/{e['id']}/") if e["id"] in has_page else (url(f"t/{slug}/") if slug else url())
        rows.append([e["id"], e["name"], e["city"], spec, link])
    open(os.path.join(OUT, "search.json"), "w", encoding="utf-8").write(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))


def write_sitemap(urls):
    items = "".join(f"<url><loc>{u}</loc></url>\n" for u in urls)
    open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf-8").write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + items + "</urlset>\n")


def main():
    global OUT, BASE, URL_PREFIX, NOINDEX
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=SRC)
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--base", default=BASE)
    ap.add_argument("--url-prefix", default=URL_PREFIX)
    ap.add_argument("--noindex", action="store_true")
    ap.add_argument("--doctor-pages-for", default="أسنان", help="تخصصات تتولد لها صفحات دكاترة (فاصلة بينهم)")
    ap.add_argument("--all-doctor-pages", action="store_true")
    ap.add_argument("--fonts-dir", default="/workspace/fonts")
    ap.add_argument("--identity-css", default="/workspace/sitecss/site-identity.css")
    a = ap.parse_args()
    OUT, BASE, URL_PREFIX, NOINDEX = a.out, a.base.rstrip("/"), a.url_prefix.rstrip("/"), a.noindex
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT, exist_ok=True)
    if os.path.isdir(a.fonts_dir):
        dst = os.path.join(OUT, "assets", "fonts")
        os.makedirs(dst, exist_ok=True)
        for f_ in os.listdir(a.fonts_dir):
            if f_.endswith(".woff2"):
                shutil.copy(os.path.join(a.fonts_dir, f_), os.path.join(dst, f_))
    if os.path.isfile(a.identity_css):
        dst = os.path.join(OUT, "assets")
        os.makedirs(dst, exist_ok=True)
        shutil.copy(a.identity_css, os.path.join(dst, "site-identity.css"))
    data = json.load(open(a.src, encoding="utf-8"))
    gm = {c: g["name"] for g in data["governorates"] for c in g["cities"]}
    gov_order = [g["name"] for g in data["governorates"]]
    counts = {}
    for e in data["entries"]:
        for s in e.get("specialties") or []:
            counts[s] = counts.get(s, 0) + 1
    total_cities = len({e["city"] for e in data["entries"]})
    gov_counts = {}
    for e in data["entries"]:
        g_ = gm.get(e["city"], "")
        d_ = gov_counts.setdefault(g_, {"n": 0, "cities": set()})
        d_["n"] += 1
        d_["cities"].add(e["city"])
    gov_counts = {k: {"n": v["n"], "cities": len(v["cities"])} for k, v in gov_counts.items()}

    if a.all_doctor_pages:
        has_page = {e["id"] for e in data["entries"]}
    else:
        wanted = [s.strip() for s in a.doctor_pages_for.split(",") if s.strip()]
        has_page = {e["id"] for e in data["entries"] if set(e.get("specialties") or []) & set(wanted)}

    # صفحات الدكاترة
    by_id = {e["id"]: e for e in data["entries"]}
    for e in data["entries"]:
        if e["id"] not in has_page:
            continue
        spec = (e.get("specialties") or [None])[0]
        same = [o for o in data["entries"] if o["id"] in has_page and o["id"] != e["id"]
                and spec in (o.get("specialties") or [])]
        same.sort(key=lambda o: (o["city"] != e["city"], o["name"]))
        render_doctor(data, e, gm, same)
    # صفحات التخصصات
    urls = [url(), url("register.html"), url("privacy.html"), url("terms.html"), url("free-check.html"), url("insurance.html")]
    for spec in SPECIALTIES:
        n = render_specialty(data, spec, gm, has_page, gov_order)
        if n:
            urls.append(url(f"t/{SPECIALTIES[spec][0]}/"))
    specs_opts = "".join(f"<option value=\"{esc(s)}\">" for s in SPECIALTIES)
    cities_opts = "".join(f"<option value=\"{esc(c)}\">" for c in sorted({e["city"] for e in data["entries"]}))
    render_static(data, "register.html", "سجل عيادتك في دليل الأطباء | موسوعة المعرفة",
                  "فورم بسيط لتسجيل عيادة أو مركز في دليل الأطباء: الاسم والتخصص والمدينة والعنوان والتليفون.",
                  REGISTER_BODY.format(home=url(), specs=specs_opts, cities=cities_opts))
    render_static(data, "privacy.html", "سياسة الخصوصية | دليل موسوعة المعرفة الطبي",
                  "إيه البيانات اللي بيعرضها دليل الأطباء، منين جت، وإيه حقوق الأطباء في التعديل أو الحذف.",
                  PRIVACY_BODY.format(home=url()))
    render_static(data, "terms.html", "شروط الاستخدام | دليل موسوعة المعرفة الطبي",
                  "شروط استخدام دليل الأطباء: الدليل مش خدمة طبية، دقة البيانات، والاستخدام المقبول.",
                  TERMS_BODY.format(home=url()))
    note = "نسخة تجريبية: الطلبات بتتحفظ على جهازك في الصفحة دي بس، لحد ما نحدد مكان استقبال الطلبات."
    render_static(data, "free-check.html", "طلب كشف مجاني | دليل موسوعة المعرفة الطبي",
                  "سيب اسمك وتليفونك والتخصص، وهنراجع الطلب ونتواصل معاك بخصوص الكشف المجاني.",
                  request_body("free", "طلب كشف مجاني",
                               "اكتب اسمك وتليفونك والتخصص اللي محتاجه، وهنراجع الطلب ونتواصل معاك.", note, url(), specs_opts, cities_opts))
    render_static(data, "insurance.html", "حجز التأمين الصحي الشامل | دليل موسوعة المعرفة الطبي",
                  "سيب اسمك وتليفونك والتخصص، وهنراجع طلب الحجز ونتواصل معاك.",
                  request_body("ins", "حجز التأمين الصحي الشامل",
                               "اكتب اسمك وتليفونك والتخصص، وهنراجع طلب الحجز ونتواصل معاك بالتفاصيل.", note, url(), specs_opts, cities_opts))
    for g_ in data["governorates"]:
        if render_governorate(data, g_["name"], gm, counts, has_page, gov_order):
            urls.append(url(f"g/{GOV_SLUG.get(g_['name'], 'x')}/"))
    render_home(data, counts, total_cities, gov_counts)
    # نسختا التصميم القديمتان (a/b) اتشالوا بطلب علاء — مش بنولدهم تاني
    for i in sorted(has_page):
        urls.append(url(f"d/{i}/"))
    write_search_index(data, has_page)
    write_sitemap(urls)
    print("home + specialties:", len(urls) - len(has_page), "| doctor pages:", len(has_page), "| sitemap urls:", len(urls))


if __name__ == "__main__":
    main()
