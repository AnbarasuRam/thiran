"""The 3D design engine, through a long-lived Node process (bridge.js) running the app's own files.

    engine = Engine()
    engine.call("start_from", preset="coop")   # → {"design": …, "state": …, "test": …}

A plain-language problem from the engine (a piece that doesn't exist, a change past the limits)
raises EngineError with that text, which goes back to Claude as a tool error so it can fix it.
"""

import json
import os
import shutil
import subprocess
import threading

BRIDGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge.js")


class EngineError(Exception):
    """A problem with the request, in words Claude (and a person) can act on."""


class Engine:
    def __init__(self, node: str | None = None):
        self.node = node or os.environ.get("NODE_BIN") or shutil.which("node") or "node"
        self.proc: subprocess.Popen | None = None
        self.lock = threading.Lock()  # one request at a time on the pipe
        self._init = None

    def _start(self):
        self.proc = subprocess.Popen(
            [self.node, BRIDGE], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", bufsize=1,
        )

    def call(self, op: str, **kw) -> dict:
        line = json.dumps({"op": op, **kw}) + "\n"
        with self.lock:
            for attempt in (1, 2):  # restart once if Node went away
                if self.proc is None or self.proc.poll() is not None:
                    self._start()
                try:
                    self.proc.stdin.write(line)
                    self.proc.stdin.flush()
                    out = self.proc.stdout.readline()
                    if out:
                        break
                except (BrokenPipeError, OSError):
                    pass
                self.proc = None
                if attempt == 2:
                    raise RuntimeError("The design engine (Node) isn't running.")
        res = json.loads(out)
        if isinstance(res, dict) and "error" in res:
            raise EngineError(res["error"])
        return res

    def setup(self) -> dict:
        """The guide's rules and tools, from sim-agent.js and design-guard.js."""
        if self._init is None:
            self._init = self.call("init")
        return self._init

    def close(self):
        if self.proc and self.proc.poll() is None:
            self.proc.stdin.close()
            self.proc.wait(timeout=5)
