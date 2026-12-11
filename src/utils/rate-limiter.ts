import { RequestRecord, RateLimitConfig } from '../types/index.js';

/**
 * Rate Limiter with Sliding Window
 * Tracks requests and tokens over a 60-second sliding window
 */
export class RateLimiter {
  private requestHistory: RequestRecord[] = [];
  private activeRequests = 0;
  private waitQueue: Array<() => void> = [];

  constructor(private config: RateLimitConfig) {
    console.log(
      `Rate Limiter initialized: ${config.requestsPerMinute} req/min, ${config.tokensPerMinute} tokens/min, ${config.maxConcurrent} concurrent`
    );
  }

  /**
   * Remove records older than 60 seconds
   */
  private pruneOldRecords(): void {
    const oneMinuteAgo = Date.now() - 60000;
    this.requestHistory = this.requestHistory.filter(
      (record) => record.timestamp > oneMinuteAgo
    );
  }

  /**
   * Check if a request can proceed immediately
   */
  private canProceed(estimatedTokens: number): boolean {
    this.pruneOldRecords();

    // Check concurrent requests
    if (this.activeRequests >= this.config.maxConcurrent) {
      return false;
    }

    // Check requests per minute
    if (this.requestHistory.length >= this.config.requestsPerMinute) {
      return false;
    }

    // Check tokens per minute
    const totalTokens = this.requestHistory.reduce(
      (sum, record) => sum + record.tokens,
      0
    );
    if (totalTokens + estimatedTokens > this.config.tokensPerMinute) {
      return false;
    }

    return true;
  }

  /**
   * Wait for a concurrent request slot
   */
  private async waitForSlot(): Promise<void> {
    return new Promise((resolve) => {
      if (this.activeRequests < this.config.maxConcurrent) {
        resolve();
      } else {
        this.waitQueue.push(resolve);
      }
    });
  }

  /**
   * Wait until rate limits allow the request
   */
  private async waitForRateLimit(estimatedTokens: number): Promise<void> {
    while (!this.canProceed(estimatedTokens)) {
      this.pruneOldRecords();

      if (this.requestHistory.length === 0) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        continue;
      }

      // Calculate wait time based on oldest request expiration
      const oldestRequest = this.requestHistory[0];
      const expiresAt = oldestRequest.timestamp + 60000;
      const waitTime = Math.max(100, expiresAt - Date.now());

      console.log(`Rate limit: waiting ${waitTime}ms...`);
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }

  /**
   * Acquire a request slot
   */
  async acquire(estimatedTokens: number = 1000): Promise<void> {
    // Wait for a concurrent slot
    await this.waitForSlot();

    // Wait for rate limits
    await this.waitForRateLimit(estimatedTokens);

    // Increment active requests
    this.activeRequests++;

    // Record the request
    this.requestHistory.push({
      timestamp: Date.now(),
      tokens: estimatedTokens,
    });
  }

  /**
   * Release a request slot
   */
  release(): void {
    this.activeRequests--;

    // Process waiting requests
    if (this.waitQueue.length > 0) {
      const resolve = this.waitQueue.shift();
      if (resolve) {
        resolve();
      }
    }
  }

  /**
   * Get current rate limit status
   */
  getStatus(): {
    activeRequests: number;
    totalRequests: number;
    totalTokens: number;
  } {
    this.pruneOldRecords();
    const totalTokens = this.requestHistory.reduce(
      (sum, record) => sum + record.tokens,
      0
    );
    return {
      activeRequests: this.activeRequests,
      totalRequests: this.requestHistory.length,
      totalTokens,
    };
  }
}

export default RateLimiter;
