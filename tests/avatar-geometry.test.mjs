import test from "node:test";
import assert from "node:assert/strict";
import {HEADS,CUTS,headPoint,hairPoint,sampledSurface,best3DStyle} from "../static/avatar-geometry.mjs";

test("six face shapes use different cheek, jaw and height proportions",()=>{
  const shapePoints=Object.keys(HEADS).map(s=>[-.6,0,.48,1.1].map(y=>headPoint(s,y,1.2)));
  assert.equal(new Set(shapePoints.map(JSON.stringify)).size,6);
  assert.ok(headPoint("round",0,Math.PI/2)[0]>headPoint("oblong",0,Math.PI/2)[0]);
  assert.ok(headPoint("oblong",1.3,0)[1]>headPoint("round",1.3,0)[1]);
});
test("the six haircut meshes have distinct silhouettes and usable triangles",()=>{
  const models=Object.keys(CUTS).map(c=>sampledSurface((u,a)=>hairPoint("oval",c,u,a),7,13));
  assert.equal(new Set(models.map(m=>JSON.stringify(m.positions))).size,6);
  for(const model of models){
    assert.equal(model.indices.length,7*13*6);
    assert.ok(model.positions.every(Number.isFinite));
    assert.ok(Math.max(...model.indices)<model.positions.length/3);
  }
});
test("quiff adds more top height than crew cut",()=>{
  assert.ok(hairPoint("oval","textured-quiff",.8,.19)[1]>hairPoint("oval","crew-cut",.8,.19)[1]+.15);
});
test("choose the highest ranked hairstyle with an actual model, not an unsupported recommendation",()=>{
  const unsupported={slug:"long-waves",spin:false}, crew={slug:"crew-cut",spin:true}, quiff={slug:"textured-quiff",spin:true};
  assert.equal(best3DStyle([crew,quiff],[unsupported,quiff,crew]),quiff);
  assert.equal(best3DStyle([crew,quiff],[unsupported]),crew);
});
