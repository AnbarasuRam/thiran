# Design: idea → spec → build, with the makers in your community

**Status:** proposal, 13 December 2026; reframed 14 December 2026 around idea → spec → build. Decisions marked **Decide** are open.

## The idea in one paragraph

Someone has an idea: a shelf, a desk, a stool, a toy box. They bring it to the app, design it with the guide in 3D, and get a complete maker spec. Then they build it with the makers in their community (the carpenter down the road, a potter, a workshop), or become the maker themselves, or order the materials and process from us. We supply the design tool, the spec and the introductions. Over time this grows into many small, close-knit communities of people and makers who build things together. Building with children is one way to use it, with its own safety rules.

## Why not a hub

If every family depends on us for materials, cutting, teaching and sessions:

- **Growth stops at our capacity:** workshop hours, shipping and the founder's time.
- **Learning stays at a distance:** an online session from Coimbatore, instead of a maker the child can visit.
- **Money leaves the neighbourhood,** and no local bonds form.

An ecosystem has the opposite shape: every new maker adds teaching capacity where families live.

## How we name them

Local carpenters, potters, knitters, workshops and farmers are **makers**: "the makers in your community". Someone who builds it themselves "becomes the maker". (From 13 to 14 December 2026 we called them "educators", with *Meet the ~~makers~~ educators*; that was dropped with the education pitch.)

## Who's in it

| Who | What they bring | What they get |
| --- | --- | --- |
| **People with ideas** (anyone, and families building with children) | An idea, time, a place to build | A tested design and a complete spec; local makers to build with; a community |
| **Local makers** (carpenters, potters, farmers, knitters) | Craft knowledge, a workshop or farm, power tools handled safely | Complete specs with work orders, people who come to them, paid work, respect for their craft |
| **Local vendors** (timber shops, hardware stores, clay suppliers) | Materials, cutting to size | Customers with exact buy lists and cut lists |
| **Us (Learning by Making)** | The design tool and guide, the maker spec, matching, safety standards, training at the farm, prepared materials and online help | A sustainable role as the designer and connector, not the bottleneck |
| **Communities** | Small groups of people and makers in one area | Build days, repair days, neighbours who know each other |

## A person's journey

1. **Bring the idea** to the guide, or start from a ready design.
2. **Design it together** in 3D: what it stands on, what steadies it, how the pieces join. The guide asks where it goes, who uses it (height, never age), and whether children will help build.
3. **Get the maker spec:** buy list with who supplies each item, tools and safety gear, sessions, templates, labels, step cards, a build video and a work order for a maker.
4. **Build it,** in this order of preference:
   1. **With a maker near you:** send the spec; the maker prepares the materials (cut and drilled, marked, or plans only) and builds it with you, or for you.
   2. **Become the maker:** build it yourself from the spec.
   3. **Order from us:** our workshop prepares the materials and we help online.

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
| **1. Matching by hand** | Recruit 5–10 makers around Coimbatore and Annur (carpenters first, then a potter and a farmer). The team matches requests by hand | `local_help`, `request_connection`; a `connections` table in Supabase | Makers want to teach; families get connected and finish their makes |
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
