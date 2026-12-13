# Product: the web app

A mobile-first web app, built as one self-contained file: [`index.html`](../index.html). It is the parent's front door before and after bench time. Children never need it while making.

## Screens

| Screen | What it does |
| --- | --- |
| **Home** | See the sections below. |
| **Educators** (`#makers`) | "Meet the ~~makers~~ educators" (makers struck through): families search approved carpenters, potters, knitters and farmers by PIN code and ask to meet one; educators join with a short form ("Become an educator") and agree to how we teach children. The team visits a maker before they can be found. `#makers?join` opens at the join form. |
| **Ask** (`#chat`) | Chat with the maker guide: it learns about the child, suggests ideas, shapes the desk, and shows cards for the free plan, the kit order form and waiting lists. See [chat.md](chat.md). |
| **Customize** | Starts with "What would you like to make?", a drop-down of makes: Writing desk (woodwork), Chunky scarf (knitting, coming soon), Pinch-pot pen holder (clay, coming soon). For the desk: desk type (flat, slanted, convertible), kit level (1: we cut, you assemble · 2: we mark, you cut and assemble · 3: get the print from us, you cut and fix), finish (beeswax, oil, unfinished); then the free plan; then kit-only options (manual, extras, name on the cover, one-off or monthly plan, quantity). A live drawing of the desk updates as options change. **No prices are shown** and there's no age choice: the parent decides what suits their child. |
| **Customize – Knit, Clay** | The draft three-level plan, kit contents, and a "Notify me" sign-up. |
| **Checkout** | Line-item summary; delivery details with checks for a 10-digit Indian mobile number and a 6-digit PIN code; pay on delivery. |
| **Order placed** | Confirmation with an order number. |
| **Orders** | Each order with its options and a status bar: Placed → Cutting → Shipped → Delivered. |
| **Build your kit** (Build tab, `#progress`) | For families who already have their build kit. Every step has **Watch how**: a looping explainer animation and three plain steps, plus a "Watch the video" link when one is set in `LBM_VIDEOS` (config.js). A branch-and-merge checklist per child. A merge unlocks only when its inputs are done. Unticking a step also unticks what depends on it. Shows a progress bar. Each step names the lettered parts it uses. |
| **Plan sheet** (`#plan`) | An engineering drawing of the flat or slanted desk for the child to build from: title block, key to lines and symbols, lettered parts list (A–E), an exploded "where each piece goes" view, side, front and top views with dimensions and hidden lines, a notched-shoulder detail, and a squared grid for drawing their own side view. Prints to A4 for the bench. |

The Home screen has these sections, in order:

1. Full-screen "Welcome to the future of education" with an animated blueprint drawing, and the story in one line: customize a kit, make it with your community, learn from people who make things.
2. How it works, as a flow chart: 1. What do you want to ~~learn~~ do? → 2. Make the plan with us, and customize it → 3. Get the kit locally, from your community, and if not, get it from us. It branches to "locally, by your community" (first choice) or "if not, get it from us", which lists the three kit levels. Every box links to its screen: the chat, Customize, Educators, Customize.
3. (Moved to its own **Contact us** page, `#contact`, opened from the "Contact" button in the top bar and a link in "Workshops at our farm".) Make it at the farm: "we're not only an app", a contact sheet (where, call, WhatsApp, email, visiting hours, the people you'll meet, workshops) filled from `LBM_FARM` in config.js, and a form to ask for a visit or hear about workshop dates (sign-up kind `visit` or `farm`).
4. The ability is already there: the philosophy, and what we add.
5. Choose a path: the Wood, Knit and Clay comparison.
6. Learn from the educators: makers in your community, our educators online, workshops at our farm.
7. Knowledge that stays in the neighbourhood: many small local communities.

The **Customize** screen follows the same order: customize the desk, then "Make it with your community" (free plan for the chosen desk, find a maker near you), then the options for ordering a ready kit from us.

## Behaviour worth knowing

- **The parent chooses the kit level.** Nothing is picked by age. Level 1 is selected until they change it; older saved choices (Easy, Classic, Maker) fall back to Level 1.
- **Tabs:** each page opens with its question: why (Home), what (Design), how (Build), who (Educators). Home, **Design** (Ask the guide + Customize, switched at the top; without a connected guide it opens on Customize, and the guide side shows an example conversation and says it isn't live yet; it reopens on the last one used), **Build**, **Educators** (find and join educators, then Contact us and the farm; `#contact` jumps there).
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
