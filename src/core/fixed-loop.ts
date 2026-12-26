export interface FixedLoopOptions {
  /** Fixed simulation tick size in seconds (default 1/30s) */
  stepSize?: number;
  /** Maximum frame delta accepted before clamping (default 0.05s) */
  maxFrameDt?: number;
  /** Maximum fixed steps executed per frame to prevent spiral of death */
  maxStepsPerFrame?: number;
}

/**
 * Fixed-timestep accumulator ensuring identical simulation outcomes across
 * 30Hz, 60Hz, 120Hz, and software-WebGL paced frame loops.
 */
export class FixedTimestepLoop {
  readonly stepSize: number;
  readonly maxFrameDt: number;
  readonly maxStepsPerFrame: number;
  private accumulator = 0;
  private _totalSimTime = 0;
  private _totalSteps = 0;

  constructor(options: FixedLoopOptions = {}) {
    this.stepSize = options.stepSize ?? 1 / 30;
    this.maxFrameDt = options.maxFrameDt ?? 0.05;
    this.maxStepsPerFrame = options.maxStepsPerFrame ?? 6;
  }

  get totalSimTime(): number {
    return this._totalSimTime;
  }

  get totalSteps(): number {
    return this._totalSteps;
  }

  /** Interpolation alpha in [0, 1) for smooth rendering between steps */
  get alpha(): number {
    return Math.min(1, Math.max(0, this.accumulator / this.stepSize));
  }

  advance(rawFrameDt: number, onStep: (dt: number) => void, speedScale = 1): number {
    const safeDt = Number.isFinite(rawFrameDt) ? Math.max(0, Math.min(this.maxFrameDt, rawFrameDt)) : 0;
    const scaled = safeDt * Math.max(0, speedScale);
    this.accumulator += scaled;

    let steps = 0;
    while (this.accumulator >= this.stepSize && steps < this.maxStepsPerFrame) {
      onStep(this.stepSize);
      this.accumulator -= this.stepSize;
      this._totalSimTime += this.stepSize;
      this._totalSteps++;
      steps++;
    }

    // Drop excess backlog if severely stalled to avoid spiral-of-death lag
    if (steps >= this.maxStepsPerFrame && this.accumulator > this.stepSize * 2) {
      this.accumulator = this.stepSize;
    }

    return steps;
  }

  reset(): void {
    this.accumulator = 0;
    this._totalSimTime = 0;
    this._totalSteps = 0;
  }
}
