"""What the advisor can recommend, and the limits of every design.

The advisor only ever recommends ideas listed here, so adding a make to IDEAS is how the
chat learns about it. Prices must match PRICES in index.html (tests/test_catalog.py checks).
"""

# Sample prices in ₹, same as PRICES in index.html.
PRICES = {
    "kit": {"flat": 2400, "slope": 2900, "both": 3400},
    "ease": {"cut": 0, "mark": -600},
    "print": 0,  # plans and templates are free for now
    "manual": {"pdf": 0, "box": 150},
    "sib": 250,
    "wax": 80,
    "sub": 1000,
}

IDEAS = {
    "writing_desk": {
        "title": "Writing desk",
        "path": "wood",
        "status": "ready",  # kit can be ordered; plan sheet can be downloaded
        "for": "Ages 7–11. A child-sized desk the child uses every day: flat, or slanted for writing and drawing.",
        "skills": "Reading an engineering drawing, measuring, sanding a joint until it fits, driving screws, finishing with wax.",
        "time": "2–3 sessions of about an hour, plus drying time.",
        "suits": "Children who like to draw, write, build things, or need their own space for homework or hobbies.",
        "ways_to_make": {
            "local": "First choice. Free plan sheet, cut list and learning materials: a local carpenter or timber shop cuts the pieces and helps; a hardware store has the screws, sandpaper and wax.",
            "connect": "If they can't find anyone, we connect them with a carpenter near them.",
            "kit": "Only if they ask: a kit from us at one of three levels. Level 1: we cut, you assemble. Level 2: we mark, you cut and assemble. Level 3: get the print from us, you cut and fix. Cutting is always for an adult.",
        },
        "local_help": {
            "look_for": ["A carpenter or furniture workshop near you, to cut the pieces and help", "Or a timber shop that cuts to size, with the cut list", "A hardware store for brass screws, sandpaper and beeswax"],
            "adult": "Cuts every piece with power tools, away from the child, then helps only when asked.",
            "child": "Reads the plan, sands each joint until it fits, drives the screws and waxes the desk.",
        },
    },
    "chunky_scarf": {
        "title": "Chunky scarf (knitting)",
        "path": "knit",
        "status": "coming_soon",
        "for": "Ages 7–11. Younger children can start with finger knitting.",
        "skills": "Casting on, the knit stitch, counting stitches, changing colour for stripes, binding off.",
        "time": "A few weeks of short sessions.",
        "suits": "Patient, calm children; children who like colours, patterns or making gifts.",
        "ways_to_make": {
            "local": "First choice. A knitter in the family or neighbourhood can teach it now. Our learning materials are coming soon.",
            "connect": "We can try to connect them with a knitter near them.",
            "waitlist": "Our kit isn't ready; parents can join the waiting list.",
        },
        "local_help": {
            "look_for": ["A knitter in your family or neighbourhood (often a grandparent)", "A wool shop: chunky yarn and 10–12 mm needles"],
            "adult": "Shows casting on and the knit stitch, then steps back.",
            "child": "Knits row by row, counts stitches and chooses the colours.",
        },
    },
    "pinch_pot_pen_holder": {
        "title": "Pinch-pot pen holder (clay)",
        "path": "clay",
        "status": "coming_soon",
        "for": "Ages 7–11. Air-dry clay, so no kiln is needed.",
        "skills": "Pinching even walls, smoothing, slow drying, painting.",
        "time": "One session to make, a few days to dry, one to paint.",
        "suits": "Children who love squishing, shaping and painting; sensory, hands-on children.",
        "ways_to_make": {
            "local": "First choice. A local potter or terracotta workshop can show them how. Our learning materials are coming soon.",
            "connect": "We can try to connect them with a potter near them.",
            "waitlist": "Our kit isn't ready; parents can join the waiting list.",
        },
        "local_help": {
            "look_for": ["A potter or terracotta workshop near you", "An art supply shop for air-dry clay"],
            "adult": "Shows how to pinch even walls and how to dry clay slowly so it doesn't crack.",
            "child": "Pinches, smooths and paints the pot.",
        },
    },
}

# Writing desk design limits, in inches. Same as DLIM/DDEF in index.html.
#   w: width · b: back-leg height · r: how much lower the front legs are (0 = flat) · n: number of 5" planks
DESK_LIMITS = {"w": (16, 30), "b": (8, 14), "r": (0, 3), "n": (2, 4)}
DESK_DEFAULT = {"w": 20, "b": 10, "r": 2, "n": 3}

# Kit levels (stored as "ease"): how much the family does themselves. Same as EASE in index.html.
EASE = {
    "cut": "Level 1: we cut, you assemble",
    "mark": "Level 2: we mark, you cut and assemble",
    "print": "Level 3: get the print from us, you cut and fix",
}
FINISH = {"wax": "Beeswax", "oil": "Natural oil", "raw": "Unfinished"}


def clean_design(d: dict) -> tuple[dict, list[str]]:
    """Clamp a requested desk design into the limits. Returns (design, notes about anything changed)."""
    out, notes = {}, []
    for k, (lo, hi) in DESK_LIMITS.items():
        raw = d.get(k, DESK_DEFAULT[k])
        try:
            v = round(float(raw))
        except (TypeError, ValueError):
            v = DESK_DEFAULT[k]
        if v < lo or v > hi:
            notes.append(f"{k}={raw} is outside {lo}–{hi}; used {min(hi, max(lo, v))}.")
        out[k] = min(hi, max(lo, v))
    if out["r"] > out["b"] - 6:
        notes.append("Front legs must stay at least 6\" tall; reduced the slope.")
        out["r"] = out["b"] - 6
    return out, notes


def describe_design(d: dict) -> dict:
    """Sizes a parent or carpenter needs, derived from a clean design."""
    depth, front = 5 * d["n"], d["b"] - d["r"]
    return {
        "style": "slanted" if d["r"] else "flat",
        "width_in": d["w"],
        "depth_in": depth,
        "front_leg_in": front,
        "back_leg_in": d["b"],
        "cut_list": [
            {"part": "A", "name": "front legs", "qty": 2, "size": f'1.5 x 1.5 x {front}"'},
            {"part": "B", "name": "back legs", "qty": 2, "size": f'1.5 x 1.5 x {d["b"]}"'},
            {"part": "C", "name": "side rails", "qty": 2, "size": f'1.5 x 1.5 x {depth}"'},
            {"part": "D", "name": "back stretcher", "qty": 1, "size": f'1.5 x 1.5 x {d["w"] - 3}"'},
            {"part": "E", "name": "top planks", "qty": d["n"], "size": f'0.75 x 5 x {d["w"]}"'},
        ],
        "screws": 4 + 2 * d["n"] + 2,
    }


def kit_price(design: dict, ease: str, manual: str) -> int:
    """Price of one kit bought once, as the app's checkout calculates it."""
    if ease == "print":
        return PRICES["print"] + PRICES["manual"][manual]
    level = "slope" if design["r"] else "flat"
    return PRICES["kit"][level] + PRICES["ease"][ease] + PRICES["manual"][manual]
