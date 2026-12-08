---
title: Category Budgets - Plan
type: feat
date: 2026-12-08
topic: category-budgets
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Category Budgets - Plan

## Goal Capsule

- **Objective:** While reviewing spending in FinTrack, you can see for each category you chose to budget how much of this calendar year's budget is spent and how much is left, with a clear warning when it is nearly used up or exceeded.
- **Product authority:** the FinTrack owner (single user, household tracking). Decisions below were made with them on 2026-12-08.
- **Open blockers:** none.

---

## Product Contract

### Summary

Any category that counts as spending can opt in to a budget, entered per month or per year. Every budget is a yearly amount for the calendar year. FinTrack shows spent and left against it on the Spending tab, on a new Budgets page and on the category's page, and remembers each year's budgets so past years can be reviewed.

### Key Decisions

- **Every budget is yearly; nothing is pro-rated.** The owner thinks of budgets as money for the year, so a status never compares spending with a share of the year that has passed. Governs R2, R7. (session-settled: user-directed — chosen over a monthly budget with a yearly roll-up: the owner does not want pro-rating.)
- **How the amount is entered changes what it covers.** A per-month entry means "from this month on"; a per-year entry means "this whole year". Governs R3, R4. (session-settled: user-directed — chosen over treating both entries as a full year from January.)
- **A changed amount replaces the old one for the whole period already covered this year.** Governs R5. (session-settled: user-directed — chosen over splitting the year at the month of the change.)
- **Switching between per month and per year counts as a change, not a fresh start.** Governs R6. (session-settled: user-approved — proposed with the spec; the owner confirmed it.)
- **Review only, no push warnings.** The owner wants to see where things stand when opening the app. Governs R8, R9. (session-settled: user-directed — chosen over warnings in the SMS notification and pace warnings.)
- **Keep each year's budgets.** Looking back at a past year shows how it went against that year's budgets, not against today's amounts. Governs R12. (session-settled: user-directed — chosen over showing budget status for the current year only.)

### Requirements

**Setting a budget**

- R1. A budget is opt-in per category and is set, changed or removed on the category's page; categories with Count as Spending turned off cannot have one.
- R2. A budget is an amount entered either per month or per year, and its effective value is always one yearly amount for the calendar year (January to December).

**What the yearly amount is**

- R3. A budget first set per year is the budget for the whole calendar year, and all of that year's spending in the category counts against it, including spending before the budget was set.
- R4. A per-month entry first set during a year covers the months from the month it was set through December, at the monthly amount times those months, and only spending from that month on counts; every later year it covers January to December at 12 times the monthly amount.
- R5. Changing the amount replaces it for the whole period the budget already covers this year, for both per-month and per-year entries.
- R6. Switching the entry between per month and per year is a change under R5: the covered period stays the same and does not restart from the current month.

**What counts and how status reads**

- R7. Spending against a budget is the same category total the Spending tab already shows: your own part of a split, no self transfers, foreign spends at their INR estimate; refunds do not reduce it until FinTrack supports refunds.
- R8. Each budget shows the yearly budget, the amount spent and the amount left, or how much it is over.
- R9. A budget reads normal below 80% used, amber from 80% used, and red when spending exceeds the budget.

**Where status appears**

- R10. On the Spending tab, each budgeted category's row leads with the year-to-date status per R8 and R9 (bar and amount left or over), with the period's own spend as secondary text; the status is identical on every month pill of that year and on All YYYY.
- R11. A Budgets page, opened from beside the Spending tab's Categories heading, lists every budgeted category with only its yearly budget, spent and status, most used up first, with a pill per year that has budgets.
- R17. The category's own page shows the entry as set (such as "₹5,000 a month from Aug" in the first year, "₹5,000 a month" after) beside the yearly amount and status, and opens the budget editor, which shows what the entry means for the year as it is typed.

**Across years**

- R12. On 1 January every budget continues at its current entry for the new year, and each past year keeps the budget it had, so viewing a past year shows status against that year's budget.
- R13. Removing a budget removes it from the current year entirely, while earlier years keep theirs.

**Category changes**

- R14. Renaming a category moves its budget, and its past years' budgets, to the new name.
- R15. Merging a category into another keeps only the target's budget, or none if the target has none; deleting a category drops its budget.
- R16. Turning off Count as Spending on a budgeted category removes the budget per R13, after a confirmation that says so.

### Acceptance Examples

- AE1. **Covers R3.** **Given** Gifts has ₹5,000 spent this year, **when** in August the owner sets Gifts to ₹24,000 per year, **then** Gifts shows budget ₹24,000, spent ₹5,000, left ₹19,000.
- AE2. **Covers R4.** **Given** Travel had ₹30,000 spent January to July and no budget, **when** in August the owner sets Travel to ₹5,000 per month, **then** this year's Travel budget is ₹25,000 (August to December), the January to July spending does not count, and ₹25,000 is left.
- AE3. **Covers R4, R12.** **Given** the budget from AE2, **when** the next year starts, **then** Travel's budget for that year is ₹60,000 from January, and the previous year still shows ₹25,000 as its budget.
- AE4. **Covers R5.** **Given** Travel has been ₹5,000 per month since January, **when** in July the owner changes it to ₹8,000 per month, **then** this year's Travel budget is ₹96,000.
- AE5. **Covers R5.** **Given** Gifts is ₹24,000 per year, **when** in October the owner changes it to ₹30,000 per year, **then** this year's Gifts budget is ₹30,000, with all spending since January counted.
- AE6. **Covers R6.** **Given** Travel was set to ₹5,000 per month in August (covering August to December), **when** in October the owner switches it to ₹40,000 per year, **then** this year's Travel budget is ₹40,000 and spending still counts from August.
- AE7. **Covers R9.** **Given** a ₹10,000 yearly budget, **then** ₹7,900 spent reads normal, ₹8,000 reads amber, ₹10,000 reads amber with ₹0 left, and ₹10,001 reads red, ₹1 over.
- AE8. **Covers R10.** **Given** it is July, **when** the owner opens the March pill, **then** each budgeted category's status is the same as on the July pill.
- AE9. **Covers R15.** **Given** Snacks has a ₹12,000 budget and Food has ₹60,000, **when** Snacks is merged into Food, **then** Food's budget stays ₹60,000 and Snacks' spending now counts against it.

### Scope Boundaries

- No push notifications, SMS-notification text or widget changes for budgets.
- No overall budget across all spending, and no total line summing category budgets.
- No pro-rating, pace or "on track for the month" indicators.
- No carry-over between years: unspent or overspent money does not move into the next year.
- No refund handling; that remains separate Open work in `README.md`.

### Outstanding Questions

**Deferred to Planning**

- None. Screens follow the approved mock: bars grey while fine, amber from 80%, red when over.

### Sources / Research

- `dashboard/app.js` and `scripts/FinTrack.js` already compute per-category month totals that honour splits, self transfers and Count as Spending; R7 reuses them.
- `categories.json` (see Data files in `README.md`) holds each category's look and Count as Spending today.
