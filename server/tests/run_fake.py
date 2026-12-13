"""Run the advisor API with the scripted stand-in for Claude: no API key, no cost.

    cd server && .venv/bin/python tests/run_fake.py     # http://localhost:8787
"""

import os
import sys

os.environ["ADVISOR_NO_DEFAULT_APP"] = "1"
here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.dirname(here), here]

import uvicorn  # noqa: E402

from app import create_app  # noqa: E402
from fake_claude import FakeClient  # noqa: E402

if __name__ == "__main__":
    uvicorn.run(create_app(FakeClient()), host="127.0.0.1", port=int(os.environ.get("PORT", 8787)))
