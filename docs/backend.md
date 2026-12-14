# Shared storage: orders and sign-ups

The app can send kit quote requests, Knit and Clay sign-ups, farm interest, makers who join, and requests to meet a local maker to a shared database so the team sees them. It uses [Supabase](https://supabase.com), a hosted Postgres database. The app talks to it directly from the browser, so there is still no build step and GitHub Pages hosting still works.

Until it is set up, the app behaves as the prototype always has: everything stays on the parent's phone.

## What it does

| Parent does | What happens |
| --- | --- |
| Asks us for a kit (a quote request) | A row is added to `orders` with a **suggested** price in `total_inr`. If the database can't be reached, the parent sees an error and the request is **not** marked as sent, so nothing is lost silently. |
| Joins the Knit or Clay list | A row is added to `signups` with `kind` = `knit` or `clay`. |
| Registers for the farm | A row is added to `signups` with `kind` = `farm`. |
| Asks to meet a local maker (Makers screen or chat guide) | A row is added to `signups` with `kind` = `connect`, the craft in `path`, their `pin` code, and `maker_id` if they chose a particular maker. Call them, then make the introduction. Share their number with the maker only after they agree. |
| Sends a build kit pack (maker spec page) | A row is added to `spec_requests`: the spec code, `send_to` (`maker`, `us`, or `kit`: we gather everything in the spec and send it to the `address`), their `pin` and area, the kit choices in `options`, the whole pack in `pack` (pieces, everything to buy and who supplies it, the work order, sessions) and the `design_code`, which opens the exact design in the Simulator (Presets → Open a design code). Introduce a maker near that PIN, then move `status`: 1 maker found, 2 preparing, 3 delivered. The family sees it under **My orders**. |
| Joins as a maker (Makers screen) | A row is added to `makers` with `approved` = false. Nobody can find them yet. |
| Searches for makers near a PIN code | The `makers_near` search returns **approved** makers in the same postal district (same first three PIN digits), same PIN first. It never returns phone numbers. |
| Opens **My orders** | The app asks for each order's status. When your team changes `status`, the parent's status bar moves. |

**Request status values:** 0 Requested · 1 Price agreed · 2 Making · 3 Delivered. Kits are cut to order, so the price the parent sees is a suggestion: call them with the final price, and move the request to 1 only once they've agreed.

## Who can see what

The rules are in [`supabase/schema.sql`](../supabase/schema.sql).

- **The app** can only *add* orders and sign-ups. It cannot read, change or delete any row, so one parent can never see another parent's details.
- **Order status:** the app can look up one order's status, and only with both the order number and the phone number used to place it. It gets back the status number and nothing else.
- **Your team** sees and edits everything through the Supabase dashboard.

## Set it up (about 15 minutes)

1. **Create a project.** Sign up at supabase.com, then create a new project. Choose the **Mumbai** region so data stays close to your customers. Keep the database password in your password manager; the app doesn't need it.
2. **Create the tables.** Open **SQL Editor**, start a new query, paste all of [`supabase/schema.sql`](../supabase/schema.sql) and click **Run**. You should see "Success. No rows returned".
3. **Copy two values.** Click **Connect** (or open **Project Settings → API Keys**):
   - the **Project URL**, like `https://abcdefghijklmnop.supabase.co`
   - the **publishable key** (`sb_publishable_…`), or on older projects the **anon public** key
4. **Paste them into [`config.js`](../config.js)** and commit. These two values are designed to be public. **Never** put the `secret` or `service_role` key in the app.
5. **Test it.** Open the app, place an order, and check it appears in **Table Editor → orders**. Change its `status` to `1` and reopen **My orders** in the app: the bar should move to Price agreed.

## Day to day

- **New kit requests:** Table Editor → `orders`, newest first. `total_inr` is the suggested price the parent saw. Work out the real price, call the parent, and agree it before cutting.
- **Moving an order along:** edit `status` (0–3). Use `team_notes` for anything internal; parents never see it.
- **Sign-ups:** Table Editor → `signups`. Filter by `kind`, and tick `contacted` once you've called.
- **New makers:** Table Editor → `makers`, filter `approved` = false. Call them, visit, see their workshop, check they're happy with the code for teaching children, and take references. Only then set `approved` to true: from that moment, families near them can find them. Keep visit notes in `team_notes`. To take a maker off the list, set `approved` back to false.
- **Introductions:** for each `connect` sign-up with a `maker_id`, call the family, then the maker, and introduce them only once both agree.

## Before launch

- **Free projects pause after a week with no activity.** While paused, orders fail with the "couldn't send" message. Move to a paid plan before real customers use it, or make sure someone uses the dashboard regularly during the pilot.
- **Privacy:** you are now storing parents' names, phone numbers and addresses. Add a short privacy note to the app saying what you collect and why. India's DPDP Act applies.
- **Spam:** anyone with the app can add rows. That is fine for a pilot. If spam appears, add a CAPTCHA or move order intake behind a small server function.
- **Prices:** when online payment arrives, prices must be checked on the server, not taken from the browser.

## Checking changes to the rules

[`supabase/test/check.sh`](../supabase/test/check.sh) runs the schema in a local Postgres + PostgREST (the API layer Supabase uses) and checks every rule above: 13 checks. It needs Docker.

```bash
supabase/test/check.sh
```
