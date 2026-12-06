# IP and publication plan (C25)

This is a working plan, **not legal advice**. Student IP rules differ by university. Ask KTH Innovation before publishing or licensing anything.

## 1. Name

- Method: **Relational Decoupling Index (RDI)**, model version `rdi-1.0.0`.
- Game: **Truck Town**, mode **Who shows up?**
- Before using either name outside the course, search for existing uses (trademark databases, Google Scholar, GitHub). Not done yet.

## 2. Record of who decided what

Keep this table current. It protects everyone: it shows who made which call and when. Git history is the source for dates.

| Area                                     | Decision or work                                 | Who             | Where recorded                                    |
| ---------------------------------------- | ------------------------------------------------ | --------------- | ------------------------------------------------- |
| RDI model (C17 to C23)                   | Equations, parameters, bots, police rules, tests | Celestine       | `docs/model/`, `src/model/`, git history          |
| Sources and evidence (C18)               | Evidence register, sourced numbers               | Celestine       | `docs/model/EVIDENCE.md`, `src/model/evidence.ts` |
| Role cards and secret aims (C20)         | Cards in the room mode                           | Celestine       | `src/features/play/Room.tsx`                      |
| Game engine, drawing, traffic            |                                                  | Nuh to confirm  |                                                   |
| Server, storage, leaderboard             |                                                  | Luke to confirm |                                                   |
| Content (strategies, events, system map) |                                                  | Team to confirm | `src/content/`, `docs/decisions/`                 |

Rule: each person writes their own row. Do not fill in someone else's.

Also keep a dated log of **AI assistance**: which parts were drafted with an AI tool and who reviewed them. Journals and the university ask for it more often now.

## 3. What protects what

| Thing                             | Protection                                                                                                                                                                 | Note                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Code and documents                | Copyright, automatic                                                                                                                                                       | Choose a licence before sharing the repo (section 5).                                                                     |
| The method (equations, structure) | Copyright covers the text, not the idea. Patents are unlikely: the European Patent Convention, Article 52(2), excludes mathematical methods and rules for games "as such". | Publishing the method gives credit and priority instead.                                                                  |
| Calibrated parameter values       | Trade secret, if kept private                                                                                                                                              | Only possible once calibration exists (C24). Today every parameter is a team judgement and is already public in the repo. |
| Names and logo                    | Trademark, if registered                                                                                                                                                   | Only after the name search.                                                                                               |
| Play data                         | Personal data rules (GDPR) apply to anything that identifies a player                                                                                                      | Decide what Luke stores before the first public session.                                                                  |

## 4. Publication plan

1. **Publish the method, keep the calibration.** The structure, equations and ranges go in the paper. Fitted values stay private if they ever become valuable.
2. **Get a citable, dated record early.** Deposit the paper (preprint) and a tagged release of the code on Zenodo for a DOI. That fixes the date and the version.
3. **Say "novel" only after a prior-art search.** Search for bargaining plus trust plus decoupling indices, and for servitisation games. Record the searches and the dates.
4. **Third-party material.** Scania's name and published targets are used as context. Check with Scania whether the name may appear in public material, and keep it out of the paper if the answer is unclear.
5. **Co-authors.** Authorship follows the contribution table. Agree the order in writing before submission.

## 5. Licensing options

| Option                                                        | Good for                  | Cost                                                  |
| ------------------------------------------------------------- | ------------------------- | ----------------------------------------------------- |
| Open code licence (MIT or Apache-2.0) and CC BY for documents | Reuse, citation, credit   | Anyone, including companies, can use it.              |
| Copyleft code licence (GPL or AGPL)                           | Keeping improvements open | Fewer companies will adopt it.                        |
| All rights reserved until decided                             | Keeping options open      | Others cannot build on it. Reviewers cannot reuse it. |

Recommendation to discuss: documents and method under CC BY, code under a permissive licence, **after** KTH Innovation confirms the university has no claim on the work.

## 6. Questions for KTH Innovation

1. Does KTH or the course claim any rights in student project work?
2. May we publish the paper and the code, and under which licence?
3. If a company later wants to use the method, who negotiates?
4. Does the Scania connection create any obligation?

## 7. Open items

- [ ] Name search (RDI, Truck Town).
- [ ] Prior-art search, with dates.
- [ ] Contribution table confirmed by Nuh and Luke.
- [ ] Answers from KTH Innovation.
- [ ] Licence chosen and added as `LICENSE`.
- [ ] Zenodo deposit.
