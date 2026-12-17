# Product: the web app

Since 15 December 2026, Learning by Making is a **fun hobby app**: ready kits in fixed sizes, and a community of creators, makers and educators to build with. There is no customising, design chat or 3D designer in the app (see the idea log for why).

## Three tabs

1. **Home** (`#home`): a colourful hero ("Your new hobby: build real things."), a strip of kits, how it works in four steps (pick a kit and a size; open the box and build; stuck? ask a friendly expert; show it off), "Learn a real skill with every kit", and a community teaser.
2. **Kits** (`#kits`): every kit as a card with its picture, level and sizes. A kit's page (`#kit?coop`, `#kit?shelf`, …) has:
   - the picture, name and one line about it;
   - the sizes (Small / Medium / Large, each with what it fits: "3 hens", "a growing library");
   - how you build it: **Assemble** (every piece cut, drilled and numbered; you sand, screw together and wax) or **Make** (planks in rough lengths and full-size templates; you measure, mark, saw and drill, with hand tools only, and with children an adult saws and drills). The facts, what's in the box and the skills change with it, and the choice goes into the WhatsApp message and the order;
   - facts: size in mm, pieces, build time, level, "No power tools" (Assemble) or "Hand tools only" (Make);
   - a note when a size needs one (tall shelves come with a wall bracket);
   - **Order on WhatsApp** (when `LBM_FARM.whatsapp` is set in `config.js`) and **Order with a form**; without a number, **Order this kit** opens the form;
   - "Want it a different size, or in another wood? Message us": WhatsApp, or the form with "what would you like";
   - **The instruction book, free** (manual.js): a PDF made on the phone, for the chosen size and way. Like the book in a box of building bricks: a cover; before you start (how to read it, safety, get ready); every piece with its number and picture; screws and pins drawn at actual size; tools; then one page per step with what you need, a big picture with the new pieces outlined, and what to do; then test and finish. The Make book adds a shopping list to buy everything locally, how to mark, saw, cut a slot and drill, and a dimensioned drawing of every piece (face and edge, with slot and hole positions), plus curves and angles. Every curved piece also gets a full-size (1:1) template at the end of the Make book, tiled over as many A4 sheets as it needs: a 10 mm grid, a 50 mm check bar, + marks to tape the sheets together, and its holes and slots marked. Anyone can download it, without buying a kit;
   - closed parts, opened one at a time: **What's in the box**, **How it goes together** (the build animation, which starts only when opened), **Skills you'll pick up**, **Help while you build**.
3. **Community** (`#community`): ask a creator, a maker or an educator (a short form: name, mobile, kit, what's up); meet the people (sample profiles for each role, "Ask to meet", always through us); build days at the farm (where we are, and a sign-up); join as a maker, creator or educator; who we are.

**My orders** (`#orders`) is a link in the top bar once you've ordered. Old links (`#idea`, `#spec`, `#make`, `#makers`, `#contact`, …) go to Kits or Community.

## The kits

`kits.js` lists the kits and their sizes. Assemble uses build-pack.js's `cut` level and Make its `make` level (we cut planks to rough lengths and send templates; nothing is drilled or labelled for you). Each size is the kit's 3D design (sim-engine.js) stretched to that size (design-talk.js), with extra shelves for taller bookshelves; maker-spec.js and build-pack.js work out the steps, build time and what's in the box, and sim-course.js plays how it goes together. `tests/kits.test.js` checks every size holds 30 kg, is the size it says, gets bigger with each size, and that any size that could tip says it comes with a wall bracket.

| Kit | Sizes |
| --- | --- |
| Hen coop | Small (2 hens, 800 wide), Medium (3 hens, 1000), Large (4–5 hens, 1300) |
| Bookshelf | Small (500 × 600), Medium (700 × 900, one more shelf, wall bracket), Large (800 × 1200, two more shelves, wall bracket) |
| Stool | Small (250 high), Medium (300), Large (450) |
| Toy box | Small (450 wide), Medium (550), Large (750) |
| Writing slope | Small (508 wide), Medium (650), Large (800) |
| Book stand | Small (300 wide), Large (400) |
| Rocking stool | One size |

## Data

In the browser's `localStorage`: `lbm-sizes` (the size picked per kit), `lbm-builds` (Assemble or Make per kit), `lbm-kitorders` (orders), `lbm-farm` (build-day sign-up), `lbm-joined` (joined the community).

With Supabase set up in `config.js` (see [backend.md](backend.md)): orders go to `kit_requests` (with `build`: assemble or make), help and meet requests to `signups` (kind `help`, with `role`, `kit` and `note`), build-day sign-ups to `signups` (kind `farm`), and people who join to `makers` (with `role`: maker, creator or educator).

## Prototype limits

- No prices and no payment: we call to confirm the price and delivery.
- The people in Community are samples until real ones join and we've met them.
- Without `config.js` filled in, everything stays on the phone.

## Still in the repo, not in the app

The 3D designer (sim-ui.js's workbench), design chat (design-talk.js's talk, sim-agent.js, design-guard.js, kit-agent.js) and the LangGraph design guide server (`server/`) are kept, with their tests, but the app no longer uses them. The previous page is in git history (commit 06d8816).

## Running and hosting

Open `index.html` in a browser, or serve the folder. To host it, turn on **GitHub Pages** for this repository from the `main` branch.
