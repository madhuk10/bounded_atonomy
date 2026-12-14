import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RateLimiter } from '../src/utils/rate-limiter.js';

/** Track whether a promise has settled without awaiting it. */
function track(promise: Promise<unknown>) {
  const state = { done: false };
  void promise.then(() => {
    state.done = true;
  });
  return state;
}

describe('RateLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('allows requests up to the per-minute limit, then waits for the window to slide', async () => {
    const limiter = new RateLimiter({ requestsPerMinute: 2, tokensPerMinute: 1_000_000, maxConcurrent: 10 });

    await limiter.acquire(10);
    await limiter.acquire(10);
    expect(limiter.getStatus().totalRequests).toBe(2);

    const third = track(limiter.acquire(10));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(third.done).toBe(false); // still inside the 60s window

    await vi.advanceTimersByTimeAsync(30_001);
    expect(third.done).toBe(true);
  });

  it('blocks when the token budget would be exceeded', async () => {
    const limiter = new RateLimiter({ requestsPerMinute: 100, tokensPerMinute: 1000, maxConcurrent: 10 });

    await limiter.acquire(600);
    expect(limiter.getStatus().totalTokens).toBe(600);

    const second = track(limiter.acquire(600)); // 600 + 600 > 1000
    await vi.advanceTimersByTimeAsync(59_000);
    expect(second.done).toBe(false);

    await vi.advanceTimersByTimeAsync(1_001);
    expect(second.done).toBe(true);
  });

  it('allows a request that fits in the remaining token budget', async () => {
    const limiter = new RateLimiter({ requestsPerMinute: 100, tokensPerMinute: 1000, maxConcurrent: 10 });

    await limiter.acquire(600);
    const second = track(limiter.acquire(400)); // exactly fills the budget
    await vi.advanceTimersByTimeAsync(0);

    expect(second.done).toBe(true);
  });

  it('enforces the concurrency limit until a slot is released', async () => {
    const limiter = new RateLimiter({ requestsPerMinute: 100, tokensPerMinute: 1_000_000, maxConcurrent: 1 });

    await limiter.acquire(10);
    expect(limiter.getStatus().activeRequests).toBe(1);

    const second = track(limiter.acquire(10));
    await vi.advanceTimersByTimeAsync(1000);
    expect(second.done).toBe(false);

    limiter.release();
    await vi.advanceTimersByTimeAsync(0);

    expect(second.done).toBe(true);
    expect(limiter.getStatus().activeRequests).toBe(1);
  });
});
