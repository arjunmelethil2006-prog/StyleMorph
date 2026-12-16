import test from "node:test";
import assert from "node:assert/strict";
import {buildPatchMask,faceGuard,NoHairPatch,repairHue} from "../static/selfie-hair.mjs";

test("guard protects the brow line even if the selfie tilts",()=>{
 const p=[];
 p[10]={x:.5,y:.25};p[33]={x:.35,y:.42};p[263]={x:.65,y:.45};
 const [a,b]=faceGuard(p,512,512);
 assert.ok(a<b&&a<.42&&b<.45);
 assert.equal(faceGuard([{}],512,512),null);
});
test("cleanup cannot include marked face or pixels below the guard",()=>{
 const w=32,h=32,labels=new Uint8Array(w*h);
 for(let y=3;y<19;y++)for(let x=8;x<24;x++)labels[y*w+x]=1;
 labels[8*w+12]=3;
 labels[2*w+1]=1;
 const patch=buildPatchMask(labels,w,h,{x:.5,y:.37,width:.45},[.40,.48]);
 assert.equal(patch[8*w+12],0);
 assert.equal(patch[2*w+1],0);
 assert.equal(patch[18*w+16],0);
 assert.equal(patch[7*w+15],1);
 assert.throws(()=>buildPatchMask(new Uint8Array(w*h),w,h,{x:.5,y:.3,width:.5},[.4,.4]),NoHairPatch);
});
test("repair writes an alpha patch only around confidently marked hair",()=>{
 const w=32,h=32,labels=new Uint8Array(w*h),mask=new Uint8Array(w*h),rgba=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)rgba.set([200,145,99,255],i*4);
 for(let y=3;y<10;y++)for(let x=7;x<21;x++){labels[y*w+x]=1;mask[y*w+x]=1;rgba.set([12,11,10,255],(y*w+x)*4);}
 const out=repairHue(rgba,labels,mask,w,h);
 assert.deepEqual([...out.slice((8*w+10)*4,(8*w+10)*4+4)],[200,145,99,255]);
 assert.deepEqual([...out.slice((24*w+10)*4,(24*w+10)*4+4)],[200,145,99,0]);
});
