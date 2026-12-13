"""HTTP API for the chat advisor.

Run locally:   uvicorn app:app --port 8787        (from the server/ folder)
Environment:   ANTHROPIC_API_KEY (or an `ant auth login` profile)
               ALLOWED_ORIGINS   comma-separated origins of the app, e.g. https://you.github.io
"""

import logging
import os
import re
from typing import Literal, Optional

import anthropic
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.memory import MemorySaver
from pydantic import BaseModel, Field

from advisor.graph import build_graph

log = logging.getLogger("advisor")


class Event(BaseModel):
    """Something the parent did in the app, outside the chat. The server words it, so it can't carry instructions."""

    type: Literal["order_placed", "waitlist_joined", "plan_opened", "connection_requested"]
    order_id: Optional[str] = Field(None, pattern=r"^LBM-[A-Z0-9]{6}$")
    kind: Optional[Literal["knit", "clay"]] = None
    path: Optional[Literal["wood", "knit", "clay"]] = None


class ChatIn(BaseModel):
    thread_id: str = Field(pattern=r"^[A-Za-z0-9-]{8,64}$")
    message: str = Field(min_length=1, max_length=2000)
    events: list[Event] = Field(default_factory=list, max_length=5)


def _event_text(e: Event) -> str:
    if e.type == "order_placed":
        return f"The parent sent kit quote request {e.order_id} using the form. The team will call with the final price."
    if e.type == "waitlist_joined":
        return f"The parent joined the {e.kind} waiting list using the form."
    if e.type == "connection_requested":
        maker = {"wood": "carpenter", "knit": "knitter", "clay": "potter"}.get(e.path or "", "maker")
        return f"The parent asked to be connected with a local {maker} using the form. The team will call them and make the introduction."
    return "The parent opened the plan sheet."


def create_app(client=None, checkpointer=None) -> FastAPI:
    graph = build_graph(client or anthropic.Anthropic(), checkpointer or MemorySaver())
    app = FastAPI(title="Learning by Making advisor")
    origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:8765").split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["POST", "GET"], allow_headers=["Content-Type"])

    @app.get("/api/health")
    def health():
        return {"ok": True}

    @app.post("/api/chat")
    def chat(body: ChatIn):
        config = {"configurable": {"thread_id": body.thread_id}}
        before = len(graph.get_state(config).values.get("messages", []))
        new = [{"role": "user", "content": body.message}]
        if body.events:
            new.append({"role": "system", "content": "From the app: " + " ".join(_event_text(e) for e in body.events)})
        try:
            out = graph.invoke({"messages": new, "cards": [], "steps": 0}, config)
        except anthropic.RateLimitError:
            raise HTTPException(503, "The advisor is busy. Please try again in a minute.")
        except (anthropic.APIConnectionError, anthropic.InternalServerError):
            raise HTTPException(502, "The advisor couldn't be reached. Please try again.")
        except anthropic.APIStatusError as e:
            log.error("Claude API error %s (request %s): %s", e.status_code, getattr(e, "request_id", None), e.message)
            raise HTTPException(500, "Something went wrong on our side.")
        turn = out["messages"][before:]
        reply = "\n\n".join(
            b["text"] for m in turn if m["role"] == "assistant" for b in m["content"] if b.get("type") == "text" and b.get("text")
        )
        return {"reply": reply, "cards": out.get("cards", []), "design": out.get("design"), "profile": out.get("profile")}

    return app


if os.environ.get("ADVISOR_NO_DEFAULT_APP") != "1":
    app = create_app()
