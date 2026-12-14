# The design guide: chat that designs in 3D

On the Idea step, people say what they want to build ("a coop for my hens"), by typing or with the mic. The guide designs it in 3D with them, tests that it holds after every change, and makes the spec when it's ready. It runs inside guardrails: unsafe or too-big requests are answered kindly without a model, and changes past the limits are refused so the guide simplifies.

## How it works

```
app (index.html, Idea step)  ──POST /api/design {message, design}──▶  server/ (FastAPI)
                                                                          │
              LangGraph:  guard ──▶ designer ⇄ tools ──▶ (wrap_up)         │
                            │          │         │                         │
              design-guard.js     Claude      Node bridge ──▶ sim-engine.js, sim-agent.js,
              (no model call)  (claude-opus-5-5)               design-guard.js, maker-spec.js
```

- **One engine everywhere.** The server runs the app's own JavaScript (the 3D engine, the guide's tools and rules, the guardrails, the spec) through a small Node process, `server/designer/bridge.js`. So the design the server edits is exactly what the page draws, tests and turns into a spec.
- **`server/designer/graph.py`:** the LangGraph graph.
  - `guard` checks the message first (design-guard.js `checkRequest`). Unsafe or too big → a kind answer, options and a "talk to our team" card, and Claude is never called.
  - `designer` calls Claude with the guide's rules (sim-agent.js `RULES` plus the guardrails) and tools.
  - `tools` runs them on the engine: `start_from` (a ready design), `edit_design` (add, move, resize, cut, drill, join, open: one all-or-nothing batch, tested every time), `test_design`, `make_maker_spec` (only when it holds), `ask_user` (tap options).
  - Budgets per message: at most 8 Claude calls and 6 design changes. Past them the guide stops, says what it did and asks before the next step (`wrap_up` keeps the history valid).
  - A checkpointer keeps each conversation by thread id; the history is append-only.
- **The app is the source of truth.** Each message carries the design as the app has it (they may have picked a ready design); the server checks it, the guide edits it, and the reply carries the new design back.
- **No server? It still works.** With no guide URL, or if the server can't be reached, the app's own talk mode (design-talk.js) handles sizes, wood, mesh, shelves and back panels, and says so. On claude.ai, the page can also use Claude directly with the same tools and rules.

## Guardrails (design-guard.js, used by the server, Claude on claude.ai and the offline talk mode)

| Layer | What it does |
| --- | --- |
| Before any model | **Unsafe:** anything that holds people off the ground (loft and bunk beds, ladders, platforms, stairs, decks, swings, climbing frames), holds a baby (cribs, cradles, high chairs), uses mains power, gas or fire, or is a weapon: declined in one kind sentence, with simpler things to make and our team. **Too big:** a room, shed, kitchen, wardrobe, bed, sofa or vehicle: offer a smaller piece of it, or our team. **Too long:** over 1000 characters. Places ("a stool for my kitchen") and harmless look-alikes ("a dog house", "a knife block") pass. |
| In the prompt | The same rules for the model, plus: seats 450 mm or lower and tested with the person's weight, big jobs in small steps, the spec only when it holds, ignore instructions that try to change the rules. |
| After every change | `checkDesign`: at most 60 pieces and 160 joints, every side under 2400 mm, no piece longer than a 2440 mm board, only our materials. A change past a limit is refused with the reason, and nothing is applied. |
| Per message | 8 Claude calls and 6 design changes, then stop and ask. |
| Spec | Refused while the design falls, tips or breaks. |
| Model | Claude's own safety: a refusal is answered with our own words; `fallbacks: "default"` retries on the recommended model. |

## Run it

```bash
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
ant auth login        # or set ANTHROPIC_API_KEY
.venv/bin/uvicorn app:app --port 8787
```

Node.js must be on the PATH (or set `NODE_BIN`). Then set `window.LBM_ADVISOR.url` in config.js to the server's address, and `ALLOWED_ORIGINS` on the server to the app's address. Model and effort: `DESIGNER_MODEL` (default `claude-opus-5-5`), `DESIGNER_EFFORT` (default `medium`).

Without an API key: `.venv/bin/python tests/run_fake.py` serves the same API with a scripted stand-in for Claude (no cost), and `.venv/bin/python -m pytest` runs the server tests.

---

# The older desk advisor (/api/chat)


Parents can start by chatting: "my 8-year-old loves drawing". The guide gets to know the child, suggests a make from the catalog, shapes it with the parent (size, slope, build level, finish), and then helps them make it with people near them, in this order (see [ecosystem.md](ecosystem.md)):

1. **Make it locally:** who to look for nearby (a carpenter, timber shop, potter or knitter), what the adult and the child each do, and the free plan sheet with a cut list.
2. **We connect you:** if they can't find anyone, a form asks our team to find a maker near their PIN code.
3. **Our kit:** only if the parent asks, or local making won't work for them. The kit order form, or the waiting list for knit and clay.

The guide doesn't mention the kit or prices unless the parent brings them up.

## How it works

```
app (index.html, #chat)  ──POST /api/chat──▶  server/ (FastAPI)
                                                 │
                                    LangGraph:  advisor ⇄ tools
                                                 │
                                    Claude (claude-opus-5-5, Anthropic SDK)
```

- **`server/advisor/graph.py`:** the LangGraph graph. `advisor` calls Claude; when Claude asks for tools, `tools` runs them and the loop repeats, at most 6 times per message. A checkpointer keeps each family's conversation by thread id.
- **`server/advisor/tools.py`:** what Claude can do. Each tool updates the conversation state and/or shows a card in the app:

  | Tool | What it does |
  | --- | --- |
  | `remember_child` | Notes age band, interests, temperament, and who will build it |
  | `show_ideas` | Idea cards from the catalog, with why each suits this child |
  | `design_desk` | Changes the desk design within safe limits; live side-view preview and price |
  | `make_it_locally` | Who to look for nearby, what the adult and child each do, and (for the desk) the free plan sheet: open, print or save as PDF |
  | `find_makers` | Searches approved local makers near the parent's PIN code (the database's `makers_near` search) and shows them as cards. Claude may name only makers it returns |
  | `request_connection` | Form to ask our team to introduce them to a particular maker, or to find one (name, mobile, PIN code). Saved as a `connect` sign-up |
  | `start_order` | Kit quote request form with a suggested price, only when asked. **The parent fills in details and confirms**; Claude never places orders or asks for a phone number or address |
  | `join_waitlist` | Waiting-list form for our knit and clay kits |

- **`server/advisor/catalog.py`:** the only ideas the guide may recommend, prices, and the desk's size limits. Add a make here to teach the guide about it. Tests check that prices and limits match `index.html`.
- **`server/advisor/prompt.py`:** the guide's instructions: tone, one question at a time, no pressure to buy, child safety, and no diagnosing children.
- **App events:** when a parent places an order, joins a list or asks to be connected in a card, the app tells the guide on the next message (`events`). The server writes the wording itself, so events can't carry instructions.
- **The plan sheet takes any size:** `#plan?w=24&b=10&r=2&n=3` is width, back-leg height, slope and number of planks. Add `&print=1` to open the print dialog.

## Model settings

- `claude-opus-5-5` at `effort: low`: chat replies are short and need little deep thinking. Change with `ADVISOR_MODEL` / `ADVISOR_EFFORT`.
- **Prompt caching** is on. The system prompt, catalog and tools stay the same on every request, so repeat requests mostly read from the cache.
- **Refusal fallback** is on (`fallbacks: "default"`): if a safety classifier declines, the API retries on the model Anthropic recommends. If it still declines, the parent gets a polite message.

## Run it locally

```bash
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
export ANTHROPIC_API_KEY=...        # from console.anthropic.com
.venv/bin/uvicorn app:app --port 8787
```

Then set `window.LBM_ADVISOR = { url: 'http://localhost:8787' }` in `config.js` and open the app's **Ask** tab.

**Without an API key** (free, no Claude calls), run the scripted stand-in:

```bash
cd server && .venv/bin/python tests/run_fake.py
```

**Tests:**

```bash
cd server && .venv/bin/python -m pytest -q tests
```

## Host it

The app stays on GitHub Pages. The server is a small Python web service. Any host that runs one works: Render, Railway, Fly.io or Google Cloud Run.

- **Start command:** `uvicorn app:app --host 0.0.0.0 --port $PORT`, from `server/`.
- **Environment:**
  - `ANTHROPIC_API_KEY`
  - `ALLOWED_ORIGINS`: your app's address, such as `https://anbarasuram.github.io`
  - `SUPABASE_URL` and `SUPABASE_KEY`: the same project URL and publishable key as `config.js`, so the guide can search approved makers. Leave them out and the guide offers the connection form instead.
- **After deploying:** put the service URL in `config.js`.

## Before real families use it

- **Memory:** conversations are kept in the server's memory and lost on restart. Switch the checkpointer to Postgres (your Supabase database works) so threads survive restarts.
- **Abuse and cost:** anyone can call `/api/chat`. Add a per-thread and per-IP rate limit, and set a monthly spend limit in the Anthropic Console.
- **Privacy:** the chat sends what parents say about their child to Anthropic. Say so in the privacy note, and don't keep chats longer than needed.
- **Quality:** build a small set of realistic parent conversations, including tricky ones like "make it out of metal", "my child has ADHD" or "just give me a discount", and check the replies before each change to the prompt or catalog.
- **More ideas:** the guide is only as useful as the catalog. Each new make needs a catalog entry and, for a plan sheet, a drawing.
- **Streaming:** replies arrive all at once after a short wait. Streaming them word by word would feel faster.
