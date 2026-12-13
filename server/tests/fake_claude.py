"""A stand-in for the Anthropic client, for tests and offline demos. It never calls the API.

It answers like a very simple advisor: keywords in the parent's message decide which tool it
asks for, and after tool results it replies with a short text. Responses are real SDK objects.
"""

import itertools
import re

from anthropic.types.beta import BetaMessage

_ids = itertools.count(1)


def _msg(content, stop):
    return BetaMessage.model_validate({
        "id": f"msg_fake_{next(_ids)}", "type": "message", "role": "assistant", "model": "fake",
        "content": content, "stop_reason": stop, "stop_sequence": None,
        "usage": {"input_tokens": 1, "output_tokens": 1},
    })


def tool_use(name, **inp):
    return {"type": "tool_use", "id": f"toolu_fake_{next(_ids)}", "name": name, "input": inp}


def text(t):
    return {"type": "text", "text": t}


def _last_user_text(messages):
    for m in reversed(messages):
        if m["role"] == "user" and isinstance(m["content"], str):
            return m["content"].lower()
    return ""


def keyword_reply(messages):
    """Pick a response from the conversation so far."""
    last = messages[-1]
    if last["role"] == "user" and isinstance(last["content"], list):  # tool results came back
        return _msg([text("Done. Have a look at the card below, and tell me what you'd like to change.")], "end_turn")
    t = _last_user_text(messages)
    calls = []
    if "meet" not in t and re.search(r"\b(loves?|likes?|age|years? old|\d+ ?yo)\b", t):
        age = re.search(r"\b(\d{1,2})\b", t)
        band = None if not age else ("7-8" if int(age.group(1)) <= 8 else "9-11")
        calls.append(tool_use("remember_child", interests=["drawing"] if "draw" in t else [], **({"age_band": band} if band else {})))
        calls.append(tool_use("show_ideas", ideas=[
            {"id": "writing_desk", "why": "A desk of her own for drawing every day."},
            {"id": "pinch_pot_pen_holder", "why": "A pen holder for that desk, shaped with her own hands."}]))
    if "desk" in t or "wide" in t or "slope" in t or "flat" in t:
        change = {}
        if "wide" in t or "two" in t or "brother" in t or "sister" in t:
            change["w"] = 28
        if "flat" in t:
            change["r"] = 0
        calls.append(tool_use("design_desk", **change))
    pin = re.search(r"\b([1-9]\d{5})\b", t)
    if pin:
        calls.append(tool_use("find_makers", pin=pin.group(1)))
    elif "meet" in t:
        calls.append(tool_use("request_connection", idea="writing_desk", maker_id=1, maker_name="Murugan"))
    elif "connect" in t or "can't find" in t:
        calls.append(tool_use("request_connection", idea="writing_desk"))
    elif "plan" in t or "carpenter" in t or "blueprint" in t or "locally" in t:
        calls.append(tool_use("make_it_locally", idea="writing_desk"))
    if "order" in t or "buy" in t or "kit" in t:
        calls.append(tool_use("start_order", manual="pdf"))
    if "knit" in t or "clay" in t:
        calls.append(tool_use("join_waitlist", kind="knit" if "knit" in t else "clay"))
    if calls:
        return _msg([text("Let me show you.")] + calls, "tool_use")
    return _msg([text("Tell me a little about your child: how old are they, and what do they love doing?")], "end_turn")


class FakeClient:
    """Mimics client.beta.messages.create. Pass `script` (a list of responses) or rely on keyword_reply."""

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
        return keyword_reply(kwargs["messages"])


def refusal():
    return _msg([], "refusal")


def loop_forever(messages):
    return _msg([tool_use("make_it_locally", idea="writing_desk")], "tool_use")
