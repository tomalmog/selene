# Selene: demo script & submission kit

## The pitch (60 seconds, use for video voiceover AND live presentation)

> Selene is continuous health monitoring for women. We help women understand
> their bodies. A woman's hormones, ovaries, and cysts change dramatically
> across her cycle, but medicine measures them in one-off snapshots read
> against population averages. That's why conditions affecting 1 in 10 women,
> like PCOS and endometriosis, take years to diagnose, and why the standard of
> care for an ovarian cyst is "come back in 3 months and we'll see." The
> hardware to fix this finally exists, at-home ultrasound devices and hormone
> tests, but the intelligence layer doesn't. With Selene, a woman scans and
> tests at home in minutes, guided by voice, and every result is interpreted
> against her cycle and her own baseline. The app tells her in plain language
> what's normal, catches what isn't, like a cyst that persists and grows
> instead of resolving on its own, and sends her to a doctor only when it
> matters, carrying a complete longitudinal record her OB/GYN can actually
> use. Continuous glucose monitoring transformed diabetes care; Selene is
> doing the same for the half of the population medicine measures least.

## 60-second video (shot list. Record with QuickTime screen recording, phone frame fills screen)

| Time | Shot | Say |
|------|------|-----|
| 0:00–0:18 | Scan tab: tap Start guided scan. LET THE APP'S OWN VOICE PLAY (sound on): setup diagrams → spoken steering → capture with calipers | Only one line from you, over the intro: "This is Selene. A phone ultrasound, and an agent that talks you through scanning yourself at home." Then let Selene's voice carry it. |
| 0:18–0:30 | Trends screen, point at cyst chart | "Six months of home scans. The green cysts? Normal. They come and go with her cycle. Doctors can't tell them apart from one scan. Selene watches them over time." |
| 0:30–0:38 | Same chart, trace the red line | "This one is different. It survived her period and kept growing. The standard of care is 'come back in 3 months.' Selene caught it in June." |
| 0:38–0:46 | Insights alert card → tap Prepare doctor visit | "Selene explains it calmly, and only sends her to the doctor when it actually matters." |
| 0:46–0:55 | Report screen scroll | "It generates a referral report, 6 months of context instead of one snapshot, every data point a FHIR observation living in Medplum." |
| 0:55–1:00 | Scan save screen (flag raised card) | "Selene. Understand your body. Built on Medplum and Deepgram." |

Post UNLISTED→PUBLIC on YouTube ASAP. People's Choice counts views at 5:00pm.

## Live judge demo (2 min walkthrough)

1. Today: "Day 28 · Luteal phase. Greeting, her numbers vs yesterday, one flag."
2. Check-in: tap symptoms → Sync scan → Save → "2 new FHIR observations written
   to Medplum". THEN show the same observations in app.medplum.com (real FHIR!).
3. Trends: the two-cyst chart. Tell the functional vs pathological story.
4. Insights: the June 10 flag: "caught 2 months before the 3-month follow-up."
5. Report: "this is what her OB/GYN gets" + Data provenance card (Live · Medplum FHIR).
6. Close: "1,100 LOINC-coded observations in Medplum, the first longitudinal
   women's-health dataset grows with every user."

## Submission form blurb (short)

Selene is continuous health monitoring for women, built on Medplum. Home
ultrasound + hormone tests generate daily FHIR observations; Selene's engine
interprets every result against the user's cycle and personal baseline instead
of population averages. It distinguishes normal functional ovarian cysts from
dangerous persistent ones by watching them across cycles, catching in weeks
what "come back in 3 months" misses, and generates a doctor-ready FHIR
referral so clinicians see six months of context instead of one snapshot.
Fewer unnecessary appointments, earlier real ones. Every data point is a
LOINC-coded FHIR resource in Medplum (1,100+ seeded and written live from the
app); a Medplum Bot watches incoming scans server-side and raises a Flag +
urgent ServiceRequest referral when a cyst breaks its pattern. Voice check-ins
and voice-guided scanning via Deepgram.

## Sponsor usage (judging criterion #2)

- **Medplum (core)**: hosted FHIR datastore; Patient + 1,100 LOINC-coded
  Observations; live reads (cursor pagination) and live writes from the app;
  Bot + Subscription for server-side cyst-watch automation (Flag +
  ServiceRequest); referral report as shareable FHIR record.
- **Deepgram (secondary)**: voice daily check-in; voice-guided scan flow.
- Stedi/Moss: not used (deliberate focus).

## Key numbers for Q&A

- 1 in 10 women affected by PCOS; ~1 in 10 by endometriosis; both take years to diagnose.
- Demo dataset: 180 days, 6 cycles, 1,097 observations, 2 cyst storylines.
- Flag fired June 10, about 7 weeks before a "3-month follow-up" would even happen.
- Home ultrasound exists today (Pulsenmore, phone-based, cleared for home use).
