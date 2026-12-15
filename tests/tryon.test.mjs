import test from "node:test";
import assert from "node:assert/strict";
import {selfiePlacement} from "../static/tryon.mjs";
test("selfie placement anchors hair at the detected forehead",()=>{
  const p=[];
  p[54]={x:.31,y:.32};p[284]={x:.67,y:.32};p[10]={x:.49,y:.30};
  const fit=selfiePlacement(p,800,1000);
  assert.equal(fit.x,.49);assert.equal(fit.y,.30);assert.equal(fit.tilt,0);
  assert.ok(Math.abs(fit.width-.4176)<.001);
});
test("invalid or off-frame landmarks leave manual placement available",()=>{
  const p=[];
  p[54]={x:.49,y:.34};p[284]={x:.51,y:.35};p[10]={x:.5,y:.28};
  assert.equal(selfiePlacement(p,800,1000),null);
  assert.equal(selfiePlacement(undefined,800,1000),null);
});
