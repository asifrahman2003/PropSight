# File: backend/rate_limit.py
# Author: Asifur Rahman
# Purpose: In-memory sliding-window rate limiter for sign-in and sign-up attempts.

from __future__ import annotations

import math
import time
from collections import defaultdict, deque
from collections.abc import Callable
from threading import Lock


class SlidingWindowLimiter:
    """Allow at most ``limit`` hits per key within ``window_seconds``.

    State lives in process memory, so limits are per worker process and reset
    on restart. That is enough for a single-instance deployment; move the
    counters to Redis or the database before running several workers.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._clock = clock
        self._hits: defaultdict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def retry_after(self, key: str) -> int | None:
        """Return seconds until ``key`` may try again, or None if allowed now."""
        with self._lock:
            hits = self._prune(key)

            if len(hits) < self.limit:
                return None

            wait = hits[0] + self.window_seconds - self._clock()
            return max(1, math.ceil(wait))

    def hit(self, key: str) -> None:
        with self._lock:
            self._prune(key).append(self._clock())

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def _prune(self, key: str) -> deque[float]:
        hits = self._hits[key]
        cutoff = self._clock() - self.window_seconds

        while hits and hits[0] <= cutoff:
            hits.popleft()

        return hits
