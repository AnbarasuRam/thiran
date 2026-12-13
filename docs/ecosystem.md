# Design: a learning ecosystem of local makers

**Status:** proposal, 13 December 2026. Decisions marked **Decide** are open.

## The idea in one paragraph

Families design a make for their child in the app, then make it with the people around them. The teachers are local makers: the carpenter down the road, a potter, a farmer, a neighbour who knits. We supply the designs, plans, learning materials and the guide, and we connect people when they can't find each other. A ready kit from us exists, but quietly. Over time, this grows into many small, close-knit communities of families and makers who make things together.

## Why not a hub

If every family depends on us for materials, cutting, teaching and sessions:

- **Growth stops at our capacity:** workshop hours, shipping and the founder's time.
- **Learning stays at a distance:** an online session from Coimbatore, instead of a maker the child can visit.
- **Money leaves the neighbourhood,** and no local bonds form.

An ecosystem has the opposite shape: every new maker adds teaching capacity where families live.

## How we name them

Local carpenters, potters, knitters and farmers who teach are **educators**. In the app the key headlines read *Meet the ~~makers~~ educators*: they make things for a living, and to the child they are teachers. Use "educators" in everything families and makers see; "maker" is only an internal word (the `makers` table, tool names).

## Who's in it

| Who | What they bring | What they get |
| --- | --- | --- |
| **Families** (parent + child) | Interest, time, a place to make | A make designed for their child; local people to learn from; a community |
| **Local makers** (carpenters, potters, farmers, knitters) | Craft knowledge, a workshop or farm, power tools handled safely | Plans and teaching guides, families who come to them, paid work, respect for their craft |
| **Local vendors** (timber shops, hardware stores, clay suppliers) | Materials, cutting to size | Customers with exact cut lists |
| **Us (Learning by Making)** | Designs, plans, learning materials, the app and guide, matching, safety standards, training at the farm, fallback kits and online sessions | A sustainable role as the designer and connector, not the bottleneck |
| **Communities** | Small groups of families and makers in one area | Gatherings, repair days, children who know each other |

## A family's journey

1. **Talk to the guide** about the child: age, what they love, how they like to work.
2. **Design the make** together: the desk, sized and shaped for this child.
3. **Get the plan and learning materials:** the plan sheet, the cut list, the child's step-by-step build, and a guide for the adult who helps.
4. **Find the people.** The guide asks roughly where they live and helps, in this order:
   1. **Make it yourselves locally:** who to look for nearby (a carpenter or timber shop that cuts to size), what to show them (the cut list), and what the child does and what the adult does.
   2. **We connect you:** if they can't find anyone, they ask to be connected, and we introduce a maker or vendor near them.
   3. **Get the kit from us:** only if they ask, or nothing local works.
5. **Make it,** screen-free, with the maker and the plan.
6. **Join the community:** a nearby gathering, other families, the next make.

## How the advisor behaves

The guide's job changes from "recommend and sell" to "recommend, design, and help them find the people around them".

| Stage | Today | In the ecosystem |
| --- | --- | --- |
| Get to know the child | ✓ | Also asks roughly where they live (area or PIN code), and whether they already know a carpenter, potter or farmer |
| Suggest ideas | From our catalog | Prefers makes that local makers commonly do, so local help is easier to find |
| Shape the make | `design_desk` | Same |
| Ways to make it | Plan or kit, side by side | **Local first** (plan and learning materials, who to ask, what to show them) → **connect** → **kit** only when asked |
| After | — | Points to the nearest community gathering |

**New tools, by phase:**

| Tool | Phase | What it does |
| --- | --- | --- |
| `make_it_locally` | 1 (built) | Card: who to look for nearby for this make, and what the child and adult each do, with the free plan |
| `request_connection` | 1 (built) | Card: "Connect me with a local maker", or with a particular maker from `find_makers`. The team makes the introduction |
| `find_makers` | 2 (built) | Searches approved makers near a PIN code; cards the parent can tap to ask to meet one |
| `find_community` | 3 | Nearest community group and its next gathering |

The rules stay the same: the guide never takes contact details in chat (forms do), never invents makers, and never pushes the kit.

## Communities

- **Small by design:** around 8–15 families and 1–3 makers who can meet in person. When a group grows past that, it splits in two, so bonds stay strong.
- **Anchored on a maker:** a group forms around a carpenter's workshop, a potter's yard or a farm. That's where gatherings happen.
- **What they do together:**
  - show-and-tell of finished makes
  - repair days, fixing things from home together
  - the next make, done together
- **Our role:** seed the first groups around Coimbatore, provide formats and materials, then step back.

## Child safety (before any connection)

Connecting children with adults they don't know is the biggest responsibility in this design. A minimum standard before we connect anyone:

- **Known makers:** we've met them, seen their workshop, and have references.
- **A parent stays** for every session with a maker.
- **Workshop rules:** children never use power tools. The maker does all cutting, and keeps tools and dust under control.
- **A short code of conduct** the maker agrees to, and an easy way for parents to report a concern.
- **Consent:** a maker's contact details are only shared with their agreement, and a family's only with theirs.

**Decide:** whether to also require a formal background check for makers. That depends on what's practical locally, so get advice first.

## Phases

| Phase | What | App and advisor | Proves |
| --- | --- | --- | --- |
| **0. Now** | Free plans and learning materials; local-first wording | Guide leads with making it locally; kit kept quiet (done) | Families take the local route |
| **1. Matching by hand** | Recruit 5–10 makers around Coimbatore (carpenters first, then a potter and a farmer). The team matches requests by hand | `local_help`, `request_connection`; a `connections` table in Supabase | Makers want to teach; families get connected and finish their makes |
| **2. Maker profiles** (built early) | Makers join from the **Makers** screen; the team visits and approves them; families find approved makers by PIN code and ask to meet one | `find_makers`; a `makers` table and `makers_near` search; the Makers screen | Families find makers themselves; we only make the introduction |
| **3. Communities** | First 3–5 groups, anchored on makers | `find_community`; a `communities` table; gatherings list | Bonds form; families come back for the next make |

## How it sustains itself

**Decide:** how money flows. Options:

| Option | How | Fits the ecosystem? |
| --- | --- | --- |
| Families pay makers directly | Makers set their own rates; we take nothing | Best for trust and makers; we earn elsewhere |
| Small connection or booking fee | A fixed fee per connection or session | Simple; may feel like a toll |
| Makers pay for training | Teaching-guide training days at the farm | Builds quality; modest income |
| Ready kits and online sessions | The quiet fallback | Steady, but must not become the centre |
| Farm days, schools, grants or CSR | Larger groups, community funding | Fits the community aim |

## What to measure

- **Local route:** share of families who make it locally (option 1 or 2) rather than ordering the kit.
- **Makers:** active makers per area, and families each one helped.
- **Connections:** connection requests matched within a week.
- **Communities:** groups meeting at least monthly; families who come back for a second make.

## Decisions needed

1. **Start Phase 1?** Recruit the first makers and add the connection request to the app and guide.
2. **Safety standard** for makers, including background checks.
3. **Money flow** between families, makers and us.
4. **The first makers:** which crafts first. A carpenter for the desk; a potter, ahead of the clay path?
