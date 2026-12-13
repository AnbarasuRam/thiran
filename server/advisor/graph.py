"""The conversation as a LangGraph graph.

    START → advisor ──(Claude asked for tools)──→ tools ──→ advisor … → END

`advisor` calls Claude through the Anthropic SDK; `tools` runs the tools Claude asked for and
collects the cards to show in the app. The checkpointer keeps each family's conversation by
thread id. The message history is only ever appended to, never edited, as the API requires.
"""

import operator
import os
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph

from .prompt import SYSTEM_PROMPT
from .tools import run_tool, tool_definitions

MODEL = os.environ.get("ADVISOR_MODEL", "claude-opus-5-5")
EFFORT = os.environ.get("ADVISOR_EFFORT", "low")  # chat replies rarely need deep thinking
MAX_STEPS = 6  # Claude calls per parent message; stops a runaway tool loop
REFUSAL_TEXT = "Sorry, I can't help with that here. I'm happy to talk about making something with your child."


class State(TypedDict, total=False):
    messages: Annotated[list[dict], operator.add]  # Messages API format, append-only
    profile: dict  # what we know about the child
    design: dict  # current writing desk design
    kit: dict  # build level and finish for a kit
    cards: list[dict]  # cards to show for this turn
    steps: int  # Claude calls in this turn
    stop: str  # last stop_reason


def build_graph(client: Any, checkpointer: Any, model: str = MODEL):
    tools = tool_definitions()

    def advisor(state: State) -> dict:
        response = client.beta.messages.create(
            model=model,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
            tools=tools,
            messages=state["messages"],
            cache_control={"type": "ephemeral"},  # caches system prompt, tools and history
            output_config={"effort": EFFORT},
            # If a safety classifier declines, the API retries on the model Anthropic recommends.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        steps = state.get("steps", 0) + 1
        if response.stop_reason == "refusal":
            # Discard anything partial; answer with our own words so the history stays valid.
            return {"messages": [{"role": "assistant", "content": [{"type": "text", "text": REFUSAL_TEXT}]}],
                    "steps": steps, "stop": "refusal"}
        content = [block.model_dump(mode="json", exclude_none=True) for block in response.content]
        return {"messages": [{"role": "assistant", "content": content}], "steps": steps, "stop": response.stop_reason}

    def run_tools(state: State) -> dict:
        view = dict(state)
        updates: dict = {}
        cards = list(state.get("cards") or [])
        results = []
        for block in state["messages"][-1]["content"]:
            if block.get("type") != "tool_use":
                continue
            text, upd, new_cards, is_error = run_tool(block["name"], block.get("input") or {}, view)
            view.update(upd)
            updates.update(upd)
            cards += new_cards
            result = {"type": "tool_result", "tool_use_id": block["id"], "content": text}
            if is_error:
                result["is_error"] = True
            results.append(result)
        # All results go back in one message, so Claude keeps making parallel calls.
        return {"messages": [{"role": "user", "content": results}], "cards": cards, **updates}

    def after_advisor(state: State) -> str:
        # Run tools only for a complete tool request (not one cut off by max_tokens or a refusal).
        return "tools" if state.get("stop") == "tool_use" else END

    def after_tools(state: State) -> str:
        return "advisor" if state.get("steps", 0) < MAX_STEPS else END

    g = StateGraph(State)
    g.add_node("advisor", advisor)
    g.add_node("tools", run_tools)
    g.add_edge(START, "advisor")
    g.add_conditional_edges("advisor", after_advisor, ["tools", END])
    g.add_conditional_edges("tools", after_tools, ["advisor", END])
    return g.compile(checkpointer=checkpointer)
