# Why trackers get dropped, whether work limits help, and how to tag

Research for a one-person tracker: a kanban board (cards in columns), timers and a monthly review. Written 22 December 2026.

**How to read the tables.** "How known": *read* = read in the source; *abstract* = only the paper's summary was read; *second-hand* = only a search summary or press account; *model* = our own calculation on assumed inputs; *inferred* = our reasoning from other findings. Nothing rests on memory. "Strength" is how far to trust it *for this tracker*. A *meta-analysis* pools many studies. *d* is an effect size: about 0.2 is small, 0.5 medium.

## Short answer

- **Most people stop using trackers.** Mostly it is the effort of recording. Guilt then makes coming back harder. Keep recording nearly free and never scold for a gap.
- **Watching yourself helps a little**, more when it is written down. It can also make enjoyable things feel like work.
- **Fewer things open at once is better**, but the evidence is from judges, companies and software teams. No study tested a personal board, and none supports 9, 4 or 3 in particular.
- **Keep the limits hard for starting work, never for capturing a thought.** Overflow goes to a "Later" list.
- **Keep project + detail.** Suggest old tags while typing, and allow merging duplicates.
- **To choose skills, count what blocked the work**, across how many projects, and compare the cost of learning with the time it would save.
- **Monthly review:** a few numbers against last month, four questions, one if-then plan. No score, no streak.

## 1. Why people stop, and what keeps them

| Finding | Sample and limits | How known | Strength |
|---|---|---|---|
| Median share still using an app after 30 days: 3.3% | 93 mental-health Android apps; phone-usage panel | read, [Baumel 2019](https://doi.org/10.2196/14567) | Moderate; other kind of app |
| 43% dropped out of chronic-disease apps (95% range 29–57) | 17 studies that differed enormously | read, [Meyerowitz-Katz 2020](https://www.jmir.org/2020/9/e20283/) | Weak |
| Half stopped logging within 30 days | 11,651 users, free activity programme | abstract, [Guertler 2015](https://doi.org/10.2196/jmir.4339) | Moderate |
| 74% still tracking at 100 days, 16% at 320 | 711 people *given* a step tracker | abstract, [Hermsen 2017](https://doi.org/10.2196/mhealth.7311) | Moderate; automatic recording |
| 2.6% became active users | 189,770 downloads of a food-photo diary | read, [Helander 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4004142/) | Moderate |
| Over 75% of longer-term users came back after 30+ idle days | Over a million users, one activity app | read, [Lin 2018](https://arxiv.org/abs/1802.08972) | Moderate |
| Effort of collecting data was the top reason to quit: activity 46%, location 43%, money 57% | Online survey; 68, 42 and 56 people; self-report | read, [Epstein 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5428074/) | Moderate |
| "Nearly half" of lapsed step-tracker users felt guilt or frustration | 141 lapsed users | read, [Epstein, lapses](https://homes.cs.washington.edu/~jfogarty/publications/ubicomp2016.pdf) | Moderate |

People lapse in four ways: they forget, the tool needs upkeep, they skip an awkward entry, or they pause on purpose, such as for a holiday ([Epstein 2015](https://homes.cs.washington.edu/~jfogarty/publications/ubicomp2015.pdf), read). Not every stop is failure: some had learned what they wanted.

| What helps or hurts | Sample and limits | How known | Strength |
|---|---|---|---|
| Home-screen shortcuts raised sleep-diary completion from 73% to 92% | 22 people, 4 weeks | abstract, [SleepTight](https://doi.org/10.1145/2750858.2804266) | Weak–moderate |
| When reminders broke for 14 days, diary entries fell 11%, then recovered | 4,236 headache-diary users; natural accident | abstract, [2026](https://doi.org/10.2196/73259) | Moderate |
| Following stand-up prompts fell from 53% to 22% over 8 weeks | 54 students, points paid | read, [KAIST](https://ic.kaist.ac.kr/publications/papers/lee2025understanding.pdf) | Weak–moderate |
| Reminders got things repeated but built less habit than tying the act to an everyday event | 96 finishers, 4 weeks | read, [Stawarz 2015](https://doi.org/10.1145/2702123.2702230) | Weak–moderate |
| A shown broken streak (run of consecutive days) lowers the next try; a repair option softens this. Lab: 93% continued with an intact streak, 85% repairable, 69% broken | Seven studies, field and lab | read, [Silverman & Barasch](https://doi.org/10.1093/jcr/ucac029) | Moderate |
| Encouraging streaks did no better than encouraging a running total | 4,357 people, 30 days; under review | second-hand, [author page](https://www.katie-mehr.com/research) | Moderate–weak |
| Step goals with a few allowed "skip days" were reached on up to 40% more days | 273 randomised, 4 weeks | read, [Sharif & Shu](https://marketing.wharton.upenn.edu/wp-content/uploads/2016/10/Designing-More-Effective-Goals-by-Using-Emergency-Reserves-A-Field-Experiment.pdf) | Weak for this use |

Streaks can motivate while intact. The risk is the break. A running total cannot break.

## 2. Does watching yourself change behaviour?

| Finding | Sample and limits | How known | Strength |
|---|---|---|---|
| Prompting people to monitor progress improved goal success, d = 0.40; correcting for unpublished null results, 0.19 | Meta-analysis, 138 experiments, 19,951 people; mostly health | read, [Harkin 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/) | Strong that it helps a little |
| Written down d = 0.43, not written 0.29 | Same; comparison across studies | read, same | Moderate |
| 41% said they changed habits after using a work self-monitoring tool; 41% said they did not | 43 developers, 3 weeks, self-report | read, [Meyer 2017](https://doi.org/10.1145/3134714) | Weak |
| Measuring reduced enjoyment of colouring, walking and reading (d about 0.2 to 0.8, our calculation), while raising output | Six experiments, short term; no replication found | read, [Etkin 2016](https://marketing.wharton.upenn.edu/wp-content/uploads/2016/10/Etkin-Jordan-11-12-15-Hidden-Cost.pdf) | Moderate |
| The harm mostly vanished when reading was presented as useful learning | One of those experiments | read, same | Weak–moderate |
| Only the version stressing *distraction* raised productivity; it was more stressful, and the gain fell away when feedback was removed | 24 people, 8 weeks | read, [TimeAware](https://doi.org/10.1145/2858036.2858428) | Weak |
| Discouraging feedback: d = −0.14 against 0.33 without. Praise: 0.09 against 0.34 | Meta-analysis of feedback, 607 effects (these two splits use 470); over a third of all feedback made performance worse | read, [Kluger & DeNisi 1996](https://doi.org/10.1037/0033-2909.119.2.254) | Strong in general |
| Self-criticism went with less goal progress | Five studies, correlational | abstract, [Powers 2011](https://doi.org/10.1177/0146167211410246) | Weak–moderate |

**Motivation.** [Ryan and Deci's review](https://doi.org/10.1006/ceps.1999.1020) (read; a much-studied theory, strength moderate–strong) says interest in a task grows when feedback builds a sense of skill *and* the person feels in control. Rewards tied to performance, threats, deadlines, orders and evaluation tend to reduce it. Acting out of guilt or pride is "controlled" motivation, even when the pressure is self-made.

What this suggests (*inferred*):

- **Alarms** work as a tool the user chose and can adjust, worded neutrally.
- **Limits** are the user's own rule, editable in settings.
- **Scores and grades** are evaluation. Leave them out.
- **Blunt is fine about facts** ("6 deep hours, 14 last month"), not verdicts about the person. Being comfortable with bluntness does not show that it works.
- **Chores and cooking timers** get no target or count.

## 3. Limits on work in progress

"Work in progress" (WIP) means things started or queued and not finished.

| Finding | Sample and limits | How known | Strength |
|---|---|---|---|
| After switching to kanban with WIP limits, average time per item fell from 12 to 5 days (bugs) and 14 to 7 (features) | One company, 12,000+ items; before/after, so other causes possible | read, [Sjøberg 2012](https://www.mn.uio.no/ifi/personer/vit/dagsj/sjoberg.johnsen.solberg.ieee.sw.pdf) | Weak–moderate |
| Less WIP went with faster items, but *more* WIP went with more output | 8,000+ items, five teams; correlational | abstract, [Sjøberg 2018](https://doi.org/10.1145/3239235.3239238) | Weak; mixed |
| Judges pushed to juggle more cases took longer to finish similar caseloads | Italian courts; chance assignment of cases | read, [Coviello](https://docs.iza.org/dp5280.pdf) | Strong that juggling slows |
| Project performance rose with more projects per person, then fell; turning point about 5 (3.6–6.2) | 9,649 monthly records, one firm | read, [Colicev 2022](https://openaccess.city.ac.uk/31695/1/Colicev_Hakkarainen_Pedersen_SMJ_2022.pdf) | Moderate |
| Attention stays on an unfinished task after switching | Lab experiments | abstract, [Leroy 2009](https://doi.org/10.1016/j.obhdp.2009.04.002) | Moderate |
| Making a specific plan stopped an unfinished goal intruding on thought | Lab studies | abstract, [Masicampo 2011](https://doi.org/10.1037/a0024192) | Moderate |
| Under load, doctors picked easier cases, at a cost | Emergency department, six years | abstract, [KC and colleagues](https://doi.org/10.1287/mnsc.2019.3419) | Moderate; task-gaming risk |

**Our model** (*model*, weak): one person, 3 one-hour deep cycles a day, 5 days a week, cards averaging about 6 cycles, 10 minutes lost on returning to a different card.

| Deep cards open | Days from start to done | Time lost to switching |
|---|---|---|
| 1 | 3.9 | 2.8% |
| 3, finishing one before the next | 10.0 | 2.8% |
| 3, picking at random | 11.0 (one in ten over 21) | 12.9% |
| 9, finishing one before the next | 28.0 | 2.8% |

For the Inbox, at 3 new thoughts a day the chance of more than 9 waiting is 0.1% if cleared daily, 41% every three days and 99.7% weekly. So 9 works only with clearing every day or two.

**Hard or soft?** A *hard* limit blocks; a *soft* one warns. Phone studies point both ways: blocking cut use more than warnings but caused frustration ([36 people](https://doi.org/10.1145/3314403), abstract); mild friction beat lockouts and was accepted more often, 61% against 36% ([42 people](https://arxiv.org/abs/2401.16668), read). Optional time limits can become targets ([working paper](https://doi.org/10.2139/ssrn.4381779), second-hand). All weak for a board.

**Recommendation** (*inferred*):

| Full column | What happens |
|---|---|
| Inbox (9) | The thought is **always saved**, to Later, and the app says so. |
| Shallow (4) | The card stays put. Offer: finish one, swap one out, or keep in Later. |
| Deep (3) | Same. Mark one card as current and finish it before switching. |

Also: show each card's age; offer "Drop" so nothing is marked done just to free a slot; review Later monthly. These are guards against stale cards and fake "done"; none has been tested.

## 4. The endless Done list

- On 76% of people's best-mood workdays they had made progress; setbacks occurred on 13% ([238 people, about 12,000 diary entries](https://hbr.org/2011/05/the-power-of-small-wins); read; correlation, moderate).
- When commitment is in doubt, looking at what is done helps; when commitment is certain, looking at what remains helps more ([four studies](https://doi.org/10.1037/0022-3514.94.2.183), abstract, moderate–weak).
- People speed up near a goal ([field experiments](https://doi.org/10.1509/jmkr.43.1.39), abstract). An endless list has no finish line, so do not expect this.

No study of a done list was found, let alone one after a year. Suggestion (*inferred*): show recent finishes first, this month's count and the all-time total; let older months fold away; never draw empty days as failures.

## 5. Tags

Keep **project + free-text detail**, with at most about five active projects.

| Alternative | Verdict |
|---|---|
| Fixed category list, as in [time-use surveys](https://www.atusdata.org/atus/resources/linked_docs/Shelley_June_2005.pdf) (17 top, 105 middle, 438 detailed; trained coders; read) | Too heavy. Borrow one idea: keep the typed words and map them to categories later. |
| Several tags or facets per item | People offered tags mostly used one per item ([two studies](https://doi.org/10.1002/asi.22906), abstract). Ask for little. |
| Newport's depth question (*Deep Work*, read): how many months to train a bright graduate with no training in your field to do this task? | Useful, optionally, once per task type. |
| Focus or energy rating each hour | Optional at most. A richer hourly pop-up was called too intrusive by 45% of pilot users ([Meyer 2017](https://doi.org/10.1145/3134714), read). |
| Random "what are you doing?" sampling | Not needed; the timers already answer it. |

**Decay.** Free tags drift through synonyms, plurals and different levels of detail ([Golder & Huberman](https://doi.org/10.1177/0165551506062337), read; bookmarking sites). Two people choose the same word for a thing less than 20% of the time ([Furnas 1987](https://doi.org/10.1145/32206.32212), abstract; between people, not one person over time). A large fan archive lets volunteers link synonyms to one standard tag without erasing what was typed ([description](https://openaccess.city.ac.uk/id/eprint/25151/1/Price_ISKO19_Proof.pdf), read).

To keep them clean (*inferred*): suggest recent details under the chosen project; ignore capitals and spacing; once a month list near-duplicates and let one click merge them through an alias list, leaving old records unchanged.

## 6. Which skills are most worth learning

Record, per note, a **skill** and **"I got stuck"**. Each month, per skill, show:

| Signal | Why |
|---|---|
| Times stuck, and on how many different days | Where ability, not time, is the limit. Days stop one bad afternoon dominating. |
| Number of projects it serves | A skill's market value rises with how many other skills it combines with ([962 skills](https://arxiv.org/abs/2210.01535), abstract). Projects are only a rough stand-in. |
| Hours spent on it | How often it is used. |
| Optional: hours to learn, hours it would save a month | Payback: 15 hours to learn, saving 3 a month, repays in 5 months. |

Training designers rank tasks by difficulty, importance and frequency, the first two usually counting more ([US Department of Energy handbook](https://nuclearpowerradiation.tpub.com/hdbk1078/Select-Tasks-For-Training-19.htm), read). Applying this to one person is *inferred* and weak. The list should inform a choice, not make it: a skill never yet attempted cannot show up as "stuck".

## 7. The month-end review

| Finding | Sample and limits | How known | Strength |
|---|---|---|---|
| Feedback showing change since last time: d = 0.55 against 0.28; with a goal: 0.51 against 0.30 | Feedback meta-analysis above; across-study comparisons | read, [Kluger & DeNisi](https://doi.org/10.1037/0033-2909.119.2.254) | Moderate |
| "If X, then I will Y" plans: d = 0.36; 0.15 under the strictest correction for publication bias | 642 tests | read, [Sheeran 2024](https://doi.org/10.1080/10463283.2024.2334563) | Strong that it is small |
| Planning helps one goal but mostly not several | Two studies | abstract, [Dalton & Spiller](https://doi.org/10.1086/664500) | Moderate |
| Weekly planning cut unfinished tasks and after-work brooding | 208 employees | read, [Uhlig 2023](https://doi.org/10.1111/joop.12430) | Moderate–weak; weekly, not monthly |
| University gym visits rose 14% after a new month began | Archive data | read, [Fresh start](https://doi.org/10.1287/mnsc.2014.1901) | Moderate; effect fades |
| Self-reports rarely match logs (correlation 0.38) | Meta-analysis, media use, 106 effects | read, [Parry 2021](https://doi.org/10.1038/s41562-021-01117-5) | Strong for media use |
| Paper diaries: 90% said on time, 11% really were | 80 pain patients | read, [BMJ 2002](https://doi.org/10.1136/bmj.324.7347.1193) | Moderate |

So trust the timers over memory, and do not quietly fill gaps afterwards.

**Numbers**, each beside last month's:

1. Deep hours and days with deep work (and the user's own target, if set).
2. Hours per project, and the share that was deep.
3. Cards finished.
4. The top three stuck skills.
5. Share of eye alarms that led to a rest.

**Questions:**

1. Which finished thing was worth the most?
2. What got in the way most?
3. Which one skill is worth learning next?
4. "If ___ happens, then I will ___." One plan only.

Then tidy: merge tags; keep or drop old Later cards. Show last month's plan at the top of the next review.

## What to adopt

- One-step capture that never fails; hard limits on starting work only.
- Record time automatically; keep the hourly note short and skippable.
- Running totals, not streaks.
- Silent return after a gap: no backlog of questions, no "you missed".
- Neutral, factual wording, with change since last month.

## What to avoid

- Scores, grades, praise, scolding, streaks, red "missed" days.
- Comparisons with other people.
- Targets on free timers.
- More prompts, required ratings, a long tag form.
- Calling a skill "most valuable" as if measured.

## Could not confirm

- Any trial of limits, a done list or a monthly review for one person using a board.
- Any evidence for the numbers 9, 4 and 3.
- Retention figures for time trackers specifically.
- How one person's own tags drift over months.
- Whether showing completed tasks, rather than hiding them, changes motivation.
- Whether eye-break prompts keep being obeyed over many months.
- Whether tracking reduces enjoyment over months, or for chores.
- Several findings above rest on abstracts or second-hand accounts, as marked. Check those before leaning on them.
