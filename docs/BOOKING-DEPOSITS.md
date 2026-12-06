# Booking requests, session facts and deposits (staged copy — no payments)

Model: **Request & Confirm.** Submitting `/book` sends a *request* (new: "request a first conversation"; returning: "request a session"). Lise replies with a time. **The site never takes payment, books a slot or automates refunds.**

## Session facts (supplied by Lise — one source: `src/lib/session-facts.ts`)
| Service | Base price | Duration | Format | 20% deposit |
|---|---|---|---|---|
| Reiki | $75 CAD | 60 minutes | **In person only** (Windsor, Ontario) | $15 CAD |
| EFT | $65 CAD | 60 minutes | In person or virtual | $13 CAD |
| Tarot ("Tarot for the Soul") | $70 CAD | typically 40–60 minutes; the full hour is reserved | In person or virtual | $14 CAD |
Availability preference shown on `/book`: **Evenings and weekends only (Windsor local time)** — a preference field; Lise confirms the time herself.
The service pages, `/services`, `/book`, JSON-LD offers and both emails read these values from the shared module, and `scripts/check-seo.mjs` fails the build if an unexpected dollar amount appears or any sentence could imply virtual Reiki.

## Staged deposit copy (on `/book` "What happens next" and the service pages' "Session details")
Lise offers a time and, for a paid session, sends a **secure link for a 20% deposit** (Reiki $15, EFT $13, tarot $14 CAD). The deposit is **non-refundable if you cancel less than 48 hours before your appointment.** Payment is separate from submitting the request; nothing is booked or charged until a time is agreed. The acknowledgement email says only that the request was received, nothing is confirmed and no payment has been taken — it does not quote payment terms.

## Recommendation (needs Lise's choice — nothing is integrated)
A **hosted payment link** Lise sends after agreeing a time keeps card data entirely off this site. **Square Payment Links** is a good fit if Lise uses (or will use) Square — a Square connection already exists in this workspace, so ask whether she wants it; confirm Square's current fees and Canadian-dollar support before committing. Alternatives: Stripe Payment Links, PayPal.Me, Interac e-Transfer requests. Staying with a hosted link means no PCI scope, no checkout code, and no refund automation to build.

## Decisions still needed from Lise (not invented here)
1. **Is the first conversation free or paid?** The deposit copy currently speaks of "paid sessions"; if the first conversation has a fee (or a deposit), say so on `/book` and in the CTA.
2. **Rescheduling:** how much notice, how many reschedules, and whether the deposit carries over.
3. **No-shows:** is the deposit forfeited, is the balance charged?
4. **When is a paid slot reserved?** When the deposit is received, or when a time is offered? (The copy deliberately avoids promising a hold.)
5. **Refund exceptions** (illness, emergencies) and who decides.
6. **Payment provider/method** (above) and what the secure link/receipt looks like.
7. **Balance:** collected in the session, or in the same link?
8. **Combined EFT + Reiki:** if Lise offers a combined session, it is in person only — add one line to the EFT page and a price once she confirms (not written, because the source document was not available to verify it).
