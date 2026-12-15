# Thiran — Learning by Making

**Your new hobby: build real things.** Fun kits that come ready to build (a hen coop, a bookshelf, a stool, a toy box, a writing slope, a book stand, a rocking stool), each in Small, Medium or Large. Assemble one (every piece cut, drilled and numbered) or make it yourself from planks and full-size templates. Order on WhatsApp, build at home, and get help from a community of creators, makers and educators. Every kit teaches a real skill.

Children never use power tools; when they make a kit, an adult does the sawing and drilling. Based in Coimbatore, Tamil Nadu, with a farm near Annur for build days.

## The kits

Hen coop · Bookshelf · Stool · Toy box · Writing slope · Book stand · Rocking stool. Sizes and what each fits: [docs/product.md](docs/product.md).

## Documentation

| Document | What's in it |
| --- | --- |
| [Ecosystem design](docs/ecosystem.md) | How people with ideas, local makers and small communities fit together; phases, child safety, open decisions |
| [Idea log](docs/idea-log.md) | Every idea, newest first, with what's central, adopted, built or being explored |
| [The journey so far](docs/journey.md) | Where we started, how the idea changed, what we've achieved, what's open |
| [Business plan](docs/business-plan.md) | Customers, offer, what sets us apart, revenue, pricing, market, risks |
| [Learning design](docs/learning-design.md) | The three paths in detail: levels, steps, kits, the desk build |
| [Product: the web app](docs/product.md) | Screens, behaviour, data storage, testing, next steps |
| [Maker guide chat](docs/chat.md) | The LangGraph + Claude chat that suggests a make, shapes it with the parent, and offers a free plan, a carpenter cut list or a kit order |
| [Shared storage](docs/backend.md) | Setting up the Supabase database for orders and sign-ups, who can see what, day-to-day use |
| [Roadmap](docs/roadmap.md) | What comes next and the decisions along the way |
| [Proposal](docs/proposal/learning-by-making-proposal.md) ([PDF](docs/proposal/learning-by-making-proposal.pdf)) | The business and product proposal, as written in Claude Docs |
| [Desk plan sheet](docs/manual/desk-plan-sheet.pdf) | The printable engineering drawing children build the slanted desk from (also in the app at `#plan`) |
| [Explainer poster](docs/poster/learning-by-making-poster.png) ([HTML](docs/poster/learning-by-making-poster.html)) | The first one-page visual of the idea (early version: wood-only, before the three paths) |
| [Original blueprint](docs/original-blueprint.md) | The venture blueprint we started from |

## The app

`index.html` is the whole app: a single static file with no build step and no dependencies apart from Google Fonts.

- **Run it:** open `index.html` in a browser.
- **Host it:** turn on GitHub Pages for this repository from the `main` branch.
- **Kits and sizes:** edit [`kits.js`](kits.js), then run `node --test tests/*.test.js`.
- **WhatsApp ordering:** put your WhatsApp number in `LBM_FARM.whatsapp` in [`config.js`](config.js).
- **Shared storage:** to send orders and sign-ups to your team, set up Supabase and fill in [`config.js`](config.js). See [docs/backend.md](docs/backend.md).

**Prototype limits:**

- Until [`config.js`](config.js) is filled in, orders and sign-ups are saved only in the browser.
- No payment is taken.
- No prices are shown yet; the team calls to confirm.
- The people in Community are samples until real ones join.
