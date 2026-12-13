# The build kit designer

An agent that designs a real object with a parent (and their child), one piece at a time, using the [Maker Spec](maker-spec.md). The result is a **build kit spec**: what a local educator (a carpenter near them) or our team needs to prepare the build kit, and what the child needs to build it.

Code: [`kit-agent.js`](../kit-agent.js) (engine, instructions, tools) and the chat in `index.html`. Tests: `node --test tests/kit-agent.test.js`.

## How it runs

On the claude.ai link, the page asks Claude on the viewer's own Claude account (the artifact's `sample` capability). The first message asks the viewer to allow it. The tools run in the page itself, so no server is needed. Elsewhere (a plain website), the Ask the guide side shows the example conversation, or uses the advisor server if `config.js` names one.

## One agent, a few tools (not subagents)

| Tool | What it does |
| --- | --- |
| `ask_user` | Human in the loop: one question with 2–4 tap options (the parent can also type). Every decision goes through it. |
| `update_design` | One batch: the brief (what, how it's used, floor/chair/standing, child's height), plus pieces to add, change or remove, and joints to make or undo. All-or-nothing. Runs the strength test and shows the drawing. |
| `test_strength` | Re-test with another load, or on given pieces. |
| `finish_kit_spec` | Cut list, joints with exact cuts, build order, strength: a card the parent can share on WhatsApp. |

**Where the standing, sleeping and slanting lines live.** They are not separate tools. They are the `kind` of a piece, and one tool places any number of pieces at once. Reasons:
- Each tool round costs a model call, and the page allows only a few rounds per message. One batch tool keeps a turn to about three calls (update, ask, reply).
- The spec's rules live in the engine, not in tool names, so they apply whatever the agent sends:
  - a standing line alone falls
  - a load needs a path to the ground
  - the fit rule
  - complementary slopes

**Woodwork is the first domain.** Pieces use timber sizes (45×45 battens, 20×70 rails, 18 mm boards) and wood joints. Clay and knit designers would be further domains with their own primitives.

## The design model

- **Pieces are drawn in a side view, in millimetres.** `x,y` is where a piece's line starts (y up from the ground). `length` runs along the line, `thickness` is across it, and `width` goes into the page. `qty` counts identical pieces behind each other (left and right legs).
- **Joints** name the entering piece, the receiving piece and a method. The method sets the joint type:
  - internal: notch, housing, halving, slot, mortise, dowel
  - external: screw, nail, bolt, bracket, glue, hinge, runner

  For internal joints, the fit rule writes the exact cut: the receiving piece gives up the entering piece's section, in its orientation.

## The strength test (light by design)

1. **Path to the ground:** every piece must reach a piece on the ground through its joints.
2. **No standing line alone:** each one needs a sleeping or slanting line.
3. **Tipping:** the weight, with the load on top, must sit over the feet in the side view.
4. **Racking:** a frame with only external joints and no brace may lean sideways.
5. **Bending:**
   - Top pieces carry the load (25 kg by default, 60 kg for seats), each checked as a simple beam.
   - Boards spanning into the page are checked across their width.
   - Their load passes one level down to the rails holding them.
6. **Complementary slopes:** a slanting line between two legs must match their heights. The legs receive it at angles that add up to 180° (this settles one open question in the spec).

The aim is learning, not engineering sign-off: the child still builds, touches and tests the real thing.

## Open

- **The Python advisor server:** it doesn't have these tools yet. Port the engine when the server is hosted.
- **The spec's open questions:** dovetails and screws are still undecided.
  - Here, a dowel counts as internal and a screw as external with a pilot hole.
