# The journey so far

Where Learning by Making (Thiran) started, how the idea changed, and what exists today. Written 13 December 2026, updated 14 December 2026.

## Where we started

The starting point was a written venture blueprint ([original-blueprint.md](original-blueprint.md)). It described:

- **A belief:** meaningful education is not passive screen time. It belongs to children who understand how the physical world works and have the confidence to build, repair and sustain things for themselves and their community.
- **One product:** a pre-cut wooden writing desk kit for children aged 7–11, already designed, built and gifted in real life.
- **A learning map:** Flat → Slope → Curve, from right angles to inclined planes to arcs.
- **A delivery idea:** screen-free making from an illustrated field manual, with a light companion web app for parents before and after bench time.
- **A business idea:** around ₹1,000 a month, a print-at-home manual to keep costs low, and local Maker Circles to grow through community.

## How the idea changed

The idea changed in six steps during the first working session.

1. **Explained visually.** The blueprint became a one-page poster covering the idea, the product, delivery and the business.
2. **Built as an app.** A mobile web app was built so parents can customize and order a desk kit, including simpler builds for younger children.
3. **Opened beyond woodworking.** The app was not to read as a woodworking class. The home page now opens with "Welcome to the future of education", and woodworking became one path among several.
4. **Three paths.** Parents and children now choose between **Wood** (ready), **Knit** (coming soon) and **Clay** (coming soon), compared side by side. Clay was chosen over gardening, repair or a "coming soon" placeholder.
5. **Honest claims.** Promises such as "your child will build robots" were removed. We describe only what children actually practise.
6. **A clear difference.** Anyone can ship materials. What sets us apart is:
   - **Live online sessions** with the founder for every kit.
   - **Workshops at our farm** in Coimbatore, Tamil Nadu.
7. **Plans children can read.** The desk got a real engineering drawing that children place pieces from. Reading a plan became one of the skills we teach.
8. **Chat first.** Parents can start by chatting about their child. A maker guide suggests a make, shapes it to the child, and offers the plan or the kit.
9. **Make your own DIY kit for your kid.** Families design the make for their child, then gather the kit locally with our free plan, or buy it from us. Ideas are now tracked in the [idea log](idea-log.md).
10. **An ecosystem, not a hub.** If every family depends on us, it isn't sustainable. The central idea became a learning ecosystem: local carpenters, potters and farmers are the teachers; we design, equip and connect. Families make it locally first, get connected by us second, and order our kit only as a quiet fallback. The long view is many small, strongly bonded communities. [ecosystem.md](ecosystem.md).
11. **Idea → spec → build** (14 December 2026). "The future of education" was boring and too narrow. Everybody has ideas; the hard part is turning one into something real. The pitch became *Have an idea? Let's build it*: we turn your idea into a complete spec, and you build it with the makers in your community, become the maker yourself, or order the materials and process from us. Anyone with an idea is the audience; building with children is one mode. "Educators" became "makers" again.

## The philosophy, as it stands now

> The ability is already in the child. A parent's job — and ours — is to give them the tools, the materials and the environment to act on it.

- Spatial reasoning and a feel for how joints, knots and fixings hold are already in children; we don't teach them from scratch.
- Our part is the tools and real materials, an environment to act in, and **light guidance**.
- Guidance stays simple. We help with the basics — a first desk, a first scarf, a first pot — and never overload children with complex projects. Then we step back, and what they make next is up to them.

## What we have achieved

| What | Status | Where |
| --- | --- | --- |
| Venture blueprint | Written | [original-blueprint.md](original-blueprint.md) |
| Writing desk prototype | Designed, built and gifted | Physical |
| Explainer poster | Done | Private Claude artifact |
| Mobile web app prototype | Working; tested end to end | [`index.html`](../index.html) |
| Business and product proposal | First draft | Private Claude doc; summarised in [business-plan.md](business-plan.md) |
| Source code on GitHub | Pushed (first version) | This repository |
| Plan sheet for any desk size, with carpenter cut list | Built | [`index.html` `#plan`](../index.html), [PDF](manual/desk-plan-sheet.pdf) |
| Shared storage for orders and sign-ups | Built, not yet connected | [backend.md](backend.md) |
| Chat maker guide | Prototype, tested with a stand-in for Claude | [chat.md](chat.md) |
| Idea log | Started | [idea-log.md](idea-log.md) |

### Bugs found and fixed

- **Path switching:** going from Knit or Clay back to Wood left the knitting or clay plan on screen above the desk options. Wood looked broken and the options seemed not to respond. Fixed, then every screen and option was re-tested.

## What is still open

- Real prices, based on material, workshop, packing and shipping costs.
- Whether the sibling option is a small tool add-on or a discounted second kit.
- Expert review of the knitting and clay steps.
- Number, length and group size of live sessions per kit.
- Farm workshop format, dates and price; whether a parent attends.
- Tamil language at launch.

See [roadmap.md](roadmap.md) for the order we plan to tackle these.
