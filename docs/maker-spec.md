# The Maker Spec — context for Thiran

Live doc: https://claude.ai/artifact/JFT6LMCBvhMszbpf3ssofq (as of 2026-12-13)

This file has two parts:
1. **The spec** — the structured version of the notes.
2. **The conversation** — the original spoken notes, plus the decisions and assumptions made while structuring them.

---

# Part 1 — The spec

## Purpose

The Maker Spec turns what a maker knows by hand into a step-by-step guide that anyone can follow.

Makers find it hard to put the idea in their head into ordered steps. The spec solves this by starting from the most basic element any object begins with, then building up one element at a time. Carpentry is the first reference domain, but the spec should apply to any design anybody can make.

## Vision: makers as educators

The Maker Spec will be built as a tool in our agentic framework that helps makers become strong educators.

- **The gap.** Makers know how to build but struggle to teach it. Closing that gap matters for their own betterment and for the whole community.
- **How it works.** A maker answers simple questions about how they build things. The tool turns those answers into a course, structured by the Maker Spec.
- **The outcome.** Anyone who wants to teach can create a course and sell it. A local carpenter, for example, can turn their craft into a course and earn from it.
- **Ongoing work.** The spec itself will keep evolving as we continue to develop it.

## The primitives

| Primitive | Orientation | Role | Alone, it… |
| --- | --- | --- | --- |
| Standing line | Vertical | The first thing any object starts with; rises from the ground; carries load vertically | Tends to fall or degrade |
| Sleeping line | Horizontal | Steadies the standing line and spans between parts; spreads load horizontally | Has nothing to rest on |
| Slanting line | Angled | Meets a sleeping line to form a slope | — |

A standing line on its own is of no use. It needs a sleeping line to become stable.

## Build sequence

1. Place a standing line.
2. Add a sleeping line to steady it.
3. Add another standing line.
4. Continue with more standing and sleeping lines until the object is complete.

Each new line is attached through joinery.

## Joinery

| Type | How it works | Examples |
| --- | --- | --- |
| External joinery | Something is added from outside to hold the pieces together | Nails, screws |
| Internal joinery | One piece gives up part of itself so the other piece can enter it | A cut, slot or drilled hole that receives the other piece |

**Letting go to let in.** To hold a bond with someone, you have to let them inside. Joinery works the same way: the receiving piece must lose a portion of itself, through a cut or a drill, to make room for the other.

The removed portion is itself a standing or sleeping line, so joinery uses the same primitives as the rest of the spec.

## Fit rule

The receiving piece gives up exactly what the entering piece brings in, no more and no less.

- If a piece has an 8 mm protrusion, cut an 8 mm opening in the receiving piece.
- The cut follows the orientation of what enters it: a standing cut for a standing piece, a sleeping cut for a sleeping piece.
- The two pieces together must hold the strength of one. An exact fit is what makes that possible.

## Slope

As building continues, a slanting line meets a sleeping line and forms a slope. Every structure naturally contains slopes.

- **Slopes must be complementary.** When two pieces A and B must stand together, their angles cannot be chosen at random. The angles have to relate to each other so the joint holds, especially when the pieces sit close together.
- **Example: the wooden writing table.** The table has a taller leg and a shorter leg. To join them with a connecting piece of wood, the angles at which each leg receives that piece must be related.
- **Freedom to extend.** Users may add more slanting and sleeping lines as their structure needs, joined internally or with something external.

## Curve

A curve is many slanting and sleeping lines knitted together into one smooth form. Carried all the way round, a curve becomes a circle. The curve is where a design thinker's mind shows most, and it is built from the same primitives as everything else.

## Movable and immovable pieces

Every object can also be read by which of its pieces move and which stay fixed. Furniture is the reference example: a drawer or a hinged flap moves, while the frame holding it does not.

## Strength

An object stands when its joints hold and every load has a path to the ground.

- **Collective shape.** Whether a joint will stand depends on the overall shape the joined pieces make together, not on each piece alone.
- **Collective tension.** The pieces pull and push on each other. Users explore this to judge how much the whole object can withstand.
- **Load flows to the ground.** Any weight or force applied from the top travels down through the object. The ground receives everything, so nothing breaks.
- **Two ways to carry load.** Standing lines carry load vertically; sleeping lines spread it horizontally. Based on how the object will be used, the maker places these lines so the weight is distributed strongly.

## The app

The key differentiator is a stress test: as the user designs an object, a simple simulation shows whether it breaks or holds.

- **Learn by testing.** Users adjust where they place standing and sleeping lines based on what the simulation shows.
- **Lightweight by design.** No heavy graphics. It only needs to show the structure and the stress-test result.
- **Physical first.** Not everything should happen in the tool. Users should build, touch, break and learn with real materials; the app supports that, it does not replace it.

## Open questions

- [ ] Where do dovetails belong? First listed as external joinery, but they work by removing material, which fits the internal definition.
- [ ] Are screws external or internal? They are added from outside but also need a drilled hole.
- [ ] How should a learner test collective shape and tension in practice?
- [ ] Which domains beyond carpentry should the spec cover first?
- [ ] What exact relationship must the angles of two joining pieces follow? For example, do they add up to a fixed angle?
- [ ] Idea: the onboarding questions for a maker could follow the spec's parts ("What's your first standing line?", "How do you join pieces?", "Where does the load go?") so every course comes out in the same structure.

---

# Part 2 — The conversation

The notes were dictated by voice on 2026-12-13, in six messages. They are given below as spoken (lightly trimmed of filler), followed by how each was handled.

### 1. Standing and sleeping lines

> We call this the maker spec. If you are a maker, if you know how to build things, it's very difficult for you to convey your thoughts into step-by-step steps. So how do you convey the idea which is in your mind into a workable guide which can be taught to someone in a much more basic way? With respect to carpentry or any design that anybody can make, the first thing that is done is a standing line. The standing line is the first thing any object can possibly start with. After this standing line, what gets done is a sleeping line. A standing line in itself is of no use. It tends to fall, or it tends to degrade. And what follows next is another standing line, or a couple of standing lines and sleeping lines. These are pretty much the core of how any object is made.

### 2. Joinery

> How do you join this standing line and sleeping line? By joinery, which should be thought of as external joinery or internal joinery. External joinery is if we have to put some nails, some dovetails, etc. … I don't know what I meant by dovetail; I just meant screws. With internal joinery, you take away some of the elements of the standing line and sleeping line to allow another object into this object. If you want to hold a bond with someone, you need to allow them inside. That requires that the object loses some of its portion to let the other object into itself. So the standing object and the sleeping object need to let go, by allowing a screw or a drill to take away some portion of itself.

### 3. Fit, collective shape, load to ground

> This allowance of letting go of something is again a standing line or a sleeping line. You let go of something exactly like what the other object brings in, because collectively it should hold the strength. If there is an 8 mm protruding piece of wood that you want to insert into yours, you make exactly that 8 mm cut in the receiving wood. One of the important pieces of the joinery, and of whether it will stand, is the collective shape that this object creates, and the collective tension it brings in. Users would explore these to understand the collective ability of the object to withstand. The strength always flows to the ground. Any weight or energy applied from the top goes to the bottom, to the ground, so that the ground receives everything and nothing breaks.

### 4. Slope and the curve

> We continuously try to build, and at one point the lines create a slope. The intersection of a slanting line and a sleeping line is a slope, and any structure will have this slope in it naturally. The slope is a complementary thing: between two objects A and B which are about to stand together, you cannot randomly decide the two angles. In the wooden writing table example, the taller leg and the shorter leg, if they want a connecting piece of wood between them, the angle at which these two legs receive the incoming piece should have some relationship, especially for pieces closely placed to each other. Users are free to add more slanting lines and sleeping lines based on the structures they build, and to connect them internally or make something external to connect them. The next aspect of the maker spec is the curve.

### 5. Curve, movable pieces, load directions, the app

> The curve is such a beautiful thing of a design thinker's mind, because the curve is a combination of a lot of slanting lines and sleeping lines knitted together in a physical sense, and this curve extrapolates itself to become a circle. From another dimension: what is moving and what is not moving — the movable and immovable pieces of the collective object, for example furniture. From another dimension, which pieces handle the load: the different pieces of a wooden object can only do two things — distribute the load horizontally or vertically. A standing line does the vertical distribution, and the sleeping line pieces do the [horizontal] distribution. Based on the usability of the object, the maker should think how to place these lines so the weight distribution is strong. We should have a system which tests this, as part of the app. A key differentiator is that it does a stress test on the object being designed — it breaks or it doesn't. Some kind of simulation, and based on that the user learns to design. This design tool can be very lightweight; it doesn't have to be graphically intense, because I want users to go physical, touch things, break and learn. Everything shouldn't be in a tool.

### 6. Vision

> We need to continuously work on this spec, but the idea is to build it as a tool in our agentic framework, centred on translating what a maker knows when a maker becomes an educator. This is primarily to enable makers to become very strong educators, which is a gap, and it's important for their betterment and critical for all of us as a community. Anyone who wants to become an educator can answer some simple questions about how they build things, and they can create their course. What if a local carpenter can create a course and sell it? All of this is centred in that direction.

## Decisions and assumptions made while structuring

- **Sleeping lines = horizontal load.** In message 5 the notes said sleeping lines distribute load "vertically"; this was treated as a slip and recorded as horizontal.
- **Dovetails and screws left open.** Message 2 self-corrected mid-thought, so their classification is listed as open questions rather than decided.
- **Slanting line added as a third primitive** (from message 4).
- **Furniture drawer / hinged flap** is an illustrative example added for "movable vs immovable"; not from the original notes.
