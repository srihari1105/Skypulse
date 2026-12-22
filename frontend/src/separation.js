// A trace is a sequence of constant-velocity intervals in simulation seconds.
const EPS = 1e-7;
export const SEPARATION = 30;

function position(segment, time) {
  const { from, to, start, end } = segment;
  const fraction = end > start ? (time - start) / (end - start) : 0;
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

export function tracesConflict(first, second) {
  let i = 0;
  let j = 0;
  while (i < first.length && j < second.length) {
    const a = first[i];
    const b = second[j];
    const start = Math.max(a.start, b.start);
    const end = Math.min(a.end, b.end);
    if (start <= end) {
      const a0 = position(a, start), b0 = position(b, start);
      const a1 = position(a, end), b1 = position(b, end);
      const x = a0.x - b0.x, y = a0.y - b0.y;
      const vx = a1.x - b1.x - x, vy = a1.y - b1.y - y;
      const speedSquared = vx * vx + vy * vy;
      const fraction = speedSquared ? Math.max(0, Math.min(1, -(x * vx + y * vy) / speedSquared)) : 0;
      if (Math.hypot(x + fraction * vx, y + fraction * vy) < SEPARATION - EPS) return true;
    }
    if (a.end <= b.end) i++;
    else j++;
  }
  return false;
}

function atDelay(trace, delay, airborne) {
  if (!delay) return trace;
  const shifted = trace.map(({ start, end, ...segment }) => ({
    ...segment, start: start + delay, end: end + delay,
  }));
  if (airborne) {
    const { from } = trace[0];
    shifted.unshift({ from, to: from, start: 0, end: delay });
  }
  return shifted;
}

function schedule(routes) {
  const reserved = [];
  const conflicts = new Set();
  for (const route of routes) {
    const delays = [
      ...Array.from({ length: 61 }, (_, seconds) => seconds),
      ...reserved.map(({ trace }) => Math.ceil(trace.at(-1).end + 1)),
    ];
    let slot;
    for (const delay of [...new Set(delays)].sort((a, b) => a - b)) {
      if (delay > route.maxDelay + EPS) break;
      const trace = atDelay(route.trace, delay, route.airborne);
      const blockers = reserved.filter((other) => tracesConflict(trace, other.trace));
      for (const blocker of blockers) conflicts.add([route.id, blocker.id].sort().join(" / "));
      if (!blockers.length) {
        slot = { id: route.id, delay, trace };
        break;
      }
    }
    if (!slot) return { slots: null, conflicts: [...conflicts], blockedDrone: route.id };
    reserved.push(slot);
  }
  return { slots: reserved, conflicts: [...conflicts] };
}

export function reserveRoutes(routes) {
  const order = [...routes].sort((a, b) => a.maxDelay - b.maxDelay);
  const result = schedule(order);
  return result.slots ? result : schedule(order.reverse());
}
