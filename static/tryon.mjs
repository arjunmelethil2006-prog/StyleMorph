import {CUTS} from "./try-fit.mjs?v=7";
// The selfie stays in this tab. Only pre-made hairstyle assets are fetched.
const DEFAULT = {x:.5,y:.28,width:.34,tilt:0,blend:.96};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function selfiePlacement(points,w,h) {
  const left=points?.[54], right=points?.[284], top=points?.[10];
  if (![left,right,top].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)) || !w || !h) return null;
  const width=Math.abs(right.x-left.x);
  if(width<.055||width>1)return null;
  return {x:clamp(top.x,.06,.94),y:clamp(top.y,.04,.88),width:clamp(width*.92,.1,1.2),blend:DEFAULT.blend,
    tilt:clamp(Math.atan2((right.y-left.y)*h,Math.abs(right.x-left.x)*w)*180/Math.PI,-25,25)};
}

const luma=(r,g,b)=> .2126*r+.7152*g+.0722*b;

export function lightOffset(source,target) {
  if (!target || !source) return [0,0,0];
  return source.map((v,i)=>Math.round(clamp((target[i]-v)*.57,-19,27)));
}

function sampleHair(image,fit) {
  if(!image)return null;
  const {data,width:w,height:h}=image;
  const x0=Math.max(0,Math.floor((fit.x-fit.width*.28)*w));
  const x1=Math.min(w,Math.ceil((fit.x+fit.width*.28)*w));
  const y0=Math.max(0,Math.floor(fit.y*h-fit.width*w*.43));
  const y1=Math.min(h,Math.ceil(fit.y*h-fit.width*w*.08));
  const samples=[];
  for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){
    const i=(y*w+x)*4, r=data[i],g=data[i+1],b=data[i+2],v=luma(r,g,b);
    if(data[i+3]>230&&v>8&&v<145)samples.push([r,g,b,v]);
  }
  if(samples.length<18)return null;
  samples.sort((a,b)=>a[3]-b[3]);
  return samples[Math.floor(samples.length*.35)].slice(0,3);
}

export function connectTryOn(dialog, detectFace) {
  const q=s=>dialog.querySelector(s), canvas=q("#try-canvas"), ctx=canvas.getContext("2d");
  const status=q("#try-status"), tools=q("#try-tools"), input=q("#try-photo");
  const fields=[...tools.querySelectorAll("input[type=range]")], images=new Map();
  const tinted=document.createElement("canvas");tinted.width=tinted.height=384;
  const tintCtx=tinted.getContext("2d",{willReadFrequently:true});
  let photo, fileKey, head, auto=DEFAULT, placement={...DEFAULT}, version=0, style, cut, animation=0;
  let sample, prepared=null, adjusted, matchLight=true, placing=false;
  let maskState="idle", showingOriginal=false, gesture, moved=false;
  function prepare() {
    if(!head||!cut)return;
    const offset=matchLight?lightOffset(cut.tint,sampleHair(sample,placement)):[0,0,0];
    const key=style.slug+":"+offset.join(",");
    if(prepared===key)return;
    prepared=key;
    if(!offset.some(Boolean)){adjusted=head;return;}
    tintCtx.clearRect(0,0,384,384);
    tintCtx.drawImage(head,0,0,384,384);
    const pixels=tintCtx.getImageData(0,0,384,384);
    for(let i=0;i<pixels.data.length;i+=4){
      if(!pixels.data[i+3])continue;
      for(let j=0;j<3;j++)pixels.data[i+j]+=offset[j];
    }
    tintCtx.putImageData(pixels,0,0);
    adjusted=tinted;
  }
  function draw() {
    if(!photo)return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(photo,0,0,canvas.width,canvas.height);
    if(!head||showingOriginal||!cut)return;
    const scale=canvas.width*placement.width/cut.width;
    ctx.save();
    ctx.translate(placement.x*canvas.width,placement.y*canvas.height);
    ctx.rotate(placement.tilt*Math.PI/180);
    ctx.scale(scale,scale);
    ctx.translate(-cut.anchor[0],-cut.anchor[1]);
    ctx.imageSmoothingQuality="high";
    ctx.globalAlpha=placement.blend;
    ctx.drawImage(adjusted||head,0,0,384,384);
    ctx.restore();
  }
  function schedule() {
    if (!animation) animation=requestAnimationFrame(()=>{animation=0;draw();});
  }
  function message(text){status.textContent=text;}
  function setPlacement(next) {
    placement={...next};
    for(const field of fields)field.value=field.dataset.fit==="tilt"?placement.tilt:Math.round(placement[field.dataset.fit]*100);
    schedule();
  }
  function update() {
    canvas.setAttribute("aria-label", photo && head && !showingOriginal ? "Photo with the "+style.name+" overlay" : "Original selfie");
    canvas.hidden=!photo;
    q("#try-placeholder").hidden=!!photo;
    q("#try-remove").hidden=!photo;
    tools.hidden=!photo||!head;
    if(placing)message("Tap the middle of your natural hairline to position the cut.");
    else if(photo && maskState==="ready") message("Drag the haircut or tap Set hairline to refine the fit.");
    else if(photo && maskState==="error") message("Couldn’t load this haircut. Reopen the viewer when you’re online.");
    schedule();
  }
  function clear() {
    ++version;photo=null;fileKey=null;sample=null;auto=DEFAULT;placement={...DEFAULT};moved=false;showingOriginal=false;
    setPlacing(false);
    q("#try-original").setAttribute("aria-pressed","false");
    canvas.width=1;canvas.height=1;input.value="";
    if(dialog.open)message("Choose a front-facing photo to try on this haircut.");
    update();
  }
  async function usePhoto(file, {estimate=true}={}) {
    if(!file)return;
    if(file.size>10*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)){
      message("Choose a JPG, PNG or WebP photo no larger than 10 MB.");return;
    }
    const run=++version, url=URL.createObjectURL(file), img=new Image();
    fileKey=file;
    message("Opening your photo…");
    try {
      img.src=url;await img.decode();if(run!==version)return;
      const f=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*f));canvas.height=Math.max(1,Math.round(img.naturalHeight*f));
      photo=img;auto=DEFAULT;moved=false;showingOriginal=false;setPlacing(false);
      const thumb=document.createElement("canvas"), g=Math.min(1,180/Math.max(canvas.width,canvas.height));
      thumb.width=Math.max(1,Math.round(canvas.width*g));thumb.height=Math.max(1,Math.round(canvas.height*g));
      const reader=thumb.getContext("2d",{willReadFrequently:true});
      reader.drawImage(img,0,0,thumb.width,thumb.height);
      sample=reader.getImageData(0,0,thumb.width,thumb.height);
      q("#try-original").setAttribute("aria-pressed","false");setPlacement(DEFAULT);
      prepare();update();
    } catch {
      if(run===version)message("Couldn’t read that image. Try a different JPG, PNG or WebP.");
      return;
    } finally {URL.revokeObjectURL(url);}
    if(!estimate)return;
    const scan=document.createElement("canvas"), f=Math.min(1,600/Math.max(canvas.width,canvas.height));
    scan.width=Math.max(1,Math.round(canvas.width*f));scan.height=Math.max(1,Math.round(canvas.height*f));
    scan.getContext("2d").drawImage(img,0,0,scan.width,scan.height);
    try {
      const res=await detectFace(scan);
      if(run===version && res.count===1) align(file,res.points,scan.width,scan.height);
    } catch {} // The manual preview remains available if detection is offline.
  }
  function align(file, points,w,h) {
    if(file!==fileKey)return;
    const next=selfiePlacement(points,w,h);
    if(next){auto=next;if(!moved){setPlacement(auto);prepare();}}
  }
  for(const field of fields)field.addEventListener("input",()=>{
    moved=true;const key=field.dataset.fit;placement[key]=Number(field.value)/(key==="tilt"?1:100);schedule();
  });
  for(const field of fields)field.addEventListener("change",()=>{prepare();schedule();});
  function setPlacing(state) {
    placing=state;
    canvas.classList.toggle("placing",state);
    q("#try-place").setAttribute("aria-pressed",String(state));
  }
  q("#try-place").addEventListener("click",()=>{
    if(showingOriginal){showingOriginal=false;q("#try-original").setAttribute("aria-pressed","false");}
    setPlacing(!placing);update();
  });
  q("#try-light").addEventListener("click",e=>{
    matchLight=!matchLight;e.currentTarget.setAttribute("aria-pressed",String(matchLight));prepare();schedule();
  });
  canvas.addEventListener("pointerdown",e=>{
    if(!head||showingOriginal||e.button!==0||!e.isPrimary)return;
    if(placing){
      const r=canvas.getBoundingClientRect();
      moved=true;setPlacement({...placement,x:clamp((e.clientX-r.left)/r.width,.02,.98),y:clamp((e.clientY-r.top)/r.height,.02,.98)});
      setPlacing(false);prepare();update();return;
    }
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,fit:{...placement}};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!gesture||e.pointerId!==gesture.id)return;
    const r=canvas.getBoundingClientRect();
    const x=clamp(gesture.fit.x+(e.clientX-gesture.x)/r.width,.02,.98);
    const y=clamp(gesture.fit.y+(e.clientY-gesture.y)/r.height,.02,.98);
    moved=true;setPlacement({...placement,x,y});
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])
    canvas.addEventListener(event,()=>{if(gesture){gesture=null;prepare();schedule();}});
  q("#try-reset").addEventListener("click",()=>{moved=false;setPlacing(false);setPlacement(auto);prepare();update();});
  q("#try-original").addEventListener("click",e=>{
    showingOriginal=!showingOriginal;setPlacing(false);e.currentTarget.setAttribute("aria-pressed",String(showingOriginal));update();
  });
  input.addEventListener("change",()=>{usePhoto(input.files[0]);input.value="";});
  q("#try-remove").addEventListener("click",clear);
  function load(slug){
    if(!images.has(slug)){
      const img=new Image();img.src="/static/try-cuts/"+slug+".webp";
      images.set(slug,img.decode().then(()=>img).catch(e=>{images.delete(slug);throw e;}));
    }
    return images.get(slug);
  }
  async function show(next) {
    if(!CUTS[next.slug])return;
    style=next;cut=CUTS[next.slug];head=null;maskState="loading";
    setPlacing(false);adjusted=null;prepared=null;
    q("h2").textContent=next.name;
    q("#try-original").setAttribute("aria-pressed","false");showingOriginal=false;
    message(photo?"Loading haircut…":"Choose a front-facing photo to try on this haircut.");
    update();
    if(!dialog.open)dialog.showModal();
    try {
      const asset=await load(next.slug);
      if(style!==next)return;
      head=asset;maskState="ready";prepare();
    } catch {
      if(style!==next)return;
      maskState="error";
    }
    update();
  }
  return {show, usePhoto, clear, align};
}
