import { Injectable, Logger } from '@nestjs/common';

interface CacheEntry {
  value: any;
  freshUntil: number;
  staleUntil: number;
}

@Injectable()
export class AppCacheService {
  private readonly logger = new Logger(AppCacheService.name);
  private readonly store = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<any>>();
  private invalidationListeners: Array<(pattern: string | RegExp) => void> = [];

  onInvalidate(listener: (pattern: string | RegExp) => void): void {
    this.invalidationListeners.push(listener);
  }

  /**
   * Retrieve cached value if within fresh window (or optional stale window).
   */
  get<T>(key: string): T | null {
    const item = this.store.get(key);
    if (!item) return null;

    if (Date.now() > item.freshUntil) {
      if (Date.now() > item.staleUntil) {
        this.store.delete(key);
      }
      return null;
    }

    return item.value as T;
  }

  /**
   * Store value in cache with fresh TTL (seconds) and background SWR stale window.
   */
  set<T>(
    key: string,
    value: T,
    ttlSeconds: number = 300,
    staleTtlSeconds: number = Math.max(ttlSeconds * 6, 3600),
  ): void {
    const now = Date.now();
    this.store.set(key, {
      value,
      freshUntil: now + ttlSeconds * 1000,
      staleUntil: now + (ttlSeconds + staleTtlSeconds) * 1000,
    });
  }

  /**
   * Delete single key
   */
  del(key: string): void {
    this.store.delete(key);
  }

  /**
   * Delete all keys matching string prefix or regex pattern
   */
  delPattern(pattern: string | RegExp): void {
    const regex = typeof pattern === 'string' ? new RegExp(`^${pattern}`) : pattern;
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
      }
    }
    for (const listener of this.invalidationListeners) {
      try {
        listener(pattern);
      } catch {
        // Ignore listener errors so mutations never fail
      }
    }
  }

  /**
   * Clear all cached items
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Stale-While-Revalidate cache-aside helper with in-flight request coalescing.
   * Serves cached value immediately within fresh+stale window, refreshing in the
   * background when past freshUntil so users never stall on remote DB latency.
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number = 300,
    staleTtlSeconds: number = Math.max(ttlSeconds * 6, 3600),
  ): Promise<T> {
    const item = this.store.get(key);
    const now = Date.now();

    if (item && now <= item.freshUntil) {
      return item.value as T;
    }

    if (item && now <= item.staleUntil) {
      // Serve stale value immediately and refresh asynchronously in background
      if (!this.inFlight.has(key)) {
        const bgPromise = (async () => {
          try {
            const fresh = await fetchFn();
            this.set(key, fresh, ttlSeconds, staleTtlSeconds);
            return fresh;
          } catch (err) {
            this.logger.debug(`Background SWR refresh skipped for "${key}": ${(err as Error)?.message}`);
            return item.value;
          } finally {
            this.inFlight.delete(key);
          }
        })();
        this.inFlight.set(key, bgPromise);
      }
      return item.value as T;
    }

    if (item && now > item.staleUntil) {
      this.store.delete(key);
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }

    const promise = (async () => {
      try {
        const fresh = await fetchFn();
        this.set(key, fresh, ttlSeconds, staleTtlSeconds);
        return fresh;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }
}
