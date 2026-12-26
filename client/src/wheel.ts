// The mouse wheel as steps through a list: one step per notch. A trackpad
// sends a stream of small movements instead: the first one steps at once, and
// after that it takes a real swipe for each further step.

const STREAM_MS = 180; // a pause this long starts a new swipe
const SWIPE = 120; // pixels per step in the middle of one

export type WheelLike = { deltaY: number; deltaMode: number; timeStamp: number; wheelDeltaY?: number };

export class WheelSteps {
  private last = -Infinity;
  private far = 0;

  // -1, 0 or 1 (1: toward you, the next one).
  step(e: WheelLike): number {
    const way = Math.sign(e.deltaY);
    if (!way) return 0;
    // (Wheels count in notches of 120, however big the page is zoomed.)
    if (e.deltaMode !== 0 || (e.wheelDeltaY && e.wheelDeltaY % 120 === 0)) return way;
    const fresh = e.timeStamp - this.last > STREAM_MS || Math.sign(this.far) === -way;
    this.last = e.timeStamp;
    if (fresh) {
      this.far = way * 0.001; // (remembers which way)
      return way;
    }
    this.far += e.deltaY;
    if (Math.abs(this.far) < SWIPE) return 0;
    this.far = way * 0.001;
    return way;
  }
}
