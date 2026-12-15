import test from "node:test";
import assert from "node:assert/strict";
import {fitPoint,strokePoints,freshFit} from "../static/multi-angle.mjs";
import {ASSETS} from "../static/multi-assets.mjs";
test("all six cuts have six distinct angle cutouts",()=>{
  assert.equal(Object.keys(ASSETS).length,6);
  for(const views of Object.values(ASSETS)){
    assert.deepEqual(Object.values(views).map(v=>v.frame),[0,1,2,3,4,5]);
    for(const v of Object.values(views))assert.ok(v.width>30&&v.x>0&&v.y>0);
  }
});
test("pointer positions map to the local canvas and clamp off-frame",()=>{
  const bounds={left:10,top:20,width:320,height:320};
  assert.deepEqual(fitPoint(170,180,bounds),[320,320]);
  assert.deepEqual(fitPoint(-20,500,bounds),[0,639]);
});
test("cleanup stroke interpolates between events without skipping pixels",()=>{
  assert.deepEqual(strokePoints([0,0],[12,0],4),[[4,0],[8,0],[12,0]]);
  assert.equal(strokePoints([0,0],[800,0],1).length,100);
});

test("the default fit places the neckline lower than the front hairline",()=>{
  assert.ok(freshFit("back").y-freshFit("front").y>.1);
  assert.notEqual(freshFit("left-front").x,freshFit("right-front").x);
});
