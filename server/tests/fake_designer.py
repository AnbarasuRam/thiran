"""A stand-in for Claude as the design guide, for tests and offline demos. It never calls the API.

Keywords in the latest message decide which design tools it asks for; after tool results it replies
in a sentence (saying so if a tool was refused). Responses are real SDK objects.
"""

import re

from fake_claude import _ids, _msg, text


def tool_use(tool, **inp):
    return {"type": "tool_use", "id": f"toolu_fake_{next(_ids)}", "name": tool, "input": inp}


def _said(messages):
    for m in reversed(messages):
        if m["role"] == "user" and isinstance(m["content"], str):
            return m["content"].split("They say:")[-1].lower()
    return ""


def designer_reply(messages):
    last = messages[-1]
    if last["role"] == "user" and isinstance(last["content"], list):  # tool results came back
        errs = [b["content"] for b in last["content"] if b.get("is_error")]
        if errs:
            return _msg([text("I couldn't do that: " + errs[0][:200])], "end_turn")
        return _msg([text("Done. Have a look at the picture, and tell me what to change.")], "end_turn")
    t = _said(messages)
    calls = []
    if "coop" in t or "hen" in t:
        calls.append(tool_use("start_from", preset="coop", name="Hen coop"))
    tapped = re.search(r'tapped the piece "(.+?)" \((\w+)\)', messages[-1]["content"] if isinstance(messages[-1]["content"], str) else "")
    if tapped and "remove it" in t:
        calls.append(tool_use("edit_design", remove=[tapped.group(1)]))
    if "perch" in t and "longer" in t:
        calls.append(tool_use("edit_design", change=[{"piece": "Perch", "L": 520}]))
    if "huge" in t:  # far past the limits
        calls.append(tool_use("edit_design", add=[{"name": f"Slat {i}", "L": 300, "W": 40, "T": 20, "pos": [0, 900 + i * 25, 0]} for i in range(70)]))
    if "float" in t:  # a piece in mid-air: the design falls
        calls.append(tool_use("edit_design", add=[{"name": "Loose board", "L": 300, "W": 100, "T": 20, "pos": [2000, 1500, 0]}]))
    if "spec" in t:
        calls.append(tool_use("make_maker_spec", title="My design"))
    if "where" in t:
        calls.append(tool_use("ask_user", question="Where will it go?", options=["In the yard", "On the terrace"]))
    if calls:
        return _msg([text("Let me do that.")] + calls, "tool_use")
    return _msg([text("What would you like to build? Pick a ready design, or tell me your idea.")], "end_turn")


class FakeDesigner:
    """Mimics client.beta.messages.create. Pass `script` (responses or functions of messages)."""

    def __init__(self, script=None):
        self.calls = []
        self.script = list(script or [])
        self.beta = self
        self.messages = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.script:
            r = self.script.pop(0)
            return r(kwargs["messages"]) if callable(r) else r
        return designer_reply(kwargs["messages"])


def always_editing(messages):
    """A runaway guide: keeps changing the design and never stops."""
    return _msg([tool_use("edit_design", change=[{"piece": "Perch", "L": 400 + len(messages)}])], "tool_use")
