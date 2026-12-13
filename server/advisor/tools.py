"""Tools the advisor can call. Each one updates the conversation state and/or shows a card in the chat.

Cards are what the app draws under Claude's message: idea cards, a live design preview, how to
make it locally (with the plan sheet), a connection request, an order form, a waiting-list form.
Claude never places an order or takes contact details itself: the forms collect those, and the
parent confirms them.
"""

import json
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from . import makers as makers_db
from .catalog import EASE, FINISH, IDEAS, DESK_DEFAULT, clean_design, describe_design, kit_price

IdeaId = Literal[tuple(IDEAS)]  # type: ignore[valid-type]


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RememberChild(_In):
    """Save what you learn about the child, so later suggestions fit. Call it whenever the parent tells you something new."""

    age_band: Optional[Literal["7-8", "9-11"]] = Field(None, description="The child's age band.")
    interests: list[str] = Field(default_factory=list, description="Things the child loves, in a few words each.")
    temperament: Optional[str] = Field(None, description="How the child likes to work, in the parent's words: patient, restless, careful, social…")
    builder: Optional[Literal["child_with_parent", "local_maker", "undecided"]] = Field(
        None, description="Who will help: a parent at home, or a local maker (carpenter, potter, knitter)."
    )
    area: Optional[str] = Field(None, max_length=60, description="Town or neighbourhood only, if the parent mentions it. Never a street address.")
    knows_maker: Optional[str] = Field(None, max_length=120, description="Makers or shops the family already knows nearby, in the parent's words.")


class IdeaPick(_In):
    id: IdeaId = Field(description="Idea id from the catalog.")
    why: str = Field(description="One or two sentences, to the parent, on why this suits their child.")


class ShowIdeas(_In):
    """Show one to three ideas from the catalog as cards the parent can tap. Only use ids from the catalog."""

    ideas: list[IdeaPick] = Field(min_length=1, max_length=3)


class DesignDesk(_In):
    """Create or change the writing desk design. Pass only what changes; the rest is kept. Shows a live preview card."""

    w: Optional[int] = Field(None, description="Width in inches, 16–30. 20 suits one child; 26–30 fits two side by side.")
    b: Optional[int] = Field(None, description="Back-leg height in inches, 8–14. 10 suits most children aged 7–11 sitting on a floor cushion.")
    r: Optional[int] = Field(None, description="How many inches lower the front legs are: 0 = flat top, 2 = the standard writing slope, max 3.")
    n: Optional[int] = Field(None, description="Number of 5-inch top planks, 2–4, which sets the depth (10–20 inches).")
    ease: Optional[Literal["cut", "mark", "print"]] = Field(
        None, description="Kit level, chosen by the parent: cut (level 1: we cut, you assemble), mark (level 2: we mark, you cut and assemble), print (level 3: get the print from us, you cut and fix). Cutting is always done by an adult. Don't choose it by age; ask the parent."
    )
    finish: Optional[Literal["wax", "oil", "raw"]] = Field(None, description="Beeswax, natural oil, or unfinished.")


class MakeItLocally(_In):
    """The first way to offer. Show how to make an idea with people nearby: who to look for, what the adult and the child each do, and, for the desk, the free plan sheet and cut list for the current design."""

    idea: IdeaId = Field(description="Idea id from the catalog.")


class FindMakers(_In):
    """Search our list of local makers (carpenters, potters, knitters, farmers) whom the team has met and approved, near the parent's PIN code. Shows cards the parent can tap to ask to meet one. Use it when the parent wants help finding someone nearby and has given a PIN code."""

    pin: str = Field(pattern=r"^[1-9][0-9]{5}$", description="The parent's 6-digit PIN code.")
    craft: Optional[Literal["wood", "clay", "knit", "farm"]] = Field(None, description="Only makers of this craft.")


class RequestConnection(_In):
    """Show a form the parent can use to ask us to connect them with a local maker: a specific one from find_makers (pass maker_id and maker_name), or anyone suitable if none is listed. The team calls them and makes the introduction."""

    idea: IdeaId = Field(description="Idea id from the catalog.")
    maker_id: Optional[int] = Field(None, description="Id of a maker from find_makers, if the parent chose one.")
    maker_name: Optional[str] = Field(None, max_length=80, description="That maker's name, as find_makers gave it.")


class StartOrder(_In):
    """Only when the parent asks to buy a kit, or says making it locally won't work for them. Shows a kit quote request form for the current desk design, with a suggested price; the team confirms the final price by phone."""

    child_name: Optional[str] = Field(None, max_length=20, description="First name for the manual cover, if the parent gave one.")
    manual: Literal["pdf", "box"] = Field("pdf", description="Print-at-home PDF manual, or a printed manual in the box.")


class JoinWaitlist(_In):
    """Show the waiting-list form for our knit or clay kit, which isn't ready yet. Only if the parent wants our kit."""

    kind: Literal["knit", "clay"]


TOOLS = {
    "remember_child": RememberChild,
    "show_ideas": ShowIdeas,
    "design_desk": DesignDesk,
    "make_it_locally": MakeItLocally,
    "find_makers": FindMakers,
    "request_connection": RequestConnection,
    "start_order": StartOrder,
    "join_waitlist": JoinWaitlist,
}


def _inline(node, defs):
    """Replace pydantic's $ref/$defs with the definitions themselves, and drop titles."""
    if isinstance(node, dict):
        if "$ref" in node:
            return _inline(defs[node["$ref"].split("/")[-1]], defs)
        return {k: _inline(v, defs) for k, v in node.items() if k not in ("$defs", "title")}
    if isinstance(node, list):
        return [_inline(v, defs) for v in node]
    return node


def tool_definitions() -> list[dict]:
    """Tool list for the Messages API, in a fixed order so the prompt cache stays valid."""
    out = []
    for name, model in TOOLS.items():
        raw = model.model_json_schema()
        schema = _inline(raw, raw.get("$defs", {}))
        schema.pop("description", None)
        out.append({"name": name, "description": model.__doc__.strip(), "input_schema": schema})
    return out


def run_tool(name: str, raw_input: dict, state: dict) -> tuple[str, dict, list[dict], bool]:
    """Run one tool. Returns (result text for Claude, state updates, cards for the app, is_error)."""
    model = TOOLS.get(name)
    if model is None:
        return f"Unknown tool {name}.", {}, [], True
    try:
        args = model.model_validate(raw_input)
    except ValidationError as e:
        return f"Invalid input: {e.errors(include_url=False)}", {}, [], True
    return _HANDLERS[name](args, state)


def _remember_child(a: RememberChild, state: dict):
    p = dict(state.get("profile") or {})
    for k in ("age_band", "temperament", "builder", "area", "knows_maker"):
        if getattr(a, k):
            p[k] = getattr(a, k)
    if a.interests:
        p["interests"] = sorted(set(p.get("interests", [])) | {i.strip() for i in a.interests if i.strip()})
    return "Saved: " + json.dumps(p, ensure_ascii=False, sort_keys=True), {"profile": p}, [], False


def _show_ideas(a: ShowIdeas, state: dict):
    cards = [{"type": "idea", "id": i.id, "why": i.why, **{k: IDEAS[i.id][k] for k in ("title", "status", "for", "time", "path")}} for i in a.ideas]
    return f"Showed {len(cards)} idea card(s). The parent can tap one or reply.", {}, cards, False


def _current(state: dict) -> tuple[dict, dict]:
    design = state.get("design") or dict(DESK_DEFAULT)
    kit = {"ease": "cut", "finish": "wax", **(state.get("kit") or {})}
    return design, kit


def _design_desk(a: DesignDesk, state: dict):
    design, kit = _current(state)
    asked = {k: v for k, v in a.model_dump().items() if k in DESK_DEFAULT and v is not None}
    design, notes = clean_design({**design, **asked})
    for k in ("ease", "finish"):
        if getattr(a, k):
            kit[k] = getattr(a, k)
    info = describe_design(design)
    card = {"type": "design", "design": design, "kit": kit, "info": info}
    result = {"design": info, "kit_level": EASE[kit["ease"]], "finish": FINISH[kit["finish"]], "adjusted": notes}
    return json.dumps(result, ensure_ascii=False), {"design": design, "kit": kit}, [card], False


def _make_it_locally(a: MakeItLocally, state: dict):
    idea = IDEAS[a.idea]
    card = {"type": "local", "idea": a.idea, "title": idea["title"], "path": idea["path"], **idea["local_help"]}
    updates = {}
    if a.idea == "writing_desk":
        design, _ = _current(state)
        card.update(design=design, info=describe_design(design))
        updates["design"] = design
        msg = "Card shown: who to look for nearby, what the adult and child each do, and the free plan sheet and cut list for this design."
    else:
        msg = "Card shown: who to look for nearby, and what the adult and child each do. Plan sheets for this make are coming soon."
    return msg, updates, [card], False


def _find_makers(a: FindMakers, state: dict):
    try:
        found = makers_db.lookup(a.pin, a.craft)
    except Exception:
        return "The maker list couldn't be reached just now. Offer request_connection instead.", {}, [], True
    if found is None:
        return ("The maker list isn't connected yet. Offer request_connection so the team can find someone near them."), {}, [], False
    card = {"type": "makers", "pin": a.pin, "craft": a.craft, "makers": found}
    if not found:
        return (f"No approved makers are listed near {a.pin} yet (an empty card says so). Offer request_connection: the team will "
                "look for someone."), {}, [card], False
    names = ", ".join(f"{m['name']} (id {m['id']}, {m.get('craft_note') or m['craft']}, {m['area']})" for m in found)
    return (f"Showed {len(found)} maker card(s): {names}. These are the only makers you may mention, by these names. The parent can "
            "tap one to ask to meet them; or use request_connection with that maker's id."), {}, [card], False


def _request_connection(a: RequestConnection, state: dict):
    idea = IDEAS[a.idea]
    card = {"type": "connect", "idea": a.idea, "title": idea["title"], "path": idea["path"]}
    if a.maker_id:
        card.update(maker_id=a.maker_id, maker_name=a.maker_name or "")
    return ("Connection form shown. The parent adds their name, mobile and PIN code there; the team calls them and makes the "
            "introduction. Don't ask for contact details in chat."), {}, [card], False


def _start_order(a: StartOrder, state: dict):
    design, kit = _current(state)
    price = kit_price(design, kit["ease"], a.manual)
    card = {"type": "order", "design": design, "kit": kit, "manual": a.manual, "child_name": a.child_name or "",
            "info": describe_design(design), "price": price}
    return (f"Quote request form shown, without a price. Kits are cut to order, so the team calls with the price before anything "
            f"is made; nothing is paid until the parent agrees. Don't mention a price unless the parent asks what it costs; then you "
            f"may say a rough suggestion is about ₹{price}, and that the team confirms the real price by phone. The parent fills in "
            "details in the form; don't ask for their phone or address in chat."), {"design": design}, [card], False


def _join_waitlist(a: JoinWaitlist, state: dict):
    return "Waiting-list form shown; the parent fills it in themselves.", {}, [{"type": "waitlist", "kind": a.kind}], False


_HANDLERS = {
    "remember_child": _remember_child,
    "show_ideas": _show_ideas,
    "design_desk": _design_desk,
    "make_it_locally": _make_it_locally,
    "find_makers": _find_makers,
    "request_connection": _request_connection,
    "start_order": _start_order,
    "join_waitlist": _join_waitlist,
}
