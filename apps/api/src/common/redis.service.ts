import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: Redis | null = null;
  private readonly memoryFallback = new Map<string, MemoryCacheEntry>();
  public readonly mode: 'redis' | 'memory';

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl && redisUrl.trim().length > 0) {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });
      this.client.on('error', () => {
        // Fallback handled gracefully by callers
      });
      this.mode = 'redis';
    } else {
      this.mode = 'memory';
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.client) {
      try {
        return await this.client.get(key);
      } catch {
        // fallback below
      }
    }
    const entry = this.memoryFallback.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryFallback.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds = 300): Promise<void> {
    if (this.client) {
      try {
        await this.client.set(key, value, 'EX', ttlSeconds);
        return;
      } catch {
        // fallback below
      }
    }
    this.memoryFallback.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    if (this.client) {
      try {
        await this.client.del(key);
      } catch {
        // ignore
      }
    }
    this.memoryFallback.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const k of this.memoryFallback.keys()) {
      if (k.startsWith(prefix)) this.memoryFallback.delete(k);
    }
    if (this.client) {
      try {
        const keys = await this.client.keys(`${prefix}*`);
        if (keys.length > 0) await this.client.del(...keys);
      } catch {
        // ignore
      }
    }
  }

  async incrWithWindow(key: string, windowSeconds: number): Promise<number> {
    if (this.client) {
      try {
        const count = await this.client.incr(key);
        if (count === 1) await this.client.expire(key, windowSeconds);
        return count;
      } catch {
        // fallback below
      }
    }
    const existing = await this.get(key);
    const next = existing ? Number(existing) + 1 : 1;
    await this.set(key, String(next), windowSeconds);
    return next;
  }
}
