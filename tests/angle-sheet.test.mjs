import test from "node:test";
import assert from "node:assert/strict";
import {cropFor} from "../static/angle-sheet.mjs";

test("each reference tile maps to the correct distinct sprite crop", () => {
  const order = [0, 1, 5, 4, 3];
  assert.deepEqual(order.map(i=>cropFor(i, 1536, 1024)), [
    [0,0,512,512], [512,0,512,512], [1024,512,512,512], [512,512,512,512], [0,512,512,512],
  ]);
});
test("malformed image sizes and frame indices are rejected", () => {
  for (const args of [[6,1536,1024],[-1,1536,1024],[2,1535,1024],[2,1536,1023],[1,0,0]]) {
    assert.throws(()=>cropFor(...args));
  }
});
