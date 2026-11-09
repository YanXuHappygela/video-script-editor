#!/usr/bin/env python3
"""Render the five 1600x720 lecture slides that make up the demo recording."""
import subprocess
from pathlib import Path

OUT = Path(__file__).parent / "slides"
OUT.mkdir(exist_ok=True)

BASE = """
<!doctype html>
<html><head><meta charset="utf-8">
<style>
  @page { margin: 0 }
  @font-face {
    font-family: "Inter";
    src: url("fonts/inter-latin.woff2") format("woff2");
    font-weight: 100 900;
    font-style: normal;
  }
  * { box-sizing: border-box; margin: 0; padding: 0 }
  html, body { width: 1600px; height: 720px; overflow: hidden }
  body {
    font-family: "Inter", "Helvetica Neue", Arial, sans-serif;
    color: #14161c; background: #fbfaf7;
    -webkit-font-smoothing: antialiased;
  }
  .slide { position: relative; width: 1600px; height: 720px; padding: 62px 84px 0; display: flex; gap: 56px }
  .kicker { display:flex; align-items:center; gap:10px; font-size: 15px; letter-spacing: .14em;
            text-transform: uppercase; color: #8b8578; font-weight: 600 }
  .kicker i { width: 22px; height: 2px; background: #4f46e5; display:block }
  h1 { font-size: 54px; line-height: 1.08; letter-spacing: -0.025em; font-weight: 660; }
  h2 { font-size: 21px; font-weight: 620; letter-spacing: -0.01em }
  p, li { font-size: 19px; line-height: 1.5; color: #3d3f47 }
  .muted { color: #8b8578 }
  .accent { color: #4f46e5 }
  .num { position:absolute; right: 84px; bottom: 42px; font-size: 15px; color:#a9a49a;
         font-variant-numeric: tabular-nums; letter-spacing: .1em }
  .foot { position:absolute; left: 84px; bottom: 42px; font-size: 14px; color: #b0aba1; letter-spacing:.04em }
  .card { background:#fff; border:1px solid #e8e4db; border-radius: 18px; padding: 26px 28px;
          box-shadow: 0 1px 0 rgba(20,22,28,.03) }
  .chip { display:inline-flex; align-items:center; gap:8px; background:#f1eefb; color:#4b3fc4;
          border-radius: 999px; padding: 8px 16px; font-size: 15px; font-weight: 520 }
  svg { display:block }
  .mono { font-variant-numeric: tabular-nums }
</style>
<script>
  window.addEventListener('load', () => { document.fonts && document.fonts.ready.then(() => document.body.setAttribute('data-ready','1')) })
</script>
</head><body>
<div class="slide">{body}</div>
</body></html>
"""


def chip_svg():
    """Abstract accelerator die diagram for slide 1."""
    cells = []
    for r in range(4):
        for c in range(4):
            x = 78 + c * 34
            y = 78 + r * 34
            cells.append(
                f'<rect x="{x}" y="{y}" width="26" height="26" rx="4" fill="#e6e2f7" stroke="#cfc7f0"/>'
            )
    return f"""
<svg width="470" height="470" viewBox="0 0 470 470">
  <defs>
    <linearGradient id="sub" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6f4ee"/><stop offset="1" stop-color="#e9e5db"/>
    </linearGradient>
    <linearGradient id="die" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a2f3d"/><stop offset="1" stop-color="#171a23"/>
    </linearGradient>
  </defs>
  <rect x="10" y="10" width="450" height="450" rx="26" fill="url(#sub)" stroke="#ddd8cc"/>
  <rect x="52" y="52" width="366" height="366" rx="16" fill="url(#die)"/>
  <rect x="66" y="66" width="338" height="338" rx="12" fill="none" stroke="#3a4152"/>
  <g>{''.join(cells)}</g>
  <rect x="216" y="196" width="60" height="60" rx="6" fill="#4f46e5" opacity=".92"/>
  <rect x="216" y="196" width="60" height="60" rx="6" fill="none" stroke="#8f88f7"/>
  <text x="246" y="234" text-anchor="middle" font-size="13" fill="#fff" font-family="Inter, Arial" font-weight="600">SM</text>
  <rect x="430" y="80" width="18" height="120" rx="4" fill="#d9d3c5"/>
  <rect x="430" y="240" width="18" height="120" rx="4" fill="#d9d3c5"/>
</svg>"""


SLIDES = {}

SLIDES["s1"] = f"""
  <div style="width:760px; padding-top:34px">
    <div class="kicker"><i></i> Lecture 04 · Accelerated computing</div>
    <h1 style="margin-top:26px">GPU workflow:<br><span class="accent">from CPU to Tensor Core</span></h1>
    <div style="margin-top:34px; font-size:17px; font-weight:620; letter-spacing:.04em; color:#8b8578">GOALS</div>
    <ul style="list-style:none; margin-top:14px; display:grid; gap:13px">
      <li>◇ &nbsp;Distinction between GPU &amp; CPU</li>
      <li>◇ &nbsp;Know GPU components</li>
      <li>◇ &nbsp;Understand Memory &amp; Thread hierarchy</li>
      <li>◇ &nbsp;Mental model GPU workflow</li>
    </ul>
    <div class="chip" style="margin-top:32px">Don't worry, no code in presentation.</div>
  </div>
  <div style="flex:1; display:flex; align-items:center; justify-content:center">{chip_svg()}</div>
  <div class="foot">GMT20261106-195021 · Recording 1600x720</div>
  <div class="num">01</div>
"""

SLIDES["s2"] = """
  <div style="width:100%; padding-top:26px">
    <div class="kicker"><i></i> Mental model</div>
    <h1 style="margin-top:22px; font-size:50px">Two hierarchies, one mental model</h1>
    <div style="display:flex; gap:28px; margin-top:44px">
      <div class="card" style="flex:1; min-height:300px">
        <h2>Memory hierarchy</h2>
        <p class="muted" style="margin-top:6px; font-size:17px">The hardware side — where bytes live.</p>
        <div style="margin-top:26px; display:grid; gap:10px">
          <div style="height:26px; width:60%; background:#4f46e5; border-radius:6px"></div>
          <div style="height:26px; width:74%; background:#7a6cf0; border-radius:6px"></div>
          <div style="height:26px; width:88%; background:#b3aaf7; border-radius:6px"></div>
          <div style="height:26px; width:100%; background:#e2ddfb; border-radius:6px"></div>
        </div>
        <p style="margin-top:22px; font-size:16px" class="muted">Small &amp; fast → large &amp; slow</p>
      </div>
      <div class="card" style="flex:1; min-height:300px">
        <h2>Thread hierarchy</h2>
        <p class="muted" style="margin-top:6px; font-size:17px">The programming side — who runs it.</p>
        <div style="margin-top:26px; display:flex; align-items:flex-end; gap:14px">
          <div style="width:56px; height:56px; border:1.5px solid #cfc7f0; border-radius:8px"></div>
          <div style="width:86px; height:86px; border:1.5px solid #a79bf0; border-radius:10px"></div>
          <div style="width:126px; height:126px; border:1.5px solid #7a6cf0; border-radius:12px"></div>
          <div style="width:166px; height:166px; border:1.5px solid #4f46e5; border-radius:14px"></div>
        </div>
        <p style="margin-top:22px; font-size:16px" class="muted">Thread → warp → block → grid</p>
      </div>
    </div>
  </div>
  <div class="foot">GMT20261106-195021 · Recording 1600x720</div>
  <div class="num">02</div>
"""

SLIDES["s3"] = """
  <div style="width:100%; padding-top:26px">
    <div class="kicker"><i></i> Memory hierarchy</div>
    <h1 style="margin-top:22px; font-size:50px">Closer memory is faster memory</h1>
    <p class="muted" style="margin-top:14px; font-size:19px">Capacity shrinks by orders of magnitude. Bandwidth grows the other way.</p>
    <div style="margin-top:40px; display:grid; gap:18px">
      <div style="display:flex; align-items:center; gap:22px">
        <div style="width:220px; font-size:20px; font-weight:600">Registers</div>
        <div style="height:34px; width:13%; background:#4f46e5; border-radius:6px"></div>
        <div class="mono" style="font-size:17px; color:#5d6068">256 KB / SM · ~20 TB/s</div>
      </div>
      <div style="display:flex; align-items:center; gap:22px">
        <div style="width:220px; font-size:20px; font-weight:600">Shared memory</div>
        <div style="height:34px; width:22%; background:#6a5cf0; border-radius:6px"></div>
        <div class="mono" style="font-size:17px; color:#5d6068">228 KB / SM · ~19 TB/s</div>
      </div>
      <div style="display:flex; align-items:center; gap:22px">
        <div style="width:220px; font-size:20px; font-weight:600">L2 cache</div>
        <div style="height:34px; width:46%; background:#9a8ff4; border-radius:6px"></div>
        <div class="mono" style="font-size:17px; color:#5d6068">60 MB total · ~7 TB/s</div>
      </div>
      <div style="display:flex; align-items:center; gap:22px">
        <div style="width:220px; font-size:20px; font-weight:600">Global (HBM)</div>
        <div style="height:34px; width:100%; background:#dcd7fa; border-radius:6px"></div>
        <div class="mono" style="font-size:17px; color:#5d6068">80 GB · ~3 TB/s</div>
      </div>
    </div>
    <div class="chip" style="margin-top:44px">Rule of thumb: move data closer before you compute.</div>
  </div>
  <div class="foot">GMT20261106-195021 · Recording 1600x720</div>
  <div class="num">03</div>
"""

SLIDES["s4"] = """
  <div style="width:100%; padding-top:26px">
    <div class="kicker"><i></i> Thread hierarchy</div>
    <h1 style="margin-top:22px; font-size:50px">32 threads at a time</h1>
    <div style="display:flex; gap:40px; margin-top:48px; align-items:flex-start">
      <div style="flex:1">
        <div style="border:1.5px solid #ddd8f5; border-radius:16px; padding:22px">
          <div style="font-size:15px; letter-spacing:.12em; color:#8b8578; font-weight:600">GRID</div>
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-top:16px">
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
            <div style="border:1.5px solid #c9c0f2; border-radius:10px; height:64px"></div>
          </div>
        </div>
        <p class="muted" style="margin-top:16px; font-size:16px">Blocks are scheduled independently across SMs.</p>
      </div>
      <div style="flex:1">
        <div style="border:1.5px solid #a79bf0; border-radius:14px; padding:18px">
          <div style="font-size:15px; letter-spacing:.12em; color:#6b5fd0; font-weight:600">BLOCK</div>
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-top:14px">
            <div style="background:#4f46e5; border-radius:8px; height:44px"></div>
            <div style="background:#4f46e5; border-radius:8px; height:44px"></div>
            <div style="background:#6a5cf0; border-radius:8px; height:44px"></div>
            <div style="background:#6a5cf0; border-radius:8px; height:44px"></div>
            <div style="background:#6a5cf0; border-radius:8px; height:44px"></div>
            <div style="background:#7a6cf0; border-radius:8px; height:44px"></div>
            <div style="background:#9a8ff4; border-radius:8px; height:44px"></div>
            <div style="background:#9a8ff4; border-radius:8px; height:44px"></div>
          </div>
        </div>
        <p class="muted" style="margin-top:16px; font-size:16px">A block shares one pool of shared memory.</p>
      </div>
    </div>
    <div style="margin-top:34px; display:flex; gap:14px; align-items:center; font-size:19px; color:#3d3f47">
      <span style="background:#f1eefb; color:#4b3fc4; border-radius:8px; padding:8px 14px; font-weight:600">warp = 32 threads</span>
      <span style="color:#b0aba1">·</span>
      <span>one instruction, 32 lanes</span>
    </div>
  </div>
  <div class="foot">GMT20261106-195021 · Recording 1600x720</div>
  <div class="num">04</div>
"""

SLIDES["s5"] = """
  <div style="width:100%; padding-top:26px">
    <div class="kicker"><i></i> Takeaway</div>
    <h1 style="margin-top:22px; font-size:50px">Why the mental model matters</h1>
    <div style="display:flex; gap:22px; margin-top:46px">
      <div class="card" style="flex:1; min-height:250px">
        <div class="accent mono" style="font-size:15px; letter-spacing:.12em; font-weight:700">01</div>
        <h2 style="margin-top:16px">Occupancy</h2>
        <p style="margin-top:10px; font-size:17px">Enough resident warps to hide memory latency.</p>
      </div>
      <div class="card" style="flex:1; min-height:250px">
        <div class="accent mono" style="font-size:15px; letter-spacing:.12em; font-weight:700">02</div>
        <h2 style="margin-top:16px">Coalescing</h2>
        <p style="margin-top:10px; font-size:17px">Adjacent threads reading adjacent addresses.</p>
      </div>
      <div class="card" style="flex:1; min-height:250px">
        <div class="accent mono" style="font-size:15px; letter-spacing:.12em; font-weight:700">03</div>
        <h2 style="margin-top:16px">Reuse</h2>
        <p style="margin-top:10px; font-size:17px">Stage the tile in shared memory, then compute.</p>
      </div>
    </div>
    <p style="margin-top:44px; font-size:21px; color:#3d3f47">Hardware first, then the software looks obvious.</p>
  </div>
  <div class="foot">GMT20261106-195021 · Recording 1600x720</div>
  <div class="num">05</div>
"""


def main():
    for name, body in SLIDES.items():
        html = BASE.replace("{body}", body)
        page = OUT / f"{name}.html"
        page.write_text(html)
        subprocess.run(
            [
                "chromium",
                "--headless",
                "--no-sandbox",
                "--disable-gpu",
                "--hide-scrollbars",
                "--force-device-scale-factor=1",
                "--window-size=1600,720",
                "--virtual-time-budget=3000",
                f"--screenshot={OUT / (name + '.png')}",
                page.as_uri(),
            ],
            check=True,
            capture_output=True,
        )
        print("rendered", name)


if __name__ == "__main__":
    main()
