# The build kit pack

The point of the app is not more time in the app. A family designs something, then takes everything needed to make it to a maker near them: a local carpenter or workshop who prepares it, delivers it, and helps the child build it if the family wants. **Make the maker spec** produces that whole pack from the 3D design (`build-pack.js`, on top of `maker-spec.js`).

## What is in the pack

| Part | What it holds |
| --- | --- |
| **Timber** | What to buy, grouped the way a timber shop sells it: solid wood by section (width × thickness) as running length in feet and metres plus cft; plywood and MDF by area, as a full sheet (8 × 4 ft), a half sheet, or a piece of a given size; round rods by length. Steam-bent pieces count as long strips; curves cut from a board count at the wider board. 10% extra (15% for sheets), plus squaring allowance. |
| **Hardware** | From the joints: countersunk wood screws (gauge from the length), panel pins, fluted dowels, carriage bolts with nuts and washers, butt hinges with their screws, telescopic drawer runners. Spares added. |
| **Glue, sanding and finish** | PVA glue by the number of glued joints; sandpaper 80 (only when cutting at home), 120 and 240 by surface area; a sanding block per child; beeswax or food-safe oil by area; cloths; tape and a pencil. |
| **Templates and labels** | Full-size curve templates and angle guides, printed at 100% across A4 sheets with a 100 mm check bar; a bending former for steam-bent pieces; numbered piece labels (3 × 7 on A4, 63 × 38 mm). |
| **Tools** | The child's tools (ruler, try square, screwdriver, hammer, clamps…) and, when cutting happens at home, the adult's (saw, drill with the exact bit sizes, chisel, coping saw, steamer). |
| **Safety** | Safety glasses, dust masks, a first-aid kit, for every child and an adult. |
| **Learning materials** | The maker spec, step cards (one per build step: what the child does, what the adult does, a question to ask, a check, words to learn), the words with their meanings, a measuring sheet, questions to talk about afterwards, make-it-yours ideas, and the build course (animation, GIFs, video). |
| **Pieces** | Every piece numbered in build order, with its size, material and step. |
| **Build sessions** | Sittings of an hour or less: getting ready (or cutting and drilling, if that happens at home), the build steps, then finishing and testing; with checks as you go. |
| **Work order** | For the maker: what to prepare for the chosen level, minutes of preparation, quality checks before it leaves, and a packing list to tick. |
| **When it arrives** | The family's checklist. |

Each line of the list says who supplies it: the maker, you, the workshop, or the app.

## The family's choices

- **What the maker prepares:** *Cut and drilled* (every piece cut, slotted, drilled and labelled), *Marked, you cut* (timber marked for an adult at home to cut), or *Plans only* (printed plan and templates; the family buys timber from the list).
- Include the hardware and glue; include sandpaper and finish.
- Where to build: at the maker's workshop, with a child's tool set to keep, or with tools at home.
- Printed spec and cards, or in the app only.
- Who's building it: me or adults, or with children; and how many people (1–4). With children, step cards split the work ("Children: …", "The adult: …") and the children's safety rules apply; for adults they read "You: …".

The list, the work order, the packing list and the sessions change with these choices.

## Handing it over

- **Send it to a maker near you:** name, mobile number, area and PIN code. The request goes to the team (table `spec_requests`) with the pack and the design code; the team introduces a maker near that PIN code (or our workshop), who goes through the pack with the family before cutting anything. The family follows it under **My orders**: Sent, Maker found, Preparing, Delivered.
- **Already know a carpenter:** share the pack as text (WhatsApp, email) or print it. It ends with the **design code**.
- **Design code:** the design, compressed (`LBM1.` + text). In the Simulator, **Presets → Open a design code** opens the exact design; the whole shared message can be pasted.
- **Spec code:** `MS-` + six characters. The same design always has the same code, so a family and a maker can refer to it.

## Printing

Print or save PDF prints the whole pack. The labels, templates, step cards and work order each print on their own.

## Not yet

- Checking that a printer really printed at 100% (the 100 mm bar is there for that).
- Timber prices and shop availability: deliberately left out; the maker confirms with the family.
- Choosing a particular maker from the directory when sending (the team introduces one by PIN code).

## Wire mesh

Mesh panels are bought by the roll, not as timber: the pack picks a 900 or 1200 mm wide roll that fits the widest panel plus 25 mm folds, and the length to cover every panel with 10% spare. Fencing staples come from the staple joints. Mesh adds tin snips and pliers (adult), a claw hammer for the staples, thick work gloves for everyone, a mesh-cutting task in the maker's preparation, and step cards that say who holds the mesh and who staples it.
