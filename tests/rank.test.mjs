import {test} from "node:test";
import assert from "node:assert/strict";
import {rankStyles} from "../static/rank.mjs";
const styles=[{slug:"quiff"},{slug:"curly"}];
const rules={quiff:{shapes:["oval"],textures:["wavy"],lengths:["medium"],upkeep:"medium"},
  curly:{shapes:["square"],textures:["coily"],lengths:["short"],upkeep:"low"}};
test("no choices requests a preference instead of silently returning an unranked list",()=>{
 assert.equal(rankStyles(styles,rules,{shape:"unsure",texture:"unsure",length:"any",upkeep:"any"}),null);
});
test("texture alone ranks without a photo or API call",()=>{
 const r=rankStyles(styles,rules,{shape:"unsure",texture:"coily",length:"any",upkeep:"any"});
 assert.deepEqual(r.map(x=>[x.slug,x.fit]),[["curly",100],["quiff",0]]);
});
test("takes all four input weights into account",()=>{
 const r=rankStyles(styles,rules,{shape:"oval",texture:"wavy",length:"short",upkeep:"low"});
 assert.deepEqual(r.map(x=>[x.slug,x.fit]),[["quiff",70],["curly",30]]);
});
