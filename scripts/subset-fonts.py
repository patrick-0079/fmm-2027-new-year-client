"""Optional build tool. See src/fonts/README.md for inputs and licences."""
import hashlib
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
target = root / "src/fonts"
target.mkdir(exist_ok=True)
inputs = [root / "index.html", *sorted((root / "src").rglob("*.ts"))]
inputs += sorted((root / "src").rglob("*.css"))
# Do not embed usernames, translations from installed apps or saved games.
chars = set()
for path in inputs:
    chars.update(path.read_text("utf-8"))
chars = {c for c in chars if 0x3000 <= ord(c) <= 0x9FFF or 0xFF00 <= ord(c) <= 0xFFEF}
chars.update(chr(i) for i in range(32, 127))
chars.update("—–·…“”‘’「」♫※×÷℃°↑↓←→")
for font_path, variant in zip(sys.argv[1:], ("Script", "Round"), strict=True):
    print(variant, hashlib.sha256(Path(font_path).read_bytes()).hexdigest())
    font = TTFont(font_path, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 13, 14]
    options.hinting = False
    sub = subset.Subsetter(options=options)
    sub.populate(text="".join(sorted(chars)))
    sub.subset(font)
    family = "Starbay " + variant
    compact = family.replace(" ", "")
    names = font["name"]
    for index, value in {
        1: family, 2: "Regular", 3: compact + " 1.0", 4: family, 6: compact
    }.items():
        names.removeNames(nameID=index)
        names.setName(value, index, 3, 1, 0x0409)
    font.flavor = "woff2"
    file = target / (variant.lower() + ".woff2")
    font.save(file)
    print(len(font.getBestCmap()), file.stat().st_size)
