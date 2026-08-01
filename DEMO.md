# Selene: demo script & submission kit

## The pitch (45 seconds, use for video voiceover AND live presentation)

> Selene is the data layer for women's health.
>
> A hardware wave just arrived. The FDA authorized the first home ultrasound
> in November; the US rollout began this year. Smart rings track temperature
> and heart rate every night. These devices collect data. None of them help a
> woman understand what is happening in her body.
>
> The gap is expensive. When an ultrasound finds a cyst today, the standard of
> care is "come back in 3 months." In that window it can grow and twist the
> ovary, and torsion can cost her the ovary and her fertility. Endometriosis
> takes 7 years on average to diagnose. PCOS affects 1 in 10 women and still
> gets missed, because a single test cannot be separated from normal cycle
> variation. The signal only exists in frequent data.
>
> Selene fuses the new device streams: home ultrasound, hormone strips, ring
> temperature and heart rate, into one FHIR record on Medplum. It reads every
> value against her own cycle and her own baseline, catches the pattern that
> matters, like a cyst that persists and grows instead of resolving, and hands
> her doctor a longitudinal record instead of a snapshot.
>
> The devices exist. The data layer does not. That is Selene.

## 60-second video (shot list. Record with QuickTime screen recording, phone frame fills screen)

| Time | Shot | Say |
|------|------|-----|
| 0:00–0:18 | Scan tab: tap Start guided scan. LET THE APP'S OWN VOICE PLAY (sound on): setup diagrams → spoken steering → capture with calipers | Only one line from you, over the intro: "This is Selene, the data layer for women's health. Home ultrasounds and smart rings just arrived. Selene is what makes their data mean something." Then let Selene's voice carry it. |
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

Selene is the data layer for women's health, built on Medplum. A hardware wave
just arrived (FDA-authorized home ultrasound, smart rings, at-home hormone
strips) but the devices only collect data; they don't help women understand
their bodies. Selene fuses those streams into one LOINC-coded FHIR record on
Medplum (1,400+ observations, seeded and written live from the app) and reads
every value against the user's own cycle and baseline. That is how it
distinguishes a normal functional cyst from a dangerous persistent one by
watching it across cycles, catching in weeks what "come back in 3 months"
misses (PCOS: 1 in 10 women, endometriosis: 7 years to diagnosis on average;
both hide in single-snapshot testing). The voice agent (Deepgram) talks her
through scanning herself at home; the analysis engine flags pattern breaks
and generates a doctor-ready FHIR referral bundle so clinicians see six
months of context instead of one snapshot. A Medplum Bot mirrors the
classification server-side, raising a Flag and an urgent ServiceRequest when
a cyst stops behaving.

## Sponsor usage (judging criterion #2)

- **Medplum (core)**: hosted FHIR datastore; Patient + 1,100 LOINC-coded
  Observations; live reads (cursor pagination) and live writes from the app;
  Bot + Subscription for server-side cyst-watch automation (Flag +
  ServiceRequest); referral report as shareable FHIR record.
- **Deepgram (secondary)**: voice daily check-in; voice-guided scan flow.
- Stedi/Moss: not used (deliberate focus).

## Key numbers for Q&A

- 1 in 10 women affected by PCOS; ~1 in 10 by endometriosis. Endometriosis
  takes ~7 years on average to diagnose.
- Ovarian torsion is a surgical emergency; a lost ovary means lost fertility
  on that side. The "3-month follow-up" window is exactly where the risk sits.
- Demo dataset: 180 days, 6 cycles, 1,400+ FHIR observations (hormones, serial
  ultrasound, ring temperature + resting HR), 2 cyst storylines.
- Flag fired June 10, about 7 weeks before a "3-month follow-up" would happen.
- Pulsenmore: FDA De Novo authorization Nov 2025, US rollout began Q1 2026,
  200,000+ home scans internationally. Self-scan vs clinic agreement ρ=0.86.
- Ring temperature is biphasic (+0.5-0.6°F after ovulation): third independent
  ovulation signal alongside LH surge and cycle timing.
