// Verified play-alongs: the lick loops, every pass is scored from the mic, and the
// step is only passed after enough *clean* passes – the player has to actually play
// it, no "I played it" button. Each loop is another chance; there is no limit.
// Pure logic (no DOM, no audio) so it can be unit-tested.

/** Score a pass needs, per level. */
export const PASS_SCORE = { entry: 60, beginner: 65, intermediate: 70, advanced: 75 };

/** Without frame info: a pass with fewer matched notes than this counts as "can't hear you". */
const MIN_HEARD = 0.25;

export class TakeTracker {
  /**
   * @param {{ level, passesNeeded = 2, goal }} opts
   */
  constructor({ level = 'beginner', passesNeeded = 2, goal = null } = {}) {
    this.goal = goal ?? PASS_SCORE[level] ?? 65;
    this.passesNeeded = passesNeeded;
    this.attempts = []; // { score, passed, tempo, silent }
  }

  get passes() {
    return this.attempts.filter((a) => a.passed).length;
  }

  get done() {
    return this.passes >= this.passesNeeded;
  }

  /** Failed (not silent) attempts since the last pass – used to offer help. */
  get recentFails() {
    let n = 0;
    for (let i = this.attempts.length - 1; i >= 0 && !this.attempts[i].passed; i--) if (!this.attempts[i].silent) n++;
    return n;
  }

  /**
   * Record one scored pass (result of scoring.scoreTake).
   * tempo: played tempo / target tempo (1 = full speed).
   * soundHeard: whether the mic picked up any pitched sound during the pass. Wrong
   * notes are a fail (✖), silence is "can't hear you" (🔇) – neither one passes.
   */
  add(result, tempo = 1, soundHeard = null) {
    const matched = result.judged ? (result.hits + result.late) / result.judged : 0;
    const silent = soundHeard == null ? !result.judged || matched < MIN_HEARD : !soundHeard;
    const passed = !silent && result.score >= this.goal && !this.done;
    const a = { score: result.score, passed, tempo, silent };
    this.attempts.push(a);
    return a;
  }

  /** Best passing score (or null). */
  get best() {
    const ok = this.attempts.filter((a) => a.passed);
    return ok.length ? ok.reduce((b, a) => (a.score > b.score ? a : b)) : null;
  }

  /**
   * Stars for the step: 3 = well above the goal at full tempo, 2 = comfortably
   * above (or slowed down), 1 = just passed. 0 while not passed.
   */
  stars() {
    if (!this.done) return 0;
    const ok = this.attempts.filter((a) => a.passed);
    const avg = ok.reduce((s, a) => s + a.score, 0) / ok.length;
    const fullSpeed = ok.every((a) => a.tempo >= 0.999);
    let s = avg >= Math.max(88, this.goal + 18) ? 3 : avg >= this.goal + 8 ? 2 : 1;
    if (!fullSpeed) s = Math.min(s, 2);
    return s;
  }
}
