# Deep Dig's icon: a cross-section of the earth (grass, soil, stone), a yellow digger with its
# drill biting into a seam of glowing gems below it.
import cairosvg

BG = "#2A1D14"

def art(scale=1.0, mono=False, back=True):
    s = scale
    X = lambda v: 512 + (v - 512) * s
    p = []
    if back and not mono:
        p.append('<rect width="1024" height="1024" fill="#7A4E2E"/>')
        p.append('<rect y="0" width="1024" height="250" fill="#8FCBF0"/>')
        p.append('<rect y="230" width="1024" height="40" fill="#5FA046"/>')
        p.append('<rect y="560" width="1024" height="464" fill="#6E6A64"/>')
        for x in range(0, 1024, 128):
            for y in range(270, 1024, 128):
                p.append(f'<rect x="{x}" y="{y}" width="128" height="128" fill="none" stroke="rgba(0,0,0,0.18)" stroke-width="6"/>')
        # the shaft
        p.append('<rect x="448" y="270" width="128" height="370" fill="#2A1D14"/>')
        # gems
        for gx, gy, col in [(380, 800, "#FFD23F"), (520, 860, "#2BD47D"), (650, 790, "#9FF3FF"), (300, 900, "#E0245E"), (720, 920, "#FFD23F")]:
            p.append(f'<path d="M{gx} {gy - 46}l46 46-46 46-46-46z" fill="{col}" stroke="#1a1a1a" stroke-width="8"/>')
            p.append(f'<path d="M{gx - 12} {gy - 18}l10-10" stroke="#fff" stroke-width="8" stroke-linecap="round"/>')
    ink = "#ffffff" if mono else "#2A1D14"
    yel = "#ffffff" if mono else "#F2B019"
    # the digger
    p.append(f'<rect x="{X(400)}" y="{X(470)}" width="{224 * s}" height="{110 * s}" rx="{18 * s}" fill="{yel}" stroke="{ink}" stroke-width="{12 * s}"/>')
    p.append(f'<rect x="{X(440)}" y="{X(400)}" width="{110 * s}" height="{80 * s}" rx="{12 * s}" fill="{"#fff" if mono else "#6EC6F0"}" stroke="{ink}" stroke-width="{12 * s}"/>')
    p.append(f'<rect x="{X(392)}" y="{X(568)}" width="{240 * s}" height="{46 * s}" rx="{23 * s}" fill="{"#fff" if mono else "#2A2A2E"}" stroke="{ink}" stroke-width="{10 * s}"/>')
    # the drill, pointing down
    p.append(f'<path d="M{X(462)} {X(612)}L{X(562)} {X(612)}L{X(512)} {X(740)}Z" fill="{"#fff" if mono else "#B8BEC6"}" stroke="{ink}" stroke-width="{12 * s}" stroke-linejoin="round"/>')
    if not mono:
        p.append(f'<path d="M{X(478)} {X(640)}L{X(546)} {X(660)}M{X(488)} {X(676)}L{X(536)} {X(692)}" stroke="#6C727A" stroke-width="{8 * s}"/>')
        # chips flying
        for cx, cy in [(410, 700), (620, 690), (440, 760), (590, 760)]:
            p.append(f'<rect x="{X(cx)}" y="{X(cy)}" width="{22 * s}" height="{22 * s}" fill="#C9A06A" transform="rotate(20 {X(cx)} {X(cy)})"/>')
    return "".join(p)

def svg(body, bg=None):
    b = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{b}{body}</svg>'

files = {"icon.svg": svg(art(1.0), BG), "icon-fg.svg": svg(art(0.75, back=False)), "icon-bg.svg": svg('<rect width="1024" height="1024" fill="#7A4E2E"/><rect y="0" width="1024" height="250" fill="#8FCBF0"/><rect y="230" width="1024" height="40" fill="#5FA046"/><rect y="560" width="1024" height="464" fill="#6E6A64"/>'), "icon-mono.svg": svg(art(0.75, mono=True, back=False))}
for name, content in files.items():
    open(name, "w").write(content)
    cairosvg.svg2png(bytestring=content.encode(), write_to=name.replace(".svg", ".png"), output_width=1024, output_height=1024)
cairosvg.svg2png(bytestring=files["icon.svg"].encode(), write_to="play-icon-512.png", output_width=512, output_height=512)
print("ok")
