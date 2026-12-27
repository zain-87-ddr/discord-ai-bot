export type ConversationGuardResult =
  | { allowed: true }
  | { allowed: false; reason: "too_long" | "cooldown" };

/**
 * Lightweight per-member request guard.
 * State is intentionally process-local and is cleared on restart.
 */
export class ConversationRequestGuard {
  private readonly lastAcceptedAt = new Map<string, number>();

  constructor(
    private readonly cooldownMs = 3_000,
    private readonly maxPromptLength = 4_000,
    private readonly maxTrackedUsers = 10_000,
  ) {
    if (!Number.isInteger(cooldownMs) || cooldownMs < 0) {
      throw new RangeError("cooldownMs must be a non-negative integer.");
    }
    if (!Number.isInteger(maxPromptLength) || maxPromptLength < 1) {
      throw new RangeError("maxPromptLength must be a positive integer.");
    }
    if (!Number.isInteger(maxTrackedUsers) || maxTrackedUsers < 1) {
      throw new RangeError("maxTrackedUsers must be a positive integer.");
    }
  }

  check(userId: string, prompt: string, now = Date.now()): ConversationGuardResult {
    if (prompt.length > this.maxPromptLength) {
      return { allowed: false, reason: "too_long" };
    }

    const lastAccepted = this.lastAcceptedAt.get(userId);
    if (lastAccepted !== undefined && now - lastAccepted < this.cooldownMs) {
      return { allowed: false, reason: "cooldown" };
    }

    if (this.lastAcceptedAt.size >= this.maxTrackedUsers) {
      for (const [trackedUserId, acceptedAt] of this.lastAcceptedAt) {
        if (now - acceptedAt >= this.cooldownMs) {
          this.lastAcceptedAt.delete(trackedUserId);
        }
      }
      if (this.lastAcceptedAt.size >= this.maxTrackedUsers) {
        const oldestUserId = this.lastAcceptedAt.keys().next().value;
        if (oldestUserId !== undefined) this.lastAcceptedAt.delete(oldestUserId);
      }
    }

    this.lastAcceptedAt.set(userId, now);
    return { allowed: true };
  }
}
