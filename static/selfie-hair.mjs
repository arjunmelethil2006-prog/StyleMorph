// On-device portrait segmentation. Only the public model and runtime are fetched.
const VISION="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const MODEL="https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";
const HAIR=1, BG=0, FACE=3, SIDE=256;
let segmenter;
const canvas=(width,height)=>Object.assign(document.createElement("canvas"),{width,height});
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export class NoHairPatch extends Error {}

async function model(){
  if(!segmenter)segmenter=(async()=>{
    const {FilesetResolver,ImageSegmenter}=await import(VISION+"/vision_bundle.mjs");
    const files=await FilesetResolver.forVisionTasks(VISION+"/wasm");
    return ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate:"CPU"},
      runningMode:"IMAGE",outputCategoryMask:true,outputConfidenceMasks:false});
  })().catch(e=>{segmenter=null;throw e;});
  return segmenter;
}

// Keep the brows, eyes, nose, mouth and lower face identical to the photo.
export function faceGuard(points,w,h) {
  const l=points?.[33],r=points?.[263],top=points?.[10];
  if(![l,r,top].every(finite)||w<=0||h<=0)return null;
  const [a,b]=l.x<r.x?[l,r]:[r,l];
  const dx=(b.x-a.x)*w;
  if(dx<.06*w)return null;
  const rise=clamp(.19*dx,.014*h,.10*h), slope=clamp((b.y-a.y)*h/dx,-.4,.4);
  const intercept=clamp(a.y*h-slope*a.x*w-rise, .04*h,.88*h);
  return [clamp(intercept/h,.02,.94), clamp((intercept+slope*w)/h,.02,.94)];
}

export function featherGuard(ctx,w,h,guard,px){
  const y=guard[0]*h, slope=(guard[1]-guard[0])*h/w;
  const norm=Math.hypot(slope,1);
  const fade=ctx.createLinearGradient(0,y,px*slope/norm,y-px/norm);
  fade.addColorStop(0,"rgba(0,0,0,0)");fade.addColorStop(1,"rgba(0,0,0,1)");
  ctx.save();ctx.globalCompositeOperation="destination-in";
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);ctx.restore();
}

function neighbors(p,w,h,visit){
  if(p%w)visit(p-1);
  if(p%w<w-1)visit(p+1);
  if(p>=w)visit(p-w);
  if(p<(h-1)*w)visit(p+w);
}

export function buildPatchMask(labels,w,h,fit,guard,aspect=1) {
  if(labels.length!==w*h||!fit||!guard)throw new NoHairPatch();
  const isCandidate=i=>{
    const x=(i%w+.5)/w,y=(Math.floor(i/w)+.5)/h;
    const line=guard[0]+(guard[1]-guard[0])*x;
    const rx=fit.width*.97, ry=fit.width*aspect*.98;
    return labels[i]===HAIR&& y<=line && Math.abs(x-fit.x)<rx&&y>=fit.y-ry&&y<fit.y+ry*.38;
  };
  // Choose only hair near this aligned head; discard logos or unrelated hair masks.
  const seen=new Uint8Array(w*h);
  let best=[];
  for(let p=0;p<seen.length;p++){
    if(seen[p]||!isCandidate(p))continue;
    const group=[p];seen[p]=1;
    for(let k=0;k<group.length;k++)neighbors(group[k],w,h,n=>{
      if(!seen[n]&&isCandidate(n)){seen[n]=1;group.push(n);}
    });
    if(group.length>best.length)best=group;
  }
  if(best.length<Math.max(16,w*h*.002)||best.length>w*h*.30)throw new NoHairPatch();
  const mask=new Uint8Array(w*h);
  for(const i of best)mask[i]=1;
  return mask;
}

export function repairHue(original,labels,mask,w,h) {
  const n=w*h, values=new Uint8ClampedArray(original);
  const order=new Int32Array(n), distance=new Uint16Array(n);distance.fill(65535);
  let end=0, seeds=0;
  for(let p=0;p<n;p++){
    if(mask[p]||(labels[p]!==BG&&labels[p]!==FACE))continue;
    let edge=false;neighbors(p,w,h,j=>{if(mask[j])edge=true;});
    if(edge){order[end++]=p;distance[p]=0;seeds++;}
  }
  if(!seeds)throw new NoHairPatch();
  for(let i=0;i<end;i++){
    const from=order[i];neighbors(from,w,h,to=>{
      if(!mask[to]||distance[to]!==65535||distance[from]>=19)return;
      distance[to]=distance[from]+1;order[end++]=to;
      const a=from*4,b=to*4;
      values[b]=values[a];values[b+1]=values[a+1];values[b+2]=values[a+2];
    });
  }
  const next=new Uint8ClampedArray(values);
  for(let k=0;k<6;k++){
    for(let i=seeds;i<end;i++){
      const p=order[i],a=p*4;
      let r=values[a]*2,g=values[a+1]*2,b=values[a+2]*2,c=2;
      neighbors(p,w,h,to=>{
        if(distance[to]===65535)return;
        const v=to*4;r+=values[v];g+=values[v+1];b+=values[v+2];c++;
      });
      next[a]=r/c;next[a+1]=g/c;next[a+2]=b/c;
    }
    values.set(next);
  }
  // Leave large/unsampled regions alone instead of painting a fake scalp or backdrop.
  for(let p=0;p<n;p++)values[p*4+3]=mask[p]&&distance[p]<19
    ?Math.round(255*Math.min(1,(19-distance[p])/4)):0;
  return values;
}

export async function computeHairPatch(photo,fit,guard,w,h) {
  const scan=canvas(SIDE,SIDE);
  scan.getContext("2d").drawImage(photo,0,0,SIDE,SIDE);
  const service=await model();
  let labels,width,height;
  service.segment(scan,result=>{
    const m=result.categoryMask;
    if(m){labels=new Uint8Array(m.getAsUint8Array());width=m.width;height=m.height;}
  });
  if(!labels||!width||!height)throw new NoHairPatch();
  const mask=buildPatchMask(labels,width,height,fit,guard,w/h);
  const patch=canvas(width,height),ctx=patch.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(photo,0,0,width,height);
  const image=ctx.getImageData(0,0,width,height);
  const rgba=repairHue(image.data,labels,mask,width,height);
  ctx.putImageData(new ImageData(rgba,width,height),0,0);
  return patch;
}
