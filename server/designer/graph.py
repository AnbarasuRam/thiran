"""The design guide as a LangGraph graph: a chat that designs in 3D with tools, inside guardrails.

    START → guard ──(unsafe or too big)──→ END                      (answered without calling Claude)
              └──→ designer ──(Claude asked for tools)──→ tools ──→ designer … → END

`guard` checks the message with design-guard.js before any model sees it. `designer` calls Claude
with the guide's rules and tools (sim-agent.js). `tools` runs them on the real 3D engine through
the Node bridge: start from a ready design, edit it (every edit is tested, and refused if it goes
past the limits), test it, make the spec (only when it holds). Each turn has a budget of Claude
calls and of changes; past it, the guide stops, says what it did and asks before going on.
The history is append-only and always ends on an assistant message, as the API requires.
"""

import json
import operator
import os
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph

from .engine import Engine, EngineError

MODEL = os.environ.get("DESIGNER_MODEL", "claude-opus-5-5")
EFFORT = os.environ.get("DESIGNER_EFFORT", "medium")  # designing with tools benefits from some thought
MAX_STEPS = 8   # Claude calls per message
MAX_EDITS = 6   # design changes per message: a bigger job goes in steps, with the person
REFUSAL_TEXT = "Sorry, I can't help with that here. Let's design something to make together."
STOP_TEXT = ("I've made quite a few changes in one go, so I'll stop here. Have a look at the picture, "
             "and tell me what to do next.")


class State(TypedDict, total=False):
    messages: Annotated[list[dict], operator.add]  # Messages API format, append-only
    text: str          # what they said this turn (for the guard)
    design: dict       # the current 3D design (sim-engine.js format)
    test: dict         # its latest test summary
    cards: list[dict]  # cards for this turn: ask (tap options), mspec (spec ready), handoff (our team)
    steps: int         # Claude calls this turn
    edits: int         # design changes this turn
    stop: str          # last stop_reason
    blocked: str       # unsafe / complex / long, when the guard answered


def build_graph(client: Any, checkpointer: Any, engine: Engine | None = None, model: str = MODEL):
    engine = engine or Engine()
    setup = engine.setup()
    system = [{"type": "text", "text": setup["rules"]}]
    tools = setup["tools"]

    def guard(state: State) -> dict:
        g = engine.call("guard", text=state.get("text", ""))
        if not g.get("block"):
            return {"blocked": ""}
        cards = [{"type": "ask", "question": "What would you like to do?", "options": g.get("options") or []}] if g.get("options") else []
        if g["block"] in ("unsafe", "complex"):
            cards.append({"type": "handoff", "topic": g.get("topic", "")})
        return {"blocked": g["block"], "cards": cards,
                "messages": [{"role": "assistant", "content": [{"type": "text", "text": g["reply"]}]}]}

    def designer(state: State) -> dict:
        response = client.beta.messages.create(
            model=model,
            max_tokens=16000,
            system=system,
            tools=tools,
            messages=state["messages"],
            cache_control={"type": "ephemeral"},  # caches the rules, tools and history
            output_config={"effort": EFFORT},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # if a safety classifier declines, retry on the model Anthropic recommends
        )
        steps = state.get("steps", 0) + 1
        if response.stop_reason == "refusal":
            return {"messages": [{"role": "assistant", "content": [{"type": "text", "text": REFUSAL_TEXT}]}],
                    "steps": steps, "stop": "refusal"}
        content = [b.model_dump(mode="json", exclude_none=True) for b in response.content]
        return {"messages": [{"role": "assistant", "content": content}], "steps": steps, "stop": response.stop_reason}

    def run_tools(state: State) -> dict:
        design, test = state.get("design"), state.get("test")
        cards = list(state.get("cards") or [])
        edits = state.get("edits", 0)
        results = []
        for block in state["messages"][-1]["content"]:
            if block.get("type") != "tool_use":
                continue
            name, inp = block["name"], block.get("input") or {}
            try:
                if name in ("start_from", "edit_design") and edits >= MAX_EDITS:
                    raise EngineError("That's enough changes for one message. Stop now: tell them in two sentences what you "
                                      "changed and what's left, and ask before the next step.")
                if name == "ask_user":
                    q = str(inp.get("question", ""))[:200]
                    opts = [str(o)[:60] for o in (inp.get("options") or []) if str(o).strip()][:4]
                    if not q or len(opts) < 2:
                        raise EngineError("Give one question and 2 to 4 options.")
                    cards.append({"type": "ask", "question": q, "options": opts})
                    out = "Shown to them. Now end your turn with a short message."
                elif name == "start_from":
                    r = engine.call("start_from", preset=inp.get("preset"), name=inp.get("name"))
                    design, test, edits = r["design"], r["test"], edits + 1
                    out = json.dumps({"design": r["state"], "test": r["test"]})
                elif name == "edit_design":
                    r = engine.call("edit", design=design, input=inp)
                    design, test, edits = r["design"], r["test"], edits + 1
                    out = json.dumps({"added": r["added"], "notes": r["notes"], "test": r["test"], "design": r["state"]})
                elif name == "test_design":
                    out = json.dumps(engine.call("test", design=design, kg=inp.get("kg"), on=inp.get("on"), push=inp.get("push")))
                elif name == "make_maker_spec":
                    r = engine.call("spec", design=design, title=inp.get("title"), notes=inp.get("notes"))
                    cards.append({"type": "mspec", "title": r["title"], "headline": r["test"], "pieces": r["pieces"], "steps": len(r["steps"])})
                    out = json.dumps({**r, "shown": "They can open the spec, then tap Build it: we arrange a maker, or send the kit."})
                else:
                    raise EngineError(f"Unknown tool {name}.")
                results.append({"type": "tool_result", "tool_use_id": block["id"], "content": out})
            except EngineError as e:
                results.append({"type": "tool_result", "tool_use_id": block["id"], "content": str(e), "is_error": True})
        # All results in one message, so Claude keeps making parallel calls.
        return {"messages": [{"role": "user", "content": results}], "design": design, "test": test, "cards": cards, "edits": edits}

    def wrap_up(state: State) -> dict:
        # Out of steps right after tools: end on an assistant message so the history stays valid.
        return {"messages": [{"role": "assistant", "content": [{"type": "text", "text": STOP_TEXT}]}]}

    def after_guard(state: State) -> str:
        return END if state.get("blocked") else "designer"

    def after_designer(state: State) -> str:
        return "tools" if state.get("stop") == "tool_use" else END

    def after_tools(state: State) -> str:
        return "designer" if state.get("steps", 0) < MAX_STEPS else "wrap_up"

    g = StateGraph(State)
    g.add_node("guard", guard)
    g.add_node("designer", designer)
    g.add_node("tools", run_tools)
    g.add_node("wrap_up", wrap_up)
    g.add_edge(START, "guard")
    g.add_conditional_edges("guard", after_guard, ["designer", END])
    g.add_conditional_edges("designer", after_designer, ["tools", END])
    g.add_conditional_edges("tools", after_tools, ["designer", "wrap_up"])
    g.add_edge("wrap_up", END)
    return g.compile(checkpointer=checkpointer)


def turn_message(engine: Engine, design: dict | None, text: str, selected: str | None = None) -> tuple[dict, dict, dict]:
    """The user message for this turn: their words, with the design as it is in their app now,
    and the piece they tapped in the 3D view, if any (its name is read from the design, not trusted from the app)."""
    r = engine.call("load", design=design or {})
    note = f"\n(Over a limit: {r['warning']})" if r.get("warning") else ""
    piece = next((p for p in r["design"].get("pieces", []) if p.get("id") == selected), None) if selected else None
    tapped = (f"\nThey have tapped the piece \"{piece['name']}\" ({piece['id']}) in the 3D view: \"it\", \"this\" and "
              f"\"that\" mean that piece unless they say otherwise. Change only that piece unless they ask for more.") if piece else ""
    content = (f"Current 3D design (they may have picked a ready design or changed it by talking): {r['state']}\n"
               f"Its test with 30 kg: {r['test']['headline']}{note}{tapped}\n\nThey say: {text}")
    return {"role": "user", "content": content}, r["design"], r["test"]
