"""Look up approved local makers near a PIN code, through the database's makers_near search.

It uses the same public key as the app (SUPABASE_URL and SUPABASE_KEY in the environment), so the
advisor can see exactly what a family can see: approved makers, without phone numbers.
"""

import os

import httpx

FIELDS = ("id", "name", "craft", "craft_note", "area", "about", "same_pin")


def configured() -> bool:
    return bool(os.environ.get("SUPABASE_URL") and os.environ.get("SUPABASE_KEY"))


def makers_near(pin: str, craft: str | None = None) -> list[dict] | None:
    """Approved makers near this PIN code, or None if the maker list isn't connected."""
    if not configured():
        return None
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/rpc/makers_near"
    key = os.environ["SUPABASE_KEY"]
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):  # legacy anon keys are JWTs
        headers["Authorization"] = f"Bearer {key}"
    r = httpx.post(url, headers=headers, json={"p_pin": pin, "p_craft": craft}, timeout=10)
    r.raise_for_status()
    return [{k: m.get(k) for k in FIELDS} for m in r.json()][:5]


# Tests replace this with a stand-in.
lookup = makers_near
