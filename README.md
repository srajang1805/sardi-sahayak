# Sardi Sahayak · सर्दी सहायक

**A Hindi voice line for Delhi's cold nights.** You walk past someone sleeping out in the cold and want to help. Open one link, say what you saw in Hindi or English, and the nearest volunteer with a blanket is alerted. Nobody asks for your name or number.

**Live:** [sardi-sahayak.amplify.app](https://sardi-sahayak.amplify.app)

Built by **Team Hajmola** (Srajan Gupta, Yash Kumar, Ojas Kasana, Vishakha Kumari) for **WeMakeDevs Winter Hacks with AWS**.

> Volunteers, blanket stock and free shelter beds are **simulated demo data**, and the app labels them that way wherever they appear. Shelter locations are samples.

---

## What it does

### For the passerby (`/#/report`)
- **Hindi or English, by voice.** Sahayak asks which language, then answers out loud in a voice from Amazon Polly. Hold the button and speak, or type if you can't.
- **Understands messy speech.** It picks out the place, how many people, who they are (elderly, a child, a family), whether they have a blanket, and whether it sounds like a medical emergency. Misspelled places still work: "kashmiri get" is found as Kashmere Gate, "chandni chok" as Chandni Chowk.
- **Exact GPS, if you're there.** One tap sends your exact location instead of a landmark.
- **One photo, with consent.** It helps the volunteer recognise the person, and it's deleted when the rescue closes.
- **Food in one tap.** Bring it yourself, ask a volunteer, or none needed.
- **Medical emergencies go to 112 first.**
- **"I need a bed tonight."** The same voice page finds the nearest night shelter with free beds, and the route there.

### For the volunteer (`/#/volunteer`)
- A map with every place labelled, then the rescue card: the photo first, the place, the distance and the walking time.
- **Time before danger:** an estimate of how long this person has before the cold becomes seriously risky (see [the estimate](#how-the-time-before-danger-estimate-works)).
- **Listen** reads the whole alert aloud, so eyes stay on the road.
- **One tap claims it**, so no two volunteers go to the same person. One more tap records the outcome (blanket given, taken to a shelter, handed to 112, and so on), and blanket stock goes down.
- Navigation buttons open the route to the person and to the nearest shelter.

### For the coordinator (`/#/control`, needs a PIN)
- Every rescue, sorted by time left.
- **Escalation:** if nobody claims a rescue, the next nearest volunteer is alerted, and then it goes to the coordinator. A claim left open too long is flagged too.
- One-tap assign to a free volunteer (nearest first), release a claim, or close with an outcome.
- A timeline of every step, blanket stock at each pickup point, and free beds per shelter.

---

## How it works

```mermaid
flowchart LR
  P[Passerby's phone] -- speech to text in the browser --> R[Reporter page]
  R -- /api/report --> API[Hono API on Amplify Gen 3]
  API -- places it doesn't know --> LOC[Amazon Location Service]
  API -- spoken replies --> POLLY[Amazon Polly]
  API <--> DB[(Postgres on Amplify Gen 3)]
  API -- live state --> V[Volunteer phones]
  API -- live state --> C[Control room]
```

- **One AWS Amplify Gen 3 app** serves the React site, the `/api` server and a Postgres database.
- **Amazon Polly** (Kiara, generative, Hindi and Indian English) speaks every reply. The fixed greetings are rendered once ahead of time (`scripts/voice-greetings.ts`); everything else is spoken on demand through `/api/speak`.
- **Amazon Location Service** (`SearchText`, limited to Delhi) finds places that aren't in the app's own list of Delhi landmarks and their common misspellings.
- **Least privilege:** the server runs under a narrow IAM role that can call only Polly and Location in `ap-southeast-2`, plus what Amplify needs for logs and the database.
- **Live weather** (temperature and wind in central Delhi) comes from Open-Meteo, which needs no key.
- **Speech to text** uses the browser's built-in speech recognition, which works best in Chrome on Android.
- **Reading the report** is rule-based (`src/api/agent.ts`). It returns the same fields a language model would, so swapping in Amazon Bedrock is a one-module change. We planned Bedrock for this, but its quotas are zero on our account, so the rules stay for now.

### Privacy
- The reporter's identity is never collected or shown.
- An unclaimed rescue's exact spot and the reporter's words never leave the server. The volunteer who claims it and the coordinator see them.
- The photo is visible to on-duty volunteers while nobody has claimed the rescue, then only to whoever claimed it and the coordinator. It is deleted when the rescue closes.
- Every database table has row level security on and no browser access: only the app's own server reads and writes them.

### How the "time before danger" estimate works
It's a triage heuristic for ordering rescues, **not medical advice**, and the screens say so. From `src/api/risk.ts`:
1. Feels-like temperature from air temperature and wind, using the wind-chill index of Environment Canada and the US National Weather Service.
2. A base window that doubles for every 4 °C warmer (1 hour at 2 °C, 2 hours at 6 °C, 4 hours at 10 °C), kept between 30 minutes and 8 hours.
3. Shorter for those most at risk: elderly or a child ×0.6, a family ×0.75, no blanket ×0.6.
4. A medical emergency gets no window: 112 comes first.

---

## Run it locally

You need Node.js 22 or later.

```bash
npm install
VITE_API=mock npm run dev
```

With `VITE_API=mock`, everything runs in the browser against seeded demo data, with no AWS account needed. Then open:
- `http://localhost:5173/#/report` for the passerby
- `http://localhost:5173/#/volunteer` for a volunteer
- `http://localhost:5173/#/control` for the control room

Without `VITE_API=mock`, the app talks to the real `/api` server, which needs the Amplify Gen 3 backend (Postgres) and AWS credentials for Polly and Location.

### Configuration
| Name | Kind | What it does |
|---|---|---|
| `CONTROL_PIN` | Amplify secret | The PIN for the control room and for resetting the night's data. |
| `POLLY_REGION` | Environment variable (optional) | The region for Polly; `ap-southeast-2` by default. |
| `VITE_API` | Build-time variable | `mock` builds the browser-only demo. Leave it unset to use `/api`. |

### Deploy
```bash
aws amplifygen3 deploy     # deploys the preview environment
```
Pushing to `main` deploys production. Database changes are SQL files in `migrations/`.

---

## Project layout

```
src/
  screens/        Reporter, Volunteer and Control; mock/ holds the landing page
  components/     the map (Leaflet), the photo and food panels, shared UI
  api/
    core.ts         every rule of a rescue: report, claim, escalate, close
    agent.ts        reads a report: place, people, blanket, emergency
    places.ts       Delhi landmarks and their spelling variants
    risk.ts         the time-before-danger estimate
    escalation.ts   who is alerted next, and distances
    mock.ts         the browser-only demo
    remote.ts       the client for the real /api
  lib/            Hindi and English text, and hooks (weather, speech, GPS)
server/           the Hono API: state, Polly voice, Amazon Location search
migrations/       Postgres schema
scripts/          renders the fixed Polly greetings
```

## Known limits
- Volunteers, blanket stock and free beds are simulated. A real launch would take them from a partner group and from the city's shelter data.
- Speech recognition depends on the browser.
- Reports are read with rules, not a language model (see above).
- Delhi only.
