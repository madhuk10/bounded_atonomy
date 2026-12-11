import { ReviewError, ErrorCodes } from '../types/index.js';

/**
 * Retry with exponential backoff and jitter
 * @param fn - Async function to retry
 * @param maxRetries - Maximum number of retry attempts
 * @param delayMs - Initial delay in milliseconds
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt > maxRetries) {
        break;
      }

      // Calculate exponential backoff with jitter
      const backoffDelay = delayMs * Math.pow(2, attempt - 1);
      const jitter = Math.random() * 100; // Random jitter 0-100ms
      const totalDelay = backoffDelay + jitter;

      console.log(
        `Retry attempt ${attempt}/${maxRetries} after ${totalDelay.toFixed(0)}ms...`
      );

      await new Promise((resolve) => setTimeout(resolve, totalDelay));
    }
  }

  throw new ReviewError(
    `Operation failed after ${maxRetries} retries: ${lastError?.message || 'Unknown error'}`,
    ErrorCodes.RETRY_EXHAUSTED
  );
}

/**
 * Timeout wrapper for promises
 * @param fn - Async function to execute
 * @param timeoutMs - Timeout in milliseconds
 */
export async function withTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number = 30000
): Promise<T> {
  return Promise.race([
    fn(),
    new Promise<T>((_, reject) =>
      setTimeout(() => {
        reject(
          new ReviewError(
            `Operation timed out after ${timeoutMs}ms`,
            ErrorCodes.AGENT_TIMEOUT
          )
        );
      }, timeoutMs)
    ),
  ]);
}

/**
 * Combine retry and timeout
 */
export async function withRetryAndTimeout<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  timeoutMs: number = 30000,
  initialDelayMs: number = 1000
): Promise<T> {
  return withRetry(
    () => withTimeout(fn, timeoutMs),
    maxRetries,
    initialDelayMs
  );
}
