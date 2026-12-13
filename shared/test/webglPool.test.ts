import { test } from "node:test";
import assert from "node:assert/strict";
import { WebglPool, type WebglOwner } from "../src/lib/webglPool.ts";

function makeOwner(id: string, ok = true): WebglOwner & { attached: boolean; attaches: number; detaches: number } {
  return {
    id,
    attached: false,
    attaches: 0,
    detaches: 0,
    attachWebgl() {
      if (!ok) return false;
      this.attached = true;
      this.attaches++;
      return true;
    },
    detachWebgl() {
      this.attached = false;
      this.detaches++;
    },
  };
}

test("WebglPool evicts the least-recently-used owner when full", () => {
  const pool = new WebglPool(2);
  const a = makeOwner("a");
  const b = makeOwner("b");
  const c = makeOwner("c");
  assert.equal(pool.acquire(a), true);
  assert.equal(pool.acquire(b), true);
  assert.equal(pool.size, 2);
  // Touch `a` so `b` becomes least-recently-used.
  assert.equal(pool.acquire(a), true);
  assert.equal(a.attaches, 1);
  assert.equal(pool.acquire(c), true);
  assert.equal(b.attached, false);
  assert.equal(b.detaches, 1);
  assert.equal(a.attached, true);
  assert.equal(c.attached, true);
  pool.release("a");
  assert.equal(a.attached, false);
  assert.equal(pool.size, 1);
});

test("WebglPool does not count failed WebGL attaches", () => {
  const pool = new WebglPool(2);
  const broken = makeOwner("broken", false);
  assert.equal(pool.acquire(broken), false);
  assert.equal(pool.size, 0);
});
