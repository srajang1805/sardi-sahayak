# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React + TypeScript, built as a static site and hosted on AWS Amplify. It installs as a PWA (added to the home screen) so it opens full screen on phones. The backend (API Gateway, Lambda, Step Functions, DynamoDB, Transcribe, Bedrock via Strands Agents, Polly, Location Service) is built separately. Until it exists, the frontend runs against an in-browser mock API with the same interface.

## Users

1. **Passerby (reporter), Phone A:** someone walking through Delhi on a cold night who sees a person sleeping outside. They are outdoors, cold, one-handed, possibly on mobile data, and have about 30 seconds of patience. Job: report where the person is by speaking Hindi or Hinglish and get confirmation that help is coming.
2. **Person who needs a bed tonight:** uses the same voice page and wants the nearest night shelter with space and how to get there.
3. **Volunteer, Phones B and C:** members of a blanket-drive group with blankets at pickup points. Job: see new rescues on a map, claim one, take a blanket, and mark "reached shelter."
4. **Coordinator (control room, laptop):** watches every rescue and escalation, and resets the demo between takes.

Secondary audience: hackathon judges (WeMakeDevs Winter Hacks with AWS), who see the product only through a recorded demo video under 3 minutes.

## Product Purpose

Sardi Sahayak ("winter helper") is a Hindi voice line for Delhi's coldest nights. A passerby reports someone sleeping out in the cold, and the nearest volunteer with a blanket is dispatched, with escalation to the next volunteer until someone confirms the person reached a shelter. Success: a report becomes a claimed rescue within seconds, every rescue ends at a shelter or is escalated, and nobody is forgotten.

## Positioning

The person who benefits is usually not the one holding the phone. Any passerby can report in their own spoken Hindi, and an escalation chain keeps each rescue open until a volunteer confirms a shelter bed. Delhi's existing tools (the DUSIB Rain Basera app and the 14461 helpline) don't combine voice reporting, volunteer dispatch with blanket stock, and escalation.

## Operating Context

- Reporter: outdoors at night, cold hands, a phone held one-handed, street noise, mobile data.
- Volunteers: moving between pickup points and locations across central Delhi (ITO, Kashmere Gate, Nizamuddin, AIIMS, Connaught Place).
- Demo: three phones plus a laptop, screen-recorded for a 3-minute video. A hidden "Reset demo" control restores the seeded state.

## Capabilities and Constraints

- Screens: reporter voice page ("hold to speak," live transcript, spoken Hindi reply), "need a bed" path, volunteer app (map, rescue cards, Claim, blanket stock, "reached shelter"), control room (all rescues, escalation timeline, reset).
- A claim succeeds exactly once; a second volunteer sees "already claimed."
- Escalation timer is 30 s in the demo and 15 min in real use.
- A volunteer sees the exact location only after claiming; the reporter's identity is never shown to volunteers.
- UI language: a toggle between Hindi (Devanagari) and English, and both directions must be complete.
- Shelter locations are real (DUSIB list). Free bed counts are simulated and must be labelled SIMULATED wherever shown.
- Seeded volunteers and blanket stock are simulated and labelled as demo data.
- No SMS (India requires DLT registration). Alerts are in-app, with web push as optional.

## Brand Commitments

- Name: Sardi Sahayak (सर्दी सहायक).
- Binding theme from the user: creative, winter, Delhi-style, 2D retro video-game look, applied as **light theming** (pixel type, borders, a few sprites) on a usable app layout. The app is serious: game styling must never make a real rescue feel like a toy or hide an action.

## Evidence on Hand

- Hackathon plan and AWS build guide: https://claude.ai/artifact/SbRJuPTfEGMEoZ6arqVJfM
- No logo, photography, or real volunteer data yet. Don't invent testimonials, impact numbers, or partner organizations.

## Product Principles

1. The golden path (speak, reply, pin, claim, stock goes down) must work flawlessly on a phone before anything else.
2. Honest data: whatever is simulated is labelled as simulated.
3. Dignity of the person in the cold: never show faces, names, or exact locations to anyone who hasn't claimed the rescue.
4. One-handed, cold-handed, noisy-street usability for the reporter.
5. Every rescue ends somewhere: claimed and closed, or visibly escalated.

## Accessibility & Inclusion

- Hindi and English with a toggle; reporter UI usable with one thumb and large touch targets.
- High contrast at night, readable outdoors; a pixel display font is used only for short labels, never for body text or transcripts.
- Respect reduced-motion preferences.
