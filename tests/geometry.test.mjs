import {test} from "node:test";
import assert from "node:assert/strict";
import {estimate} from "../static/geometry.mjs";
function points(height,forehead,jaw){
  const p=Array.from({length:478},()=>({x:.5,y:.5}));
  for(const [id,x,y] of [
    [234,.25,.5],[454,.75,.5],[1,.5,.5],[10,.5,.5-height/4],[152,.5,.5+height/4],
    [54,.5-forehead/4,.35],[284,.5+forehead/4,.35],[172,.5-jaw/4,.7],[397,.5+jaw/4,.7]
  ])p[id]={x,y};
  return p;
}
for(const [shape,h,f,j] of [
  ["oval",1.4,.9,.76],["round",1.2,.8,.73],["square",1.2,.9,.85],
  ["oblong",1.65,.9,.7],["heart",1.4,.91,.66],["diamond",1.4,.75,.65]
])test(shape,()=>assert.equal(estimate(points(h,f,j),500,500).shape,shape));
test("rejects turned face",()=>{
  const p=points(1.4,.9,.76);p[1].x=.67;
  assert.throws(()=>estimate(p,500,500),/straight on/);
});
test("rejects incomplete landmark geometry",()=>assert.throws(()=>estimate([],500,500)));
