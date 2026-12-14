import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withRetry, withTimeout, withRetryAndTimeout } from '../src/utils/error-handler.js';
import { ReviewError, ErrorCodes } from '../src/types/index.js';

describe('error-handler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0); // no jitter, deterministic delays
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('withRetry', () => {
    it('succeeds after a failure', async () => {
      const fn = vi
        .fn<() => Promise<string>>()
        .mockRejectedValueOnce(new Error('transient'))
        .mockResolvedValueOnce('ok');

      const promise = withRetry(fn, 3, 1000);
      await vi.advanceTimersByTimeAsync(1000); // first backoff = 1000ms

      await expect(promise).resolves.toBe('ok');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('throws RETRY_EXHAUSTED when attempts run out', async () => {
      const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new Error('always fails'));

      const assertion = expect(withRetry(fn, 2, 100)).rejects.toMatchObject({
        name: 'ReviewError',
        code: ErrorCodes.RETRY_EXHAUSTED,
        message: expect.stringContaining('always fails'),
      });
      await vi.advanceTimersByTimeAsync(100 + 200); // backoffs: 100ms, 200ms

      await assertion;
      expect(fn).toHaveBeenCalledTimes(3); // initial attempt + 2 retries
    });
  });

  describe('withTimeout', () => {
    it('rejects with AGENT_TIMEOUT when the operation is too slow', async () => {
      const never = () => new Promise<string>(() => {});

      const assertion = expect(withTimeout(never, 5000)).rejects.toSatisfy(
        (e: unknown) => e instanceof ReviewError && e.code === ErrorCodes.AGENT_TIMEOUT
      );
      await vi.advanceTimersByTimeAsync(5000);

      await assertion;
    });

    it('returns the result when the operation finishes in time', async () => {
      await expect(withTimeout(async () => 'done', 5000)).resolves.toBe('done');
    });
  });

  describe('withRetryAndTimeout', () => {
    it('retries after a timeout', async () => {
      const fn = vi
        .fn<() => Promise<string>>()
        .mockImplementationOnce(() => new Promise<string>(() => {})) // hangs -> timeout
        .mockResolvedValueOnce('recovered');

      const promise = withRetryAndTimeout(fn, 1, 1000, 100);
      await vi.advanceTimersByTimeAsync(1000 + 100); // timeout, then backoff

      await expect(promise).resolves.toBe('recovered');
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });
});
