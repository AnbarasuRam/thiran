"""Run the API (design guide and desk advisor) with scripted stand-ins for Claude: no API key, no cost.

    cd server && .venv/bin/python tests/run_fake.py     # http://localhost:8787
"""

import os
import sys

os.environ["ADVISOR_NO_DEFAULT_APP"] = "1"
here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.dirname(here), here]

import uvicorn  # noqa: E402

from app import create_app  # noqa: E402
from fake_claude import FakeClient, keyword_reply  # noqa: E402
from fake_designer import designer_reply  # noqa: E402


class FakeBoth(FakeClient):
    """The design guide's fake for /api/design, the desk advisor's for /api/chat."""

    def create(self, **kwargs):
        self.calls.append(kwargs)
        design = any(t["name"] == "edit_design" for t in kwargs.get("tools", []))
        return (designer_reply if design else keyword_reply)(kwargs["messages"])

if __name__ == "__main__":
    uvicorn.run(create_app(FakeBoth()), host="127.0.0.1", port=int(os.environ.get("PORT", 8787)))
