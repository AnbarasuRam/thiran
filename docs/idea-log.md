# Idea log

Every product and business idea, newest first, with where it stands. When an idea is adopted, it also goes into the [business plan](business-plan.md) or the [roadmap](roadmap.md).

**Status:** **Central** — the idea the product is built around · **Adopted** — decided, shapes the plan · **Built** — exists in the app or docs · **Exploring** — worth working out, not decided · **Parked** — not now · **Superseded** — replaced by a later idea.

## The central idea

> **Your new hobby: build real things.**
>
> Learning by Making is a hobby mate: fun, colourful and light. Pick a kit (a hen coop, a bookshelf, a stool…) in a size that fits, open the box (every piece cut, drilled and numbered), and build it at home. You're never building alone: creators, makers and educators help, and there are build days at the farm. Every kit teaches a real skill, which one day lets us partner with learning platforms.

*Adopted 15 December 2026. It supersedes "bring out the maker in everyone" and idea → spec → build (14 December): customising kits was far-fetched and hard to make, better design studios and AI design tools exist, and the 3D simulator didn't meet the app's purpose. A different size is a WhatsApp message to us.*

## 15 December 2026

| Idea | Status | Notes |
| --- | --- | --- |
| **A fun hobby app, not a design studio** | Central | Colourful, lightweight, community first. No "the future belongs to…" lines; real skills are a benefit, not the pitch. |
| **A free instruction book for every kit** | Built | A brick-set-style PDF for each kit, size and way, downloadable without buying: parts with numbers, screws at actual size, one step per page with a picture. The Make book has a shopping list to buy locally and a drawing of every piece. Printed in the box too. |
| **Full-size curve templates** | Built | Curved pieces (the rocking stool's runners) print at 1:1 over A4 sheets you tape together, + on +, with a 50 mm check bar. Glue it on the board and saw to the line: no drawing curves by hand. |
| **Assemble or Make** | Built | Every kit two ways: Assemble (cut, drilled, numbered) for a first build or young children; Make (planks and templates: measure, mark, saw, drill with hand tools) for the real skills. Make takes about twice as long. With children, an adult saws and drills. |
| **Kits in fixed sizes** | Built | Seven kits, each in Small / Medium / Large (or one size). No customising: a different size or wood is a WhatsApp message. |
| **Order on WhatsApp** | Built | The kit page opens WhatsApp with the kit and size filled in; a short form works too. No prices yet: we call to confirm. |
| **A community of creators, makers and educators** | Built | Ask any of them for help, meet them (through us), come to a build day, or join. Sample profiles until real people join. |
| **Partner with learning platforms** | Exploring | Far future: every kit teaches a real skill, which a learning platform could recognise. |
| **Customisable kits, the 3D designer and the design chat** | Parked | Out of the app (15 December). The code stays in the repo. |

## 14 December 2026

| Idea | Status | Notes |
| --- | --- | --- |
| **Tap a piece to talk about it** | Built | Tapping a piece in 3D shows its name and size; the chat then changes just that piece ("remove it", "5 cm longer", "make it pine"), in talk mode, with Claude on claude.ai and with the server guide. |
| **Learning on the Build page, step by step** | Built | The build course, sessions, step cards and skills moved from Spec to Build, as closed parts opened one at a time. Progressive disclosure is a design rule from here on. |
| **An intelligent design chat, with guardrails** | Built | The chat is a real agent: a LangGraph graph on our server (guard → Claude ⇄ tools) whose tools run the app's own 3D engine through a Node bridge, so it can start from a ready design, add and join pieces, resize, test, and make the spec. Guardrails in one shared file (design-guard.js): unsafe requests (people off the ground, babies, mains power, gas, fire, weapons) and too-big ones (rooms, sheds, kitchens, beds, sofas) are answered without a model and offered our team; every change is checked against limits (60 pieces, 2400 mm, our materials); each message has a budget of calls and changes, then the guide stops and asks; no spec until it holds. Without the server, the app's own talk mode carries on. See docs/chat.md. |
| **We connect the makers (for now)** | Adopted | At the start, people never search for or contact makers themselves: we do. Build offers "We arrange a maker" (we bring the spec to a maker we trust near them, agree the work and the cost, and stay with them; they deal only with us) or "Send me the kit". The maker search is gone from Who we are; makers can still join. Later this may grow into a community where people and makers meet directly. |
| **Talking adds pieces** | Built | "Add a shelf", "a shelf at 40 cm", "two more shelves", "add a back panel", "remove the middle shelf". A shelf finds the inside of the frame and the biggest free height, sizes itself to fit, and is joined to the sides (housed into panels, screwed to legs); it is never placed where it would clash. Doors and other new parts still need the full guide. |
| **Idea → Spec → Build, designed by talking** | Built | The middle tab made simple. **Idea:** "What do you want to build?": pick a ready design, or say it (mic or typing); the 3D design changes only by talking ("make it 20 cm taller", "900 mm wide", "use pine", "will it hold 50 kg?"), no hand tools. Without the full guide, design-talk.js handles sizes, wood, mesh and ready designs; with Claude, the guide adds and joins pieces too. **Spec:** a clear picture first, then the spec, then "Build it →". **Build:** meet a maker near you, or **send me the kit**: we gather everything in the spec into one kit (wood cut and labelled, hardware, mesh, finish, printed step cards) and send it home. What makes us different is that the spec can be ordered. |
| **Wire mesh, and a hen coop** | Built | Beyond wood: welded wire mesh and chicken wire in the 3D designer, fixed with fencing staples. Mesh encloses but carries no load, so the frame must stand on its own. The spec buys it by the roll, adds tin snips, gloves and a sharp-ends warning, and gives mesh steps their own cards. A **hen coop** ready design (posts, rails, ply floor, roof and back, mesh front and side, a hinged door, a perch) holds 30 kg about 10× over; the home page's hen coop opens it. |
| **Who we are: builders, not preppers** | Adopted | Who we are: a group of computer science engineers who strongly believe the future belongs to people who build things in the present. Not preparing for the end of the world: building is what it takes to be human, to act and make an impact on the physical world. |
| **The maker inside every one of us, brought out piece by piece** | Central | Software is a commodity now; the natural extension is building in the real world. Everyone has ideas (a hen coop, growing food, something for the home) but who makes them alive? We all want to become makers in our own craft. A maker first designs, then builds, and we bring that out systematically, piece by piece. The future belongs to people who can build in the physical world. Home page rebuilt around it: "Bring out the maker in you", "The future belongs to people who can build", idea chips (hen coop, raised bed, shelf, desk) that open the guide with the idea typed in, and a piece-by-piece flow ending in "Build the next one yourself". |
| **Keep it simple: three tabs** | Built | Home (what we do) · **Idea → Spec → Maker** in the middle · **Who we are** on the right. The middle tab's icon is a bulb → a spec sheet → a maker, with arrows, and inside it the same three steps lead the way. The Idea step joins the conversation and the design in one place: the 3D workbench on top, the guide's conversation under it, and its message box pinned at the bottom of the screen; both work on the same design. Spec is the maker spec; Maker is sending it to a maker near you. Who we are says who we are (a small team in Coimbatore with a farm near Annur), then contact and the farm, then finding and joining makers. The separate Build tab and the writing desk configurator left the tabs (their old links still open). |
| **Plans and templates are free for now** | Adopted | Level 3 (the full-size printed plan and templates, you cut and fix) costs nothing initially. The suggested price for it is ₹0 and the app and guide say "free for now". |
| **A child's age is optional** | Built | Sign-up forms ask for a child's age only as an option ("Prefer not to say" is the default, and "No child, it's for me" is a choice). The guide still asks height, never age. Farm visits can have no children coming. |
| **The farm is near Annur** | Adopted | Say "our farm near Annur, Coimbatore" wherever the farm is mentioned. |
| **"Who's building it?" in the maker spec** | Built | Me or adults, or with children, and how many people. Step cards say "You: …" for adults; with children they split into "Children: …" and "The adult: …", and safety gear counts the adult. Children's safety rules apply whenever children build. |
| **Idea → spec → build: bridge the gap between an idea and a built product** | Central | The pitch is no longer "the future of education", which reads as boring and narrow. It solves a wider problem everyone has: I have an idea, how do I build it? What are the specifications, materials and processes, and who can help? We help convert the idea into a spec, connect you with makers in your community (or you become the maker), and you can order the materials and process from us. The design tool and spec builder revolve around this; build kits for children are one use of it. Open: whether local people are called makers or educators now; whether the audience is everyone or still families first. Decided the same day: local people are **makers** ("the makers in your community", "become the maker"), replacing "educators"; the audience is **anyone with an idea**, and building with children is one mode with its own safety rules. Built: new home page (Have an idea? Let's build it), a Spec tab, Makers tab, the guide's prompt for anyone, and a "Who's building it?" choice in the spec (me or adults / with children). |

## 13 December 2026 (evening)

| Idea | Status | Notes |
| --- | --- | --- |
| **The maker spec is the complete build kit pack, handed to a local educator** | Built | Everything to make it, not only wood: timber to buy, hardware from the joints, glue, sandpaper and finish by area, full-size templates and labels, tools and safety gear, learning materials (step cards, words, measuring sheet), build sessions, and the educator's work order, packing list and the family's arrival checklist. Kit choices (cut, marked, plans only; hardware; finish; tools; printed or in-app) change who supplies what. Sent to an educator near the family's PIN, or shared with their own carpenter with a design code that opens the exact design. See build-pack.md. |
| **Maker spec from any design, with its own build course** | Built | The goal is the spec, not time in the app. One tap makes a maker spec from the 3D design (lines, cut list, joints with the fit rule, ground-up build order, skills, safety), with a build animation, GIFs (whole build, one step, every step) and a video made on the device, to take to an educator, share with the community, or ask us for the build kit. |
| **The guide designs in 3D, on the workbench's design; presets in both** | Built | Ask the guide and the Simulator share one design: the guide starts from a preset and edits it with tools, the parent can change it by hand, and each sees the other's changes. Presets (desk, stool, shelf, book stand, cabinet, toy box, rocker) to start from in both. |
| **Steam-bent curves, round holes for rods, carved rod slots** | Built | A curve can be steam-bent (long grain, strip stock, bending limits) or cut from a board; rods get round holes; slots in rods are carved in 3D. |
| **Hands-on simulator: drag, snap, join; rods, curves, carving, doors and drawers** | Built | Tap a piece, drag it to move, lift, tilt or spin it (alone or with what it's fixed to); faces snap together and edges line up; on letting go it asks how to fix the new contact. Round rods, curved pieces cut to an arc, real 3D carving of slots and holes, hinged doors and drawers on runners that open and change the balance, rocking runners that settle back or roll over. The stress test reruns live while dragging. |
| **3D design simulator** | Built | Design → Simulator: build furniture board by board in mm (timber-shop sizes, real woods), drill, cut slots and angled ends, attach with screws, dowels, bolts, glue or cut joints (housing slots follow the fit rule), then stress-test with a load and a push: what bends, sags, buckles, which joint gives way, whether it tips or wobbles, and the most it can take. Cut list to share with a carpenter. The guide's designs open in it. See docs/simulator.md. |
| **Build kit designer, on the Maker Spec** | Built | Ask the guide becomes a design agent: it asks what to build and how it's used, then builds it piece by piece (standing, sleeping and slanting lines, internal and external joinery), tests strength as it goes, and writes a build kit spec for a carpenter near you or for us. One agent with four tools (ask_user, update_design, test_strength, finish_kit_spec); the primitives are kinds of piece, not tools. Runs live on the claude.ai link using the viewer's Claude. See docs/maker-spec.md and docs/kit-designer.md. |
| **A shorter home page** | Built | Seven sections cut to five, in tab order: why (hero, "the ability is already there"), what and how (the flow chart, now four steps with the makes in step 1 and "Build it together" as step 4), who (one educators section: near you, our team online, our farm), and community. The path cards and the second educators section are gone; their content lives in the flow chart and Educators. |
| **Why, what, how, who** | Built | Each tab opens with its question, a small line above the heading: Home *Why make things?*, Design *What will you make?*, Build *How to build it*, Educators *Who teaches*. Kept out of the tab labels so the tab bar stays plain. A parent's journey in four questions; usable in the pitch too. |
| **Four tabs: Home, Design, Build, Educators** | Built | Ask and Customize merged into **Design**: one place to design the build kit, by talking to the guide or by choosing options, with a switch at the top. Educators moved to the right end and now holds Contact us and "Make it at the farm"; the top-bar Contact button is gone. |
| **Explainer for every build step** | Built (animations); videos to come | The Build tab ("Build your kit") is for families who already have their build kit. Each of the 7 steps has **Watch how**: a short looping animation (like a GIF) and three plain steps. Real videos can be added per step in config.js (`LBM_VIDEOS`) and show as "Watch the video". |
| **Orders kept quiet** | Adopted, built | Requests are followed up on WhatsApp or by phone, so the app no longer features orders: no "My orders" button in the top bar and no Orders tab. The page is renamed **Your requests** and reached quietly from the request-sent screen, the chat and the Contact page. |
| **Sample educators** | Built | While no database is connected, the Educators search shows six made-up educators around Coimbatore (try PIN 641004: a carpenter and a knitter in Peelamedu, then a potter, timber shop, farmer and cane weaver nearby), each tagged "Sample" under a note saying so. Once the database is connected, only real, approved educators show. |
| **"Build kit"** | Adopted | The whole app and the chat guide call it a *build kit* (briefly "doing kit", replaced). Home page: "For children who can design and build the future world. Design your build kit here, then get it made by the educators near you: carpenters, potters, farmers, or us." |
| **The farm as our contact sheet** | Adopted, built | Now its own **Contact us** page (top bar "Contact"), no longer on the home page. "Make it at the farm" shows we're real people on a real farm, not only an app: a contact sheet (where, call, WhatsApp, email, visiting hours, the people you'll meet, workshops) and a "Visit the farm with my child" request. Details live in config.js (LBM_FARM); empty ones show as "to be added". |
| **Three kit levels** | Adopted, built | Level 1: we cut, you assemble. Level 2: we mark, you cut and assemble. Level 3: get the print from us, you cut and fix. Replaces Easy / Classic / Maker. The parent chooses; cutting is always for an adult. Suggested prices for levels 2 and 3 are placeholders. |
| **The three-step flow** | Built | The home page's "How it works" is a flow chart: **1. What do you want to ~~learn~~ do?** → **2. Make the plan with us, and customize it** → **3. Get the kit locally, from your community, and if not, get it from us**, branching into *locally, by your community* (first choice) or *if not, get it from us* with the three kit levels. Each step is tappable. |
| **"Meet the ~~makers~~ educators"** | Superseded | Local carpenters, potters, knitters and farmers are called **educators** everywhere families see them. Headlines show "makers" struck through and replaced: *Meet the ~~makers~~ educators.* "Maker" stays only as an internal word (database, code). |
| **Makers in the system: the teachers the world needs** | Built | Local carpenters, potters, knitters and farmers join from the Makers screen. The team visits and approves each one; families then find them by PIN code and ask to meet them, on the Makers screen or through the chat guide. Phone numbers are never shown; the team makes every introduction. |
| **Kit prices are quotes** | Adopted, built | A kit can only be priced once we've seen the request, so the app shows a suggested price and families send a quote request. No prices while customizing; no price in the summary bar. |
| **Maker vetting before listing** | Built | Makers agree to a short code for teaching children; nobody is listed until the team has met them. Background checks still to decide. |
| **Pick the make first** | Built | The Customize screen opens with "What would you like to make?", a list of makes (the writing desk first) instead of Wood / Knit / Clay tabs. It grows as the catalog grows. |
| **No age-based choices** | Built | The app no longer asks the child's age or picks the build level from it; the parent decides. The chat guide asks the parent instead of choosing by age. |
| **No prices in the app** | Built | Prices removed everywhere in the app; the team calls with the price. A rough suggestion is kept for the team, and for the guide only when a parent asks. |
| **Maker profiles with photos of their work** | Exploring | Photos of a maker's workshop and past makes would make the Makers screen come alive. Needs photo storage and consent. |
| **Makers suggest their own makes** | Exploring | A potter could add a make they already teach. Grows the catalog from the community, not just from us. |

## 13 December 2026 (later)

| Idea | Status | Notes |
| --- | --- | --- |
| **An ecosystem for learning, not a hub** | Central | Replaces "make your own DIY kit" as the framing. If families must come to us for everything, it doesn't scale and it isn't sustainable. Local people do the teaching. |
| **Local makers are the teachers** | Adopted | Carpenters, potters, farmers and knitters near the family teach and help the child, at their workshop, farm or home. We give them the plans and teaching guides. |
| **Three ways, in priority order** | Adopted | 1. Make it yourselves locally. 2. We connect you with local makers. 3. Order the kit from us. |
| **Keep shopping subtle** | Adopted | The app and the guide lead with making and learning, not buying. The kit is offered when asked, or when nothing local works. |
| **Many small, strong communities** | Adopted | Small local groups of families and makers, close enough to meet. When one grows too big, it splits, so the bonds stay strong. |
| **Connect families with local makers** | Exploring | First by hand (we match from people we know), later through maker profiles in the app. See the phases in [ecosystem.md](ecosystem.md). |
| **Home page tells the story in order** | Built | Customize the kit → make it with your community → or order it from us → learn from the educators. The Customize screen follows the same order, with the free plan before the order options. |
| **Educators** | Superseded | "Educators" covers local makers who teach, and our own educators online where no maker is near. |
| **Maker onboarding and safety** | Exploring | Makers who teach children need a simple vetting and safety standard before we connect anyone. |

## 13 December 2026

| Idea | Status | Notes |
| --- | --- | --- |
| **Make your own DIY kit for your kid** | Superseded | Now part of the ecosystem idea above: designing the kit in the app stays, but local people, not us, are at the centre. |
| **Gather the kit from local vendors** | Adopted | Now option 1 of the central idea. |
| **Buy the kit from us** | Adopted | Now option 3, kept subtle. |
| **Free plans, no pressure to buy** | Adopted | Plans and learning materials are free. |
| **The engineering drawing is the lesson** | Built | Children place every piece from a real plan sheet: lettered parts, three views, exploded view, hidden lines, dimensions, a joint detail and a "draw your own" grid. Reading a plan is itself a skill we teach. [index.html `#plan`](../index.html), [PDF](manual/desk-plan-sheet.pdf). |
| **Cut list for a timber shop or carpenter** | Built | A page on the plan sheet with every cut, the joint steps and a screw count. |
| **Design it for your child** | Built (desk) | Width, height, slope and depth can be changed; the plan sheet redraws itself for any size. |
| **Chat-first: a maker guide** | Built (prototype) | Parents start by chatting about their child's interests and nature. The guide (LangGraph + Claude) suggests a make and shapes it with them. Now leads with making it locally. [chat.md](chat.md). Needs real-model testing. |
| **Web app first, phone apps later** | Adopted | An installable web app reaches Android and iPhone from one codebase; wrap it for the stores later if parents ask. |
| **Shared storage for orders and sign-ups** | Built | Supabase; the team sees orders and sign-ups. [backend.md](backend.md). |

## Exploring

| Idea | Why | Open questions |
| --- | --- | --- |
| **Sessions run by local makers** | Makers teach in person, close to home; our live online sessions become the fallback where no maker is near. | How makers are paid; group size; parent present? |
| **Teaching guides for makers** | A carpenter knows the craft but may not have taught a 7-year-old. A short guide per make: what the child does, what the adult does, how to step back. | Format; whether makers want training days at the farm. |
| **Community gatherings** | Show-and-tell and repair days hosted by a local maker or at our farm, where the community's bonds form. | How often; who organises; how families find their nearest one. |
| **Mix-and-match kits** | Only the parts that are hard to cut without power tools come from us; the rest is local. | Does it pull families back to us? Keep it only as a fallback. |
| **More makes in the catalog** | The guide is only as useful as the ideas it can offer, ideally ones local makers already know: a step stool, a pot, a raised bed. | Which makes next; each needs a plan and learning materials. |

## Parked

| Idea | Why parked |
| --- | --- |
| Shopping list as a feature | Not a primary idea. At most, a small helper inside the plan sheet. |
| Paid plan packs | Conflicts with free learning materials and the ecosystem idea. |
| Native Android and iPhone apps first | Web-first reaches both; revisit if parents ask for store apps. |
