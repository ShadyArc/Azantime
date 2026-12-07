import os, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = os.path.join(ROOT, "public", "sounds")
fs = sorted(f for f in os.listdir(d) if f.lower().endswith((".wav", ".mp3", ".ogg")))
json.dump(fs, open(os.path.join(ROOT, "src", "sounds.json"), "w"), indent=0)
print("sounds:", fs)
