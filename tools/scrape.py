import re, json, os, sys, urllib.request, concurrent.futures, pypdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDFDIR = os.path.join(ROOT, "data", "pdfs")
html = open(os.path.join(ROOT, "page.html"), encoding="utf-8", errors="ignore").read()

links = sorted(set(re.findall(r'href="(https://www\.acju\.lk/wp-content/uploads/[^"]+\.pdf)"', html)))
print("pdf links:", len(links), flush=True)

def dl(u):
    fn = os.path.join(PDFDIR, u.rsplit("/", 1)[-1])
    if os.path.exists(fn) and os.path.getsize(fn) > 10000:
        return fn
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r, open(fn, "wb") as f:
                f.write(r.read())
            return fn
        except Exception as e:
            if attempt == 2:
                print("FAIL", u, e, flush=True)
                return None
    return None

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
    files = [f for f in ex.map(dl, links) if f]
print("downloaded:", len(files), flush=True)

MON = {m: i + 1 for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}
TIMES = r'\s+'.join([r'(\d{1,2}:\d{2}\s*[AP]M)'] * 6)
ROW_DM = re.compile(r'(\d{1,2})\s*-\s*([A-Za-z]{3})[a-z]*\s+' + TIMES, re.I)
ROW_MD = re.compile(r'([A-Za-z]{3})[a-z]*\s*-\s*(\d{1,2})\s+' + TIMES, re.I)

def to_min(s):
    s = s.upper().replace(" ", "")
    hh, rest = s.split(":")
    mm, ap = rest[:2], rest[2:]
    h = int(hh) % 12
    if ap == "PM":
        h += 12
    return h * 60 + int(mm)

zones = {}   # zone_no -> {"name":..., "days": {"MM-DD": [6 ints]}}
for fn in sorted(files):
    base = os.path.basename(fn)
    try:
        txt = pypdf.PdfReader(fn).pages[0].extract_text() or ""
    except Exception as e:
        print("PDFERR", base, e, flush=True); continue
    # ACJU mislabels the "Zone:" field inside some PDFs (e.g. Kurunegala months
    # say Zone: 05), so the filename prefix wins; the field is only a fallback.
    if re.match(r'^\d{2}-', base):
        zno = base[:2]
    else:
        zm = re.search(r'Zone\s*[:\-]?\s*(\d{1,2})', txt)
        if not zm:
            print("SKIP unknown zone", base, flush=True); continue
        zno = "%02d" % int(zm.group(1))
        print("NOTE zone from PDF field:", base, "->", zno, flush=True)
    z = zones.setdefault(zno, {"name": None, "days": {}})
    if not z["name"]:
        m = re.search(r'^([A-Z][A-Z ,\.\-\(\)]{6,}?)\s*-\s*SRI LANKA', txt, re.M)
        if m:
            z["name"] = re.sub(r'\s*,\s*', ', ', re.sub(r'\s+', ' ', m.group(1))).strip(" ,-")
    n = 0
    for rx, dfirst in ((ROW_DM, True), (ROW_MD, False)):
        for m in rx.finditer(txt):
            a, b = m.group(1), m.group(2)
            d, mname = (int(a), b) if dfirst else (int(b), a)
            mon = MON.get(mname.title())
            if not mon or not (1 <= d <= 31):
                continue
            z["days"]["%02d-%02d" % (mon, d)] = [to_min(m.group(i)) for i in range(3, 9)]
            n += 1
        if n:
            break
    if n < 27:
        print("WARN few rows", base, n, flush=True)

out = []
for zno in sorted(zones):
    z = zones[zno]
    days = z["days"]
    days.setdefault("02-29", days.get("02-28"))
    keys = sorted(days)
    print(zno, z["name"], len(keys), flush=True)
    out.append({"id": zno, "name": z["name"] or ("Zone " + zno),
                "days": {k: days[k] for k in keys}})

os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
with open(os.path.join(ROOT, "data", "prayer-times.json"), "w", encoding="utf-8") as f:
    json.dump({"source": "https://www.acju.lk/prayer-times/",
               "note": "Times in minutes after midnight, Asia/Colombo. Order: fajr, sunrise, dhuhr, asr, maghrib, isha",
               "zones": out}, f, separators=(",", ":"))
print("WROTE data/prayer-times.json", os.path.getsize(os.path.join(ROOT, "data", "prayer-times.json")), flush=True)
