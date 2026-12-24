// Works out when a player was really where they say they are.
//
// Moves leave a player's computer every 50 ms, but the network delivers them
// unevenly: 30 ms apart, then 80. Stamped with their arrival time, that
// unevenness is what everyone else would see, as a wobble in the player's
// speed. So each move also says what the player's own clock read (ct). The
// quickest messages show how far the two clocks are apart; the same gap then
// dates the slower ones.
//
// The player's clock is only believed this far: a move is never dated later
// than it arrived, nor more than MAX_LATE_MS earlier.

const MAX_LATE_MS = 120;
const FORGET = 0.02; // the gap grows this much per message if none is as quick

export class MoveTimer {
  private gap: number | null = null; // server clock - player's clock, for a quick message
  private last = 0;

  // When was the player there? now: when the message arrived.
  at(ct: number | undefined, now: number): number {
    let when = now;
    if (ct !== undefined) {
      const sample = now - ct;
      // A clock that jumped (their computer slept): start over.
      if (this.gap === null || Math.abs(sample - this.gap) > 2000 || sample < this.gap) this.gap = sample;
      else this.gap += (sample - this.gap) * FORGET;
      when = Math.max(now - MAX_LATE_MS, Math.min(now, ct + this.gap));
    }
    // (Always moving forward.)
    this.last = when <= this.last && this.last <= now ? Math.min(now, this.last + 1) : when;
    return Math.round(this.last);
  }

  // The server moved them itself (a teleport), just now.
  moved(now: number): number {
    this.last = now;
    return now;
  }
}
