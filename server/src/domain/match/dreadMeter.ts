/**
 * The {@link DreadMeter} aggregate: a monotonically-rising tension gauge. Dread
 * rises as the party explores new rooms; when it reaches the threshold the haunt
 * triggers. The threshold scales with building height via
 * {@link DREAD.threshold}.
 */
import { DREAD, type DreadMeter as DreadMeterView } from "@crypt-crawl/shared";

export class DreadMeter {
  private current = 0;
  private readonly limit: number;

  constructor(floors: number) {
    this.limit = DREAD.threshold(floors);
  }

  get value(): number {
    return this.current;
  }

  get threshold(): number {
    return this.limit;
  }

  /** Raise dread by `amount` (default 1) and report whether the threshold is met. */
  rise(amount = 1): boolean {
    this.current += amount;
    return this.atThreshold;
  }

  get atThreshold(): boolean {
    return this.current >= this.limit;
  }

  reset(): void {
    this.current = 0;
  }

  snapshot(): DreadMeterView {
    return { value: this.current, threshold: this.limit };
  }
}
