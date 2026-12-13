// Collision and geometry helpers shared by every actor.

import { aabb, clamp, sign } from './core.js';

export function moveEntity(e, dt, room, extraSolids = null) {
  const solids = extraSolids ? room.solids.concat(extraSolids) : room.solids;
  let grounded = false;
  let wall = 0;
  let ceiling = false;

  e.x += e.vx * dt;
  let box = { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
  for (const r of solids) {
    if (r.kind === 'ledge') continue;
    if (!aabb(box, r)) continue;
    if (e.vx > 0) e.x = r.x - e.w / 2 - 0.01;
    else if (e.vx < 0) e.x = r.x + r.w + e.w / 2 + 0.01;
    else {
      const pushLeft = e.x < r.x + r.w / 2;
      e.x = pushLeft ? r.x - e.w / 2 - 0.01 : r.x + r.w + e.w / 2 + 0.01;
    }
    box.x = e.x - e.w / 2;
    wall = sign(e.vx) || (e.x < r.x ? 1 : -1);
    e.vx = 0;
  }

  const prevBottom = e.y;
  e.y += e.vy * dt;
  box = { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
  for (const r of solids) {
    if (!aabb(box, r)) continue;
    if (r.kind === 'ledge') {
      if (e.vy < 0) continue;
      if (prevBottom > r.y + 8) continue;
    }
    if (e.vy > 0) {
      e.y = r.y - 0.01;
      grounded = true;
    } else if (e.vy < 0) {
      e.y = r.y + r.h + e.h;
      ceiling = true;
    }
    e.vy = 0;
    box.y = e.y - e.h;
  }
  return { grounded, wall, ceiling };
}

export function groundCheck(e, room, extraSolids = null) {
  const solids = extraSolids ? room.solids.concat(extraSolids) : room.solids;
  const probe = { x: e.x - e.w / 2 + 3, y: e.y + 1, w: e.w - 6, h: 4 };
  for (const r of solids) {
    if (!aabb(probe, r)) continue;
    if (r.kind === 'ledge' && probe.y > r.y + 6) continue;
    return true;
  }
  return false;
}

export function hazardOverlap(box, room) {
  for (const hz of room.hazards || []) {
    if (aabb(box, hz)) return hz;
  }
  return null;
}

export function boxOf(e) {
  return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
}

export function clampToRoom(e, room) {
  e.x = clamp(e.x, room.solids[0] ? 24 : 24, room.w - 24);
}

// Line of sight on a coarse grid, used by casters so they do not shoot through rock.
export function hasLineOfSight(x0, y0, x1, y1, room, steps = 12) {
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (const r of room.solids) {
      if (r.kind === 'ledge') continue;
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return false;
    }
  }
  return true;
}
