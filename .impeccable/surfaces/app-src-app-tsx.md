---
version: 1
slug: "app-src-app-tsx"
primary_target: "app/src/App.tsx"
related_targets: []
---

# Sardi Sahayak app — surface brief

Scope: the whole web app (one Vite + React app, three routes): `/` reporter (Phone A), `/volunteer` (Phones B, C), `/control` (laptop control room). Mode: Operate.
Audience and job: see PRODUCT.md. The golden path: speak, Hindi reply, pin on volunteer map within 3 s, Claim, stock drops by one.
Constraints: Hindi/English toggle on every screen; SIMULATED labels on bed counts, volunteers and stock; exact location hidden until claimed; mock API with the same interface as the planned AWS API, synced across tabs on one device.
Open decisions: real map tiles (Amazon Location) replace the pixel map later; web push is optional.

## Direction contract

THESIS: Sardi Sahayak is the lamp-lit moongphali cart on a cold Delhi night: every rescue is a lamp someone has to walk to. It refuses the category default of a white map app with blue pins and a bottom sheet.

OWN-WORLD: Night ground #17130f with a cooler fog tint for the map; one 7-step lamp ramp (#fff1b8 flame, #f2a93b glow, #c98a4b peanut shell, #8f5c2b roast, #4a3c2c, #2a221a, #17130f) as the only tones, plus ember #e0482a for urgent state, frost #d3d5cf for newsprint cards, and a cold #7fb3d5 for temperature only. Hindi newsprint cards (Tiro Devanagari Hindi headlines on frost-grey paper with a dashed tear edge), Hind for all UI text, Pixelify Sans only for short Latin labels, numbers and timers at whole-pixel sizes. Pixel sprites: lamps, bundles, the map's 4 px grid.

STORY: A passerby holds one big button, speaks Hindi, sees the transcript and hears the reply, and is told a volunteer is on the way. A volunteer sees a new lamp light up on the pixel map of Delhi, opens its newsprint card, taps Claim, and watches one blanket bundle empty. The coordinator sees every lamp, every escalation step and who claimed what, and can reset the demo.

FIRST VIEWPORT: Volunteer phone: 56 px dark top bar (name in Hind bold, pixel lamp temperature badge, EN/हिं toggle). Pixel map of central Delhi fills about 40% of the height with lamps sized by urgency. Below it the active rescue's newsprint card with state band, Hindi headline, distance and timer, and a full-width Claim button, then the blanket stock strip. Reporter phone: the whole viewport is one hold-to-speak lamp button, transcript and reply above it.

FORM: Candidate 7 of my grounded list (the moongphali cart), seed:23e04c04450d010c. Raises: one fixed tonal ramp (zone sheets); urgency as glow size on a fixed 3-step scale (star atlas); states as printed marks, stamp on claim and strike-through on close (centre rail); pixel type only at whole-pixel sizes (bitmap specimen); a changed rescue stays highlighted until seen (gate board).

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
