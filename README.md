# Thiran — Learning by Making

**A learning ecosystem rooted in local communities.** Design a make for your child, then make it with the people around you: local carpenters, potters and farmers. We give you the plan and learning materials, connect you with a local maker if you need one, and a ready kit is there if you want it.

**Welcome to the future of education.** Hands-on making for children aged 7–11: real materials, live sessions with the maker, and workshops at our farm in Coimbatore, Tamil Nadu.

> The ability is already in the child. We give them the tools, the materials and the environment to act on it — with light guidance, then we step back.

## Three paths

| Path | First make | Levels | Status |
| --- | --- | --- | --- |
| Wood | Writing desk | Flat → Slope → Curve | Ready |
| Knit | Chunky scarf | Flat → Tube → Shape | Coming soon |
| Clay | Pinch-pot pen holder | Pinch → Coil → Slab | Coming soon |

## Documentation

| Document | What's in it |
| --- | --- |
| [Ecosystem design](docs/ecosystem.md) | How families, local makers and small communities fit together; phases, child safety, open decisions |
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
- **Change prices:** edit the `PRICES` list near the top of the script.
- **Chat guide:** the **Ask** tab talks to the advisor service in [`server/`](server). See [docs/chat.md](docs/chat.md).
- **Shared storage:** to send orders and sign-ups to your team, set up Supabase and fill in [`config.js`](config.js). See [docs/backend.md](docs/backend.md).

**Prototype limits:**

- Until [`config.js`](config.js) is filled in, orders and sign-ups are saved only in the browser.
- No payment is taken.
- Prices are samples.
- The knitting and clay steps are drafts pending expert review.
