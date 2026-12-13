#!/usr/bin/env python3
"""يبعت إشعار ويب لكل المشتركين لما ينشر موضوع جديد على موسوعة المعرفة.

بيتنده من الوركفلو .github/workflows/notify-new-topic.yml بعد كل دفع على main.

- لو الدفعة مافهاش صفحة موضوع جديدة (t/<slug>/index.html) مبيبعتش حاجة خالص:
  تعديل الإعدادات أو الوركفلو أو sitemap.xml أو أي ملف تاني مش إشعار.
- العنوان بيتجاب من <h1> في صفحة الموضوع (أو <title> لو مفيش h1)، واللينك بيبقى
  https://maarifa.rweb.site/t/<slug>/.
- لو الدفعة فيها أكتر من 3 مواضيع جديدة، بيتبعت إشعار عام واحد على الصفحة الرئيسية
  بدل ما نغرق المشتركين.
- بيستنى لحد ما الصفحة تبقى شغالة فعلًا (نشر Cloudflare Pages) قبل ما يبعت، عشان
  اللينك ما يوصلش مكسور.

التوكن: سر المستودع ADMIN_TOKEN، بيوصل كمتغير بيئة. الكود ده مش بيطبعه ولا بيكتبه
في اللوج ولا في الـsummary، وأي رسالة خطأ بتتشال منها قيمته لو ظهرت.
"""

import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

SITE = "https://maarifa.rweb.site"
ENDPOINT = "https://maarifa-post-check.3laa-aa-ibrahim.workers.dev/push/send"
# الـWorker بيقبل الطلبات اللي جاية من أصل الموقع بس (CORS/Origin check)،
# فبنبعت الهيدر ده بنفس الأصل حتى وإحنا بننده من GitHub Actions.
ORIGIN = SITE
TOPIC_RE = re.compile(r"^t/([^/]+)/index\.html$")
GENERIC_TITLE = "موضوع جديد على موسوعة المعرفة"
GENERIC_BODY = "فيه موضوع جديد على الموقع. افتح موسوعة المعرفة واقرأه."
MAX_TOPICS = 3
TITLE_LIMIT = 110
LIVE_TIMEOUT_SECONDS = 180


def log(msg):
    print(msg, flush=True)


def summary(msg):
    """سطر بيظهر في صفحة الـrun على GitHub (Summary) — عربي ومختصر."""
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    try:
        with open(path, "a", encoding="utf-8") as f:
            f.write(msg.rstrip() + "\n\n")
    except OSError:
        pass


def scrub(text, secret):
    text = str(text)
    if secret:
        text = text.replace(secret, "***")
    return text


def git(*args):
    return subprocess.run(
        ["git", *args], check=True, capture_output=True, text=True
    ).stdout


def added_topic_files(before, after):
    """صفحات المواضيع اللي اتضافت في الدفعة دي."""
    if not before or set(before) == {"0"}:
        # فرع جديد أو أول دفع: مفيش "قبل" نقارن بيه، فمنبعتش حاجة عشان ما نغرقش الناس.
        log("دفعة أولى لفرع جديد — مفيش مقارنة، مفيش إشعار.")
        return []
    out = git("diff", "--diff-filter=A", "--name-only", before, after, "--", "t")
    return [line.strip() for line in out.splitlines() if TOPIC_RE.match(line.strip())]


def topic_title(path):
    try:
        with open(path, encoding="utf-8") as f:
            page = f.read()
    except OSError:
        return ""

    def clean(raw):
        text = re.sub(r"<[^>]+>", " ", raw)
        text = html.unescape(text)
        return re.sub(r"\s+", " ", text).strip()

    m = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S | re.I)
    title = clean(m.group(1)) if m else ""
    if not title:
        m = re.search(r"<title[^>]*>(.*?)</title>", page, re.S | re.I)
        if m:
            title = clean(m.group(1))
            title = re.sub(r"\s*[|\-–—]\s*موسوعة المعرفة\s*$", "", title).strip()
    if len(title) > TITLE_LIMIT:
        title = title[: TITLE_LIMIT - 1].rstrip() + "…"
    return title


def wait_until_live(url, timeout=LIVE_TIMEOUT_SECONDS):
    """بيستنى لحد ما الصفحة ترد 200 (نشر Cloudflare Pages بياخد شوية)."""
    deadline = time.time() + timeout
    attempt = 0
    while time.time() < deadline:
        attempt += 1
        try:
            req = urllib.request.Request(url, method="GET", headers={"user-agent": "maarifa-notify"})
            with urllib.request.urlopen(req, timeout=20) as res:
                if res.status == 200:
                    log("الصفحة بقت شغالة (محاولة %d)." % attempt)
                    return True
        except (urllib.error.URLError, urllib.error.HTTPError, OSError) as exc:
            log("الصفحة لسه مش جاهزة (محاولة %d): %s" % (attempt, exc))
        time.sleep(10)
    return False


def send(title, body, url, secret):
    payload = json.dumps({"title": title, "body": body, "url": url}).encode("utf-8")
    req = urllib.request.Request(
        ENDPOINT,
        data=payload,
        method="POST",
        headers={
            "content-type": "application/json",
            "origin": ORIGIN,
            "authorization": "Bearer " + secret,
            "user-agent": "maarifa-notify",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.status, json.loads(res.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(raw)
        except ValueError:
            parsed = {"error": raw[:200]}
        return exc.code, parsed


def main():
    secret = os.environ.get("ADMIN_TOKEN", "").strip()
    dry_run = os.environ.get("DRY_RUN", "").lower() in ("1", "true", "yes")
    manual_topic = os.environ.get("TOPIC", "").strip().strip("/")
    event_name = os.environ.get("EVENT_NAME", "")

    if manual_topic:
        files = ["t/%s/index.html" % manual_topic]
    elif event_name == "workflow_dispatch":
        files = []
    else:
        files = added_topic_files(
            os.environ.get("BEFORE_SHA", ""), os.environ.get("AFTER_SHA", "")
        )

    if not files:
        log("مفيش موضوع جديد في الدفعة دي — مفيش إشعار.")
        summary("### مفيش إشعار\nالدفعة دي مافهاش صفحة موضوع جديدة (`t/<slug>/index.html`)، فمبعتناش حاجة.")
        return 0

    messages = []
    if len(files) > MAX_TOPICS:
        log("الدفعة فيها %d مواضيع جديدة — إشعار عام واحد." % len(files))
        messages.append((GENERIC_TITLE, GENERIC_BODY, SITE + "/"))
    else:
        for path in files:
            slug = TOPIC_RE.match(path).group(1)
            title = topic_title(path) or GENERIC_TITLE
            url = "%s/t/%s/" % (SITE, slug)
            messages.append((GENERIC_TITLE, title, url))

    for title, body, url in messages:
        log("هيتبعت: «%s» / %s" % (body, url))

    if dry_run:
        log("تجربة بدون إرسال (dry run) — مفيش أي إشعار اتبعت.")
        summary("### تجربة بدون إرسال\n" + "\n".join("- %s" % b for _, b, _ in messages))
        return 0

    if not secret:
        log("خطأ: سر المستودع ADMIN_TOKEN مش موجود. ضيفه من Settings ← Secrets and variables ← Actions.")
        summary(
            "### الإرسال مش حاصل\nسر المستودع **ADMIN_TOKEN** مش موجود، فمفيش إشعار اتبعت.\n"
            "ضيفه من Settings ← Secrets and variables ← Actions ← New repository secret."
        )
        return 1

    # نتأكد إن الصفحة بقت شغالة قبل الإرسال، عشان اللينك في الإشعار ما يبقاش مكسور.
    if len(messages) == 1 and messages[0][2] != SITE + "/":
        if not wait_until_live(messages[0][2]):
            log("الصفحة لسه مش شغالة بعد %d ثانية — هبعت برضه، بس اللينك ممكن يتأخر." % LIVE_TIMEOUT_SECONDS)

    total_sent = 0
    for title, body, url in messages:
        status, result = send(title, body, url, secret)
        if status != 200:
            log("فشل الإرسال (HTTP %s): %s" % (status, scrub(json.dumps(result, ensure_ascii=False), secret)))
            summary("### فشل الإرسال\nHTTP %s — %s" % (status, scrub(json.dumps(result, ensure_ascii=False), secret)))
            return 1
        total_sent += int(result.get("sent", 0))
        log(
            "تم: مشتركين %s، اتبعت %s، فشل %s، اتشال %s."
            % (result.get("total"), result.get("sent"), result.get("failed"), result.get("removed"))
        )

    summary(
        "### الإشعار اتبعت\n"
        + "\n".join("- %s → %s" % (b, u) for _, b, u in messages)
        + "\n\nمجموع اللي وصل: %d" % total_sent
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
