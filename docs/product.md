# Product: the web app

A mobile-first web app, built as one self-contained file: [`index.html`](../index.html). It takes anyone from an idea to a complete maker spec, then to the makers near them. Nobody needs it while building: the spec, cards and video carry the work.

## The middle tab: Idea → Spec → Build

1. **Idea.** "What do you want to build?" Pick a ready design (small pictures), or say it by voice or typing. The 3D picture changes as you talk: size ("20 cm taller", "900 mm wide", "a bit deeper", "bigger"), wood ("use pine", "plywood"), wire mesh ("chicken wire"), strength ("will it hold 50 kg?"), new pieces ("add a shelf", "a shelf at 40 cm", "add a back panel", "remove the middle shelf"). **Tap a piece** to see its name and size; it becomes what the chat talks about ("Talking about Perch", with Longer, Shorter, Copy and Remove), so "remove it", "5 cm longer", "make it thicker", "move it up 10 cm", "make it pine" or "call it the roost" change only that piece. There are no hand tools. Without the full guide this runs on design-talk.js; on Claude, the guide also adds, moves and joins pieces. Sloped and curved pieces can't simply stretch, so those sizes are refused with a reason rather than broken. **Make the spec →** when it looks right.
2. **Spec.** A clear picture of the design first, its size, weight and strength, then **Build it →**. Below: choices for the kit, everything you need, pieces and labels, the cut list, joints and safety, templates and the maker's work order.
3. **Build.** Two choices: **We arrange a maker** (we bring the spec to a maker we trust near your PIN, agree the work and the cost, and stay with you; you deal only with us) or **Send me the kit** (we gather everything in the spec into one kit and send it home: address, town, PIN). Both save a request (`spec_requests`, `send_to` `maker` or `kit`); we call to confirm before anything is cut or sent. Or share the pack with a carpenter you know.
   Below the choice: **Learn as you build**, one line and four closed parts, each opened only when needed (progressive disclosure): Watch the build (the animation starts only when opened; the step list and GIF or video making are folded inside), Plan the sessions, Step cards (one card per step, each opened at that step; words, measuring sheet and "afterwards" folded inside), and What you'll learn.

## Screens

| Screen | What it does |
| --- | --- |
| **Home** | See the sections below. |
| **Who we are** (`#makers`) | Who we are (a small team in Coimbatore, a farm near Annur), contact and the farm, then "Find makers near you": people search approved carpenters, potters, knitters, workshops and farmers by PIN code and ask to meet one; makers join with a short form ("Join as a maker") and agree to how they work when children build. The team visits a maker before they can be found. `#makers?join` opens at the join form. |
| **Ask** (`#chat`) | Chat with the maker guide: it learns about the child, suggests ideas, shapes the desk, and shows cards for the free plan, the kit order form and waiting lists. See [chat.md](chat.md). |
| **Customize** | Starts with "What would you like to make?", a drop-down of makes: Writing desk (woodwork), Chunky scarf (knitting, coming soon), Pinch-pot pen holder (clay, coming soon). For the desk: desk type (flat, slanted, convertible), kit level (1: we cut, you assemble · 2: we mark, you cut and assemble · 3: get the print from us, you cut and fix), finish (beeswax, oil, unfinished); then the free plan; then kit-only options (manual, extras, name on the cover, one-off or monthly plan, quantity). A live drawing of the desk updates as options change. **No prices are shown** (plans and templates are free for now) and there's no age choice: the parent decides what suits their child. |
| **Customize – Knit, Clay** | The draft three-level plan, kit contents, and a "Notify me" sign-up. |
| **Checkout** | Line-item summary; delivery details with checks for a 10-digit Indian mobile number and a 6-digit PIN code; pay on delivery. |
| **Order placed** | Confirmation with an order number. |
| **Orders** | Each order with its options and a status bar: Placed → Cutting → Shipped → Delivered. |
| **Build** (Build tab, `#progress`) | For anyone building the writing desk. Every step has **Watch how**: a looping explainer animation and three plain steps, plus a "Watch the video" link when one is set in `LBM_VIDEOS` (config.js). A branch-and-merge checklist per child. A merge unlocks only when its inputs are done. Unticking a step also unticks what depends on it. Shows a progress bar. Each step names the lettered parts it uses. |
| **Plan sheet** (`#plan`) | An engineering drawing of the flat or slanted desk for the child to build from: title block, key to lines and symbols, lettered parts list (A–E), an exploded "where each piece goes" view, side, front and top views with dimensions and hidden lines, a notched-shoulder detail, and a squared grid for drawing their own side view. Prints to A4 for the bench. |

The Home screen has these sections, in order (idea → spec → build):

1. **Hero:** "You have the idea. Who makes it real?" / "Bring out the maker in you.", the animated blueprint drawing, one line (a coop for your hens, a bed to grow your food, a shelf for your home; we help you design and build it, piece by piece, with the makers in your community, until you're the maker), and two buttons: Start with your idea, Find makers near you.
2. **The future belongs to people who can build:** software is easy now; the real thing is still hard. Four idea buttons (a coop for my hens, a bed to grow food, a shelf for my home, a desk to build with my child) open the guide with the idea typed in.
3. **Piece by piece, the maker in you:** 1 Bring your idea (ready designs or the guide) → 2 Design it, like a maker → 3 Build it, beside a maker; or order the materials and process from us → 4 Build the next one yourself.
4. **Meet the makers near you:** near you, our team, our farm; buttons to find makers, join as a maker, or contact us.
5. **Knowledge that stays in the neighbourhood:** small, close communities; Start with your idea.

The **Ask the guide** side of Design is the build kit designer ([kit-designer.md](kit-designer.md)) on the claude.ai link: tap-to-answer questions, a side-view drawing coloured by strength after each change, and a build kit spec to share. Where Claude isn't available it shows an example conversation.

The **Simulator** side of Design is a 3D workbench for building any piece of furniture board by board and stress-testing it ([simulator.md](simulator.md)). It opens on presets; the guide designs on the same 3D design; and at any point the parent can make the **maker spec**, with a build animation, GIFs and a video made from it, to take to a maker near them, build it themselves, share it with their community, or order the materials from us.

The **Customize** screen follows the same order: customize the desk, then "Make it with your community" (free plan for the chosen desk, find a maker near you), then the options for ordering a ready kit from us.

## Behaviour worth knowing

- **The parent chooses the kit level.** Nothing is picked by age. Level 1 is selected until they change it; older saved choices (Easy, Classic, Maker) fall back to Level 1.
- **Tabs:** three. **Home**; **Idea → Spec → Maker** (`#idea`, `#spec`, `#maker`), the middle tab, whose icon is a bulb, a spec sheet and a maker joined by arrows, and whose pages open with the same three steps; **Who we are** (`#makers`): who we are, then contact and the farm (`#contact`), then find makers (`#makers?find`) and join as a maker (`#makers?join`). The **Idea** step is the 3D workbench with the guide's conversation under it and its message box pinned to the bottom; `#chat` and `#sim` jump to either part. **Maker** opens the spec at "Hand it to a maker". The writing desk configurator (`#build`), build tracker (`#progress`), plan sheet and requests (`#orders`) are no longer tabs; their links still work.
- **Navigation:** routes use the URL hash (`#home`, `#build`, `#checkout`, `#done`, `#orders`, `#progress`), so the browser's back button works.
- **Theme:** light and dark themes follow the device.
- **Prices:** the app shows none. A rough suggested price is still worked out from the `PRICES` object and saved with each kit request (`total_inr`) for the team, and the chat guide may mention it only if a parent asks. The team calls with the real price.

## Data storage

Everything is saved in the browser's `localStorage`:

| Key | Holds |
| --- | --- |
| `lbm-cfg` | Current desk customization |
| `lbm-path` | Last path chosen |
| `lbm-orders` | Placed orders |
| `lbm-prog` | Build tracker progress per child |
| `lbm-interest` | Knit and Clay sign-ups |
| `lbm-farm` | Farm visit request or workshop interest |

## Shared storage

When [`config.js`](../config.js) holds a Supabase project URL and publishable key, orders and sign-ups are also sent to a shared database, and **Your requests** shows the status the team sets. See [backend.md](backend.md).

## Prototype limits

- Without `config.js` filled in, orders and sign-ups stay on the phone that made them.
- No payment is taken.
- The team updates order status in the Supabase dashboard; there is no admin screen yet.
- Prices are samples.

## Testing

Before each release, the app was tested in a headless browser at phone size (390 × 844):

- path switching
- every Wood option, and the suggested price saved with the request (for example, convertible + Maker + printed manual + sibling set + beeswax × 2 = ₹7,760)
- checkout validation
- placing an order
- order listing
- build tracker unlocking
- Knit, Clay and farm sign-ups
- reload persistence

## Next steps for the app

- [x] Shared storage for orders and sign-ups that the team can see
- [ ] Online payment (UPI and cards) alongside pay on delivery
- [ ] Admin view to move orders through workshop stages
- [ ] Booking for live online sessions
- [ ] Farm workshop dates, booking and payment
- [ ] PDF manual download per order
- [ ] Tamil language option
- [ ] Real photos of the desk and the farm

## Running and hosting

Open `index.html` in any browser. To host it, turn on **GitHub Pages** for this repository from the `main` branch.
