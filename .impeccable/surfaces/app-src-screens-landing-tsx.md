---
version: 1
slug: "app-src-screens-landing-tsx"
primary_target: "app/src/screens/Landing.tsx"
related_targets: []
---

# Sardi Sahayak landing page — surface brief

Scope: the product landing page at `#/about` inside the same app (shares fonts, tokens, skyline, live weather, the real parser). Mode: Persuade.
Audience and job: hackathon judges and first-time visitors; understand in seconds what Sardi Sahayak does and why it matters, then open the reporter, volunteer or control-room screen.
Proof on hand: the working app itself (parser, time-to-danger model, escalation rules). No testimonials, impact numbers or partners; the AWS backend is planned and labelled as such; demo data stays labelled.
Constraints: Hindi/English toggle complete in both directions; game styling never makes a rescue feel like a toy; hash routing, so in-page jumps scroll instead of changing the hash.

## Direction contract

THESIS: One rescue is a four-level journey across a pixel map of Delhi at night: Report, Dispatch, Escalate, Shelter. The page refuses the SaaS hero with a phone mockup and three feature cards.

OWN-WORLD: The app's lamp ramp on night ground (#17130f to #fff1b8), ember for urgency, frost-grey newsprint for proof panels, cold blue only for temperature and frost. Pixelify Sans for level numerals and short labels, Tiro Devanagari Hindi for headlines, Hind for body. Lamp sprites as level nodes, a dotted pixel path between them, the Delhi skyline and kohra fog.

STORY: The visitor reads what the line does, watches a lamp walk the four levels, tries a real Hindi sentence and sees what Sahayak understood and how long the person has, sees the escalation chain and the honest AWS plan, then presses start into one of the three screens.

FIRST VIEWPORT: Left: Hindi wordmark headline, one English line, "Open the app" primary and "See how a rescue works" secondary. Right (below on phones): the level-select map, four lamp nodes on a stepped path with a lamp travelling between them, the skyline along the foot.

FORM: Game level-select map, candidate 3 of my grounded list (dealt structures 5, 1, 3; the user locked candidate 3). seed:2fdc9961398f90d1

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
