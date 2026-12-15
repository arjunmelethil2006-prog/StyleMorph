import test from "node:test";
import assert from "node:assert/strict";
import {wrapAngle} from "../static/spin.mjs";
test("360° controls rotate in six 60° steps and wrap in either direction", ()=>{
  assert.deepEqual(Array.from({length:6},(_,i)=>wrapAngle(i)),[0,1,2,3,4,5]);
  assert.equal(wrapAngle(6),0);
  assert.equal(wrapAngle(-1),5);
  assert.equal(wrapAngle(14),2);
  assert.equal(wrapAngle(-14),4);
});
