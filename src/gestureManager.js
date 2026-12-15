// Turns per-frame classification into stable gesture events.
//
//   gestureStarted  a gesture became active (after its dwell time and cooldown)
//   gestureHeld     fired every frame while it stays active
//   gestureReleased it ended normally
//   gestureLost     the hand(s) disappeared while it was active
//
// Instant gestures (clap, swipes, approach, hands_together/apart) fire Started and Released in the same frame
// with `instant: true`.
//
// Event: { type, gesture, handId, hand, handB?, hands: [ids], pos, held, conf, instant?, t }
import { classifyHand, classifyPair, gesturePoint, palmCenter } from './gestures.js';
import { dist2, mid } from './util.js';

export const CFG = {
  activate: 0.65,       // confidence needed to start
  release: 0.4,         // active gesture ends when its own score stays below this...
  releaseDwell: 0.12,   // ...for this long (s)
  switchMargin: 0.2,    // a clearly better gesture takes over without waiting for the release dwell
  lossGrace: 0.25,      // hand may vanish this long before gestures are lost
  dwell: { default: 0.07, thumb_up: 0.12, thumb_down: 0.12, double_thumbs_up: 0.12, double_thumbs_down: 0.12, heart: 0.12, l_shape: 0.1, pinch: 0.04, cover: 0.15, fast_move: 0.05 },
  cooldown: { default: 0.1, clap: 0.7, swipe_left: 0.9, swipe_right: 0.9, approach: 1.2, hands_together: 1.0, hands_apart: 1.0, heart: 0.3 },
};

const dwellOf = (g) => CFG.dwell[g] ?? CFG.dwell.default;
const coolOf = (g) => CFG.cooldown[g] ?? CFG.cooldown.default;

class Machine {
  constructor() { this.active = null; this.cand = null; this.mismatch = null; this.cool = {}; }
}

export class GestureManager {
  constructor() {
    this.hands = new Map();   // id -> per-hand track
    this.pair = new Machine();
    this.pairKey = null;
    this.glob = { cool: {} };
    this.hist = { dp: [] };
    this.last = { classes: new Map(), pair: null };
  }

  reset() { this.hands.clear(); this.pair = new Machine(); this.hist.dp = []; }

  // hands: from HandPipeline.project(); size: {W,H}; now: seconds
  update(hands, now, size) {
    const ev = [];
    const minWH = Math.min(size.W, size.H);
    const byId = new Map(hands.map((h) => [h.id, h]));

    // ---- per-hand tracks ----
    for (const h of hands) {
      let tr = this.hands.get(h.id);
      if (!tr) {
        tr = { id: h.id, m: new Machine(), hist: [], hand: h, lastSeen: now, since: now, visible: null, fast: null, cover: null, cls: null };
        this.hands.set(h.id, tr);
        tr.visible = { gesture: 'hand_visible', since: now };
        ev.push(this.mk('gestureStarted', 'hand_visible', tr, h, now, 1));
      }
      tr.hand = h; tr.lastSeen = now;
      tr.hist.push({ t: now, x: h.img[0].x, y: h.img[0].y, S: h.S, speed: h.speed });
      while (tr.hist.length && now - tr.hist[0].t > 0.6) tr.hist.shift();

      const cls = classifyHand(h);
      tr.cls = cls;
      this.stepMachine(tr.m, cls, now, ev, (type, g, conf, since) => this.mk(type, g, tr, h, now, conf, since));

      // derived state gestures
      const open = tr.m.active && tr.m.active.g === 'open_palm';
      this.derived(tr, 'cover', open && h.S > 0.3 * minWH, open && h.S > 0.26 * minWH, 0.15, 0.15, now, ev, h);
      const fastOn = h.speed > 1.1 * minWH, fastKeep = h.speed > 0.6 * minWH;
      this.derived(tr, 'fast_move', fastOn, fastKeep, 0.05, 0.15, now, ev, h);

      if (tr.visible) ev.push(this.mk('gestureHeld', 'hand_visible', tr, h, now, 1, tr.visible.since));

      this.motion(tr, h, now, minWH, size, ev);
    }

    // ---- hands that vanished ----
    for (const [id, tr] of this.hands) {
      if (byId.has(id)) continue;
      if (now - tr.lastSeen < CFG.lossGrace) continue;
      this.loseAll(tr, now, ev);
      this.hands.delete(id);
    }

    // ---- two-hand gestures ----
    this.updatePair(hands, now, size, ev);
    return ev;
  }

  mk(type, gesture, tr, h, now, conf, since = now, extra = {}) {
    return { type, gesture, handId: tr ? tr.id : null, hand: h, hands: tr ? [tr.id] : [], pos: h ? gesturePoint(gesture, h) : { x: 0, y: 0 }, held: Math.max(0, now - since), conf, t: now, ...extra };
  }

  stepMachine(m, cls, now, ev, make) {
    const raw = cls.gesture !== 'none' && cls.confidence >= CFG.activate ? cls.gesture : null;
    // release the active gesture?
    if (m.active) {
      const own = cls.scores[m.active.g] ?? 0;
      if (own >= CFG.release) m.mismatch = null;
      else if (m.mismatch === null) m.mismatch = now;
      if (m.mismatch !== null && now - m.mismatch >= CFG.releaseDwell) {
        ev.push(make('gestureReleased', m.active.g, own, m.active.since));
        m.cool[m.active.g] = now + coolOf(m.active.g);
        m.active = null; m.mismatch = null;
      }
    }
    // candidate for a (new) gesture
    if (raw && (!m.active || raw !== m.active.g)) {
      if (!m.cand || m.cand.g !== raw) m.cand = { g: raw, since: now };
      const okDwell = now - m.cand.since >= dwellOf(raw);
      const better = !m.active || cls.confidence >= (cls.scores[m.active.g] ?? 0) + CFG.switchMargin;
      if (okDwell && better && now >= (m.cool[raw] ?? 0)) {
        if (m.active) {
          ev.push(make('gestureReleased', m.active.g, cls.scores[m.active.g] ?? 0, m.active.since));
          m.cool[m.active.g] = now + coolOf(m.active.g);
        }
        m.active = { g: raw, since: now };
        m.mismatch = null; m.cand = null;
        ev.push(make('gestureStarted', raw, cls.confidence, now));
      }
    } else if (!raw || (m.active && raw === m.active.g)) {
      m.cand = null;
    }
    if (m.active) ev.push(make('gestureHeld', m.active.g, cls.scores[m.active.g] ?? 0, m.active.since));
  }

  // on/off state gesture with separate dwell times and hysteresis (cover, fast_move)
  derived(tr, name, on, keep, dwellOn, dwellOff, now, ev, h) {
    const s = tr[name === 'cover' ? 'cover' : 'fast'];
    const set = (v) => { if (name === 'cover') tr.cover = v; else tr.fast = v; };
    if (!s) {
      if (on) {
        const c = tr['c_' + name];
        if (!c) tr['c_' + name] = now;
        if (now - (tr['c_' + name] ?? now) >= dwellOn && now >= (this.glob.cool[name + tr.id] ?? 0)) {
          set({ since: now, off: null }); tr['c_' + name] = null;
          ev.push(this.mk('gestureStarted', name, tr, h, now, 1));
        }
      } else tr['c_' + name] = null;
      return;
    }
    if (keep) s.off = null; else if (s.off === null) s.off = now;
    if (s.off !== null && now - s.off >= dwellOff) {
      ev.push(this.mk('gestureReleased', name, tr, h, now, 0, s.since));
      this.glob.cool[name + tr.id] = now + 0.2;
      set(null);
    } else {
      ev.push(this.mk('gestureHeld', name, tr, h, now, 1, s.since));
    }
  }

  instant(name, tr, h, now, ev, extra = {}, pos) {
    const key = name;
    if (now < (this.glob.cool[key] ?? 0)) return false;
    this.glob.cool[key] = now + coolOf(name);
    const a = this.mk('gestureStarted', name, tr, h, now, 1, now, { instant: true, ...extra });
    if (pos) a.pos = pos;
    ev.push(a, { ...a, type: 'gestureReleased' });
    return true;
  }

  motion(tr, h, now, minWH, size, ev) {
    const hist = tr.hist;
    if (hist.length < 3) return;
    const old = hist.find((p) => now - p.t <= 0.3) || hist[0];
    // swipe: fast mostly-horizontal travel of an open palm
    const dx = h.img[0].x - old.x, dy = h.img[0].y - old.y;
    const open = tr.m.active && tr.m.active.g === 'open_palm';
    if (open && Math.abs(dx) > 0.3 * size.W && Math.abs(dx) > 2.2 * Math.abs(dy) && now - old.t > 0.08) {
      const name = dx < 0 ? 'swipe_left' : 'swipe_right';
      if (this.instant(name, tr, h, now, ev, { delta: dx })) this.glob.cool[dx < 0 ? 'swipe_right' : 'swipe_left'] = now + 0.9;
    }
    // approach: hand rapidly grows in the image
    if (old.S > 0 && h.S / old.S > 1.35 && h.S > 0.14 * minWH && now - old.t > 0.08) {
      this.instant('approach', tr, h, now, ev, { growth: h.S / old.S });
    }
  }

  updatePair(hands, now, size, ev) {
    const pm = this.pair;
    const mkPair = (type, g, conf, since, a, b, extra = {}) => ({
      type, gesture: g, handId: 'both', hand: a, handB: b, hands: [a?.id, b?.id].filter((v) => v != null),
      pos: a && b ? pairPoint(g, a, b) : { x: size.W / 2, y: size.H / 2 }, held: Math.max(0, now - since), conf, t: now, ...extra,
    });
    if (hands.length < 2) {
      this.hist.dp = [];
      if (pm.active) {
        if (!pm.lostAt) pm.lostAt = now;
        if (now - pm.lostAt >= 0.1) {
          ev.push(mkPair('gestureLost', pm.active.g, 0, pm.active.since, this.lastA, this.lastB));
          pm.active = null; pm.lostAt = null;
        } else ev.push(mkPair('gestureHeld', pm.active.g, 0.5, pm.active.since, this.lastA, this.lastB));
      }
      pm.cand = null;
      return;
    }
    pm.lostAt = null;
    const [a, b] = hands[0].img[0].x <= hands[1].img[0].x ? [hands[0], hands[1]] : [hands[1], hands[0]];
    this.lastA = a; this.lastB = b;
    const ca = this.hands.get(a.id)?.cls, cb = this.hands.get(b.id)?.cls;
    if (!ca || !cb) return;
    const cls = classifyPair(a, b, ca, cb);
    this.stepMachine(pm, cls, now, ev, (type, g, conf, since) => mkPair(type, g, conf, since, a, b));

    // two-hand motion: clap, together/apart
    const S = (a.S + b.S) / 2;
    const dp = dist2(palmCenter(a), palmCenter(b)) / S;
    const h = this.hist.dp;
    h.push({ t: now, dp });
    while (h.length && now - h[0].t > 0.5) h.shift();
    const recent = h.filter((p) => now - p.t <= 0.22);
    const maxRecent = Math.max(...recent.map((p) => p.dp));
    const palmsOpen = Math.min(ca.scores.open_palm, cb.scores.open_palm) >= 0.5;
    const trA = this.hands.get(a.id);
    const point = mid(palmCenter(a), palmCenter(b));
    if (palmsOpen && dp < 1.3 && maxRecent - dp > 1.2) {
      this.instant('clap', trA, a, now, ev, { handB: b, hands: [a.id, b.id], handId: 'both' }, point);
    } else {
      const old = h.find((p) => now - p.t <= 0.35) || h[0];
      const delta = dp - old.dp;
      if (now - old.t > 0.1 && Math.abs(delta) > 1.6) {
        this.instant(delta < 0 ? 'hands_together' : 'hands_apart', trA, a, now, ev, { handB: b, hands: [a.id, b.id], handId: 'both', delta }, point);
      }
    }
  }

  loseAll(tr, now, ev) {
    const lost = (g, since, conf = 0) => ev.push(this.mk('gestureLost', g, tr, tr.hand, now, conf, since));
    if (tr.m.active) lost(tr.m.active.g, tr.m.active.since);
    if (tr.cover) lost('cover', tr.cover.since);
    if (tr.fast) lost('fast_move', tr.fast.since);
    if (tr.visible) lost('hand_visible', tr.visible.since, 1);
  }
}

function pairPoint(g, a, b) {
  if (g === 'heart') return mid(mid(a.img[4], b.img[4]), mid(a.img[8], b.img[8]));
  if (g === 'double_pinch') return mid(mid(a.img[4], a.img[8]), mid(b.img[4], b.img[8]));
  return mid(palmCenter(a), palmCenter(b));
}
