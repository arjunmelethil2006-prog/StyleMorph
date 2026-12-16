import {CUTS} from "./try-fit.mjs?v=7";
import {featherGuard, computeHairPatch, faceGuard, NoHairPatch} from "./selfie-hair.mjs?v=1";
// Only the stylistic cut, segmentation model and runtime are fetched.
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

export function connectTryOn(dialog, detectFace, styles, styleChanged) {
  const q=s=>dialog.querySelector(s), canvas=q("#try-canvas"), ctx=canvas.getContext("2d");
  const status=q("#try-status"), tools=q("#try-tools"), input=q("#try-photo");
  const patchControl=q("#try-clean"), saveButton=q("#try-save"), styleSelect=q("#try-style");
  const manualStart=q("#try-manual-start");
  const supported=new Map(styles.filter(s=>Object.hasOwn(CUTS,s.slug)).map(s=>[s.slug,s]));
  for(const s of supported.values())styleSelect.add(new Option(s.name,s.slug));
  const fields=[...tools.querySelectorAll("input[type=range]")], images=new Map();
  const tinted=document.createElement("canvas");tinted.width=tinted.height=384;
  const tintCtx=tinted.getContext("2d",{willReadFrequently:true});
  const effects=document.createElement("canvas"), fx=effects.getContext("2d");
  let photo, fileKey, head, auto=DEFAULT, placement={...DEFAULT}, version=0, style, cut, animation=0;
  let sample, prepared=null, adjusted, matchLight=true, placing=false;
  let maskState="idle", showingOriginal=false, gesture, moved=false;
  let guard=null, patch=null, patchEnabled=true, patchState="empty", faceState="empty", patchVersion=0;
  let manualGuard=false, retainedFit=null, scanTimer=0, repairTimer=0;
  let manualRequested=false;
  const clearTimers=()=>{clearTimeout(scanTimer);clearTimeout(repairTimer);};
  function startScanTimer(){
    clearTimeout(scanTimer);
    scanTimer=setTimeout(()=>{
      if(faceState==="loading"){faceState="slow";update();}
    },4500);
  }
  const safeFit=()=>guard||[clamp(placement.y+.04,.08,.82),clamp(placement.y+.04,.08,.82)];

  function analysisStatus(){
    if(faceState==="loading")return "Finding your hairline… You can fit the cut manually now.";
    if(faceState==="slow")return "The face model is taking longer than usual. Tap Fit manually, then tap your hairline in the photo.";
    if(patchState==="slow"&&patchEnabled)return "The haircut is ready. Hair cleanup is still loading in the background.";
    if(faceState==="failed")return "Couldn’t align your face. Tap Set hairline and choose the middle of your hairline.";
    if(patchState==="loading"&&patchEnabled)return "Detecting existing hair on this device…";
    if(patchState==="failed"&&patchEnabled)return "Hair cleanup isn’t available for this photo. You can still preview the cut.";
    if(manualGuard)return "Manual fit. Use the sliders to refine it.";
    if(patchState==="ready"&&patchEnabled)return "Your face is preserved. Some original hair may still show.";
    return "Drag the haircut or tap Set hairline to refine the fit.";
  }
  async function preparePatch(){
    if(!photo||!guard||!retainedFit||manualGuard||!patchEnabled||patchState==="ready"||patchState==="loading"||patchState==="slow")return;
    const revision=++patchVersion,key=version;
    patchState="loading";update();
    clearTimeout(repairTimer);
    repairTimer=setTimeout(()=>{if(revision===patchVersion&&patchState==="loading"){patchState="slow";update();}},3000);
    try{
      const result=await computeHairPatch(photo,retainedFit,guard,canvas.width,canvas.height);
      if(revision!==patchVersion||key!==version)return;
      clearTimeout(repairTimer);patch=result;patchState="ready";
    }catch(error){
      if(revision!==patchVersion||key!==version)return;
      clearTimeout(repairTimer);patchState=error instanceof NoHairPatch?"no-target":"failed";
    }
    update();
  }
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
    if(!head||showingOriginal||!cut||!guard)return;
    const scale=canvas.width*placement.width/cut.width;
    if(effects.width!==canvas.width||effects.height!==canvas.height){
      effects.width=canvas.width;effects.height=canvas.height;
    }
    fx.clearRect(0,0,effects.width,effects.height);
    if(patchEnabled&&patch){
      fx.imageSmoothingQuality="high";
      fx.drawImage(patch,0,0,canvas.width,canvas.height);
    }
    fx.save();
    fx.translate(placement.x*canvas.width,placement.y*canvas.height);
    fx.rotate(placement.tilt*Math.PI/180);
    fx.scale(scale,scale);
    fx.translate(-cut.anchor[0],-cut.anchor[1]);
    fx.imageSmoothingQuality="high";
    fx.globalAlpha=placement.blend;
    fx.drawImage(adjusted||head,0,0,384,384);
    fx.restore();
    featherGuard(fx,canvas.width,canvas.height,safeFit(),clamp(canvas.width*placement.width*.14,7,44));
    ctx.drawImage(effects,0,0);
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
    canvas.setAttribute("aria-label", photo && head && guard && !showingOriginal ? "Your photo with the "+style.name+" hair preview" : "Original selfie");
    canvas.hidden=!photo;
    q("#try-placeholder").hidden=!!photo;
    q("#try-remove").hidden=!photo;
    tools.hidden=!photo||!head;
    manualStart.hidden=!photo||!!guard;
    manualStart.disabled=!head;
    manualStart.setAttribute("aria-pressed",String(placing&&!guard));
    saveButton.disabled=!photo||!head||!guard||showingOriginal;
    patchControl.disabled=!guard||manualGuard;
    if(placing)message("Tap the middle of your natural hairline to position the cut.");
    else if(photo && maskState==="ready") message(showingOriginal?"Showing your original photo.":analysisStatus());
    else if(photo && maskState==="error") message("Couldn’t load this haircut. Reopen the viewer when you’re online.");
    schedule();
  }
  function clear() {
    clearTimers();++version;++patchVersion;photo=null;fileKey=null;sample=null;auto=DEFAULT;placement={...DEFAULT};moved=false;showingOriginal=false;
    guard=null;patch=null;patchState="empty";faceState="empty";manualGuard=false;manualRequested=false;retainedFit=null;
    setPlacing(false);
    q("#try-original").setAttribute("aria-pressed","false");
    canvas.width=1;canvas.height=1;effects.width=1;effects.height=1;input.value="";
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
      clearTimers();++patchVersion;guard=null;patch=null;patchState="empty";faceState="loading";manualGuard=false;manualRequested=false;retainedFit=null;
      startScanTimer();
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
      if(run!==version)return;
      if(res.count!==1||!align(file,res.points,scan.width,scan.height))faceUnavailable(file);
    } catch { if(run===version)faceUnavailable(file); }
  }
  function faceUnavailable(file){
    if(file===fileKey&&!guard){clearTimeout(scanTimer);faceState="failed";update();}
  }
  function align(file, points,w,h) {
    if(file!==fileKey)return false;
    // Don’t snap the cut away from a manually chosen position when a slow model finishes.
    if(manualRequested||manualGuard)return true;
    const next=selfiePlacement(points,w,h),boundary=faceGuard(points,w,h);
    if(!next||!boundary)return false;
    clearTimeout(scanTimer);guard=boundary;retainedFit=next;faceState="ready";manualGuard=false;
    auto=next;if(!moved){setPlacement(auto);prepare();}
    update();
    if(dialog.open)preparePatch();
    return true;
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
  manualStart.addEventListener("click",()=>{
    manualRequested=true;
    setPlacing(true);
    update();
    canvas.scrollIntoView({block:"nearest"});
  });
  q("#try-place").addEventListener("click",()=>{
    if(!guard)manualRequested=!placing;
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
      moved=true;
      const y=clamp((e.clientY-r.top)/r.height,.02,.98);
      if(!guard||manualGuard){clearTimeout(scanTimer);guard=[clamp(y+.04,.08,.82),clamp(y+.04,.08,.82)];manualGuard=true;faceState="ready";}
      setPlacement({...placement,x:clamp((e.clientX-r.left)/r.width,.02,.98),y});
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
  q("#try-reset").addEventListener("click",()=>{moved=false;setPlacing(false);if(manualGuard){guard=null;manualGuard=false;manualRequested=false;faceState="failed";}setPlacement(auto);prepare();update();});
  patchControl.addEventListener("click",()=>{
    patchEnabled=!patchEnabled;patchControl.setAttribute("aria-pressed",String(patchEnabled));
    if(patchEnabled){if(patchState==="failed")patchState="empty";preparePatch();}
    update();
  });
  styleSelect.addEventListener("change",()=>{const next=supported.get(styleSelect.value);if(next)show(next);});
  saveButton.addEventListener("click",()=>{
    if(!photo||!head||!guard||showingOriginal)return;
    draw();
    const slug=style.slug;
    canvas.toBlob(blob=>{
      if(!blob){message("Couldn’t save this preview. Try again.");return;}
      const link=document.createElement("a"),url=URL.createObjectURL(blob);
      link.download=slug+"-photo-try-on.png";link.href=url;document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      message("Preview saved as a PNG.");
    },"image/png");
  });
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
    style=next;styleSelect.value=next.slug;styleChanged?.(next);cut=CUTS[next.slug];head=null;maskState="loading";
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
    update();preparePatch();
  }
  return {show, usePhoto, clear, align, faceUnavailable};
}
