from PIL import Image, ImageDraw

def draw(size: int, path: str) -> None:
    img = Image.new("RGB", (size, size), "#10181c")
    d = ImageDraw.Draw(img)
    pad = size * 0.12
    d.rounded_rectangle((pad, pad, size - pad, size - pad), radius=size * 0.18, fill="#1d2c33")
    neck_top = size * 0.22
    neck_bot = size * 0.82
    left = size * 0.30
    right = size * 0.70
    d.rounded_rectangle((left, neck_top, right, neck_bot), radius=size * 0.04, fill="#8a4e2c")
    d.rectangle((left, neck_top, right, neck_top + size * 0.035), fill="#f3e6c8")
    for i in range(6):
        x = left + (right - left) * (i + 0.5) / 6
        width = max(2, int(size * (0.018 - i * 0.0015)))
        d.line((x, neck_top, x, neck_bot), fill="#f7f1e4", width=width)
    for fret in range(1, 5):
        y = neck_top + (neck_bot - neck_top) * fret / 5
        d.line((left, y, right, y), fill="#d9dee7", width=max(2, size // 90))
    cx = (left + right) / 2
    cy = neck_top + (neck_bot - neck_top) * 0.42
    r = size * 0.045
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#58cc02")
    img.save(path, "PNG")

draw(180, "public/icons/apple-touch-icon.png")
draw(192, "public/icons/icon-192.png")
draw(512, "public/icons/icon-512.png")
print("icons written")
