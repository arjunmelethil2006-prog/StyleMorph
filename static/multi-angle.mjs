import {ASSETS} from "./multi-assets.mjs?v=1";

export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function fitPoint(x,y,{left,top,width,height},size=640) {
  return [clamp((x-left)*size/width,0,size-1),clamp((y-top)*size/height,0,size-1)];
}
export function strokePoints(a,b,step) {
  const n=Math.min(100,Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step)));
  return Array.from({length:n},(_,i)=>[a[0]+(b[0]-a[0])*(i+1)/n,a[1]+(b[1]-a[1])*(i+1)/n]);
}
const SIZE=640, TILE=384;
const labels={"front":"Front","left-front":"Left front","right-front":"Right front","back":"Back","left-rear":"Left rear","right-rear":"Right rear"};
export function freshFit(name) {
  const base=ASSETS["crew-cut"][name]||ASSETS["crew-cut"].front;
  return {x:base.x/TILE,y:base.y/TILE,width:base.width/TILE,tilt:0};
}
const makeCanvas=(w=SIZE,h=w)=>Object.assign(document.createElement("canvas"),{width:w,height:h});

function connect() {
  const q=s=>document.querySelector(s), canvas=q("#multi-canvas"), display=canvas.getContext("2d");
  const stage=q("#multi-empty"), fitBox=q("#multi-fit"), cleanBox=q("#multi-cleanup"), style=q("#multi-cut");
  const photoInput=q("#multi-file"), tabs=[...document.querySelectorAll("[data-view]")];
  const sliders=[...fitBox.querySelectorAll("input[data-prop]")], status=q("#multi-status");
  const originalBtn=q("#multi-original"), anchor=q("#multi-anchor"), pick=q("#multi-sample"), brush=q("#multi-brush"), undo=q("#multi-undo");
  const sheet=q("#multi-sheet"), states=new Map(), assets=new Map();
  const dab=makeCanvas(116), dabCtx=dab.getContext("2d");
  let angle="front", mode="fit", showOriginal=false, stroke=null, busy=false, token=0, raf=0;
  const tell=s=>{status.textContent=s;};
  const current=()=>states.get(angle);

  function fetchAsset(slug) {
    if (!assets.has(slug)){
      const img=new Image();img.src="/static/multi-cuts/"+slug+".webp";
      assets.set(slug,{img,ready:img.decode().catch(e=>{assets.delete(slug);throw e;})});
    }
    return assets.get(slug);
  }
  async function ensureAsset() {
    const run=++token, slug=style.value;
    try{
      await fetchAsset(slug).ready;
      if(run===token){sheet.disabled=states.size===0||busy;q("#multi-save").disabled=false;draw();}
    }catch{
      if(run===token)tell("Couldn’t load the haircut reference. Re-select a cut when online.");
    }
  }

  function layerFor(state,name,slug) {
    const set=ASSETS[slug]?.[name], sprite=assets.get(slug)?.img;
    if(!set||!sprite?.complete||!sprite.naturalWidth)return null;
    const k=slug+"-"+name;
    if(state.layer?.k===k)return state.layer;
    const source=makeCanvas(TILE), ctx=source.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(sprite,set.frame*TILE,0,TILE,TILE,0,0,TILE,TILE);
    const sample=state.original.getContext("2d").getImageData(
      Math.round(clamp(state.fit.x*SIZE-16,0,SIZE-32)),
      Math.round(clamp(state.fit.y*SIZE-55,0,SIZE-32)),32,32);
    const samples=[];
    for(let i=0;i<sample.data.length;i+=16){
      const rgb=[sample.data[i],sample.data[i+1],sample.data[i+2]], light=.213*rgb[0]+.715*rgb[1]+.072*rgb[2];
      if(light>9&&light<132)samples.push([...rgb,light]);
    }
    samples.sort((a,b)=>a[3]-b[3]);
    if(samples.length>15){
      const match=samples[Math.floor(samples.length*.36)];
      const shift=set.tint.map((v,i)=>Math.round(clamp((match[i]-v)*.55,-17,24)));
      const rgba=ctx.getImageData(0,0,TILE,TILE);
      for(let i=0;i<rgba.data.length;i+=4)
        if(rgba.data[i+3])for(let j=0;j<3;j++)rgba.data[i+j]+=shift[j];
      ctx.putImageData(rgba,0,0);
    }
    return state.layer={k,source,set};
  }

  function composite(ctx,state,name,slug,original=false) {
    ctx.clearRect(0,0,SIZE,SIZE);
    ctx.drawImage(original?state.original:state.edited,0,0);
    if(original)return;
    const layer=layerFor(state,name,slug);
    if(!layer)return;
    const {source,set}=layer, f=state.fit, scale=f.width*SIZE/Math.max(1,set.width);
    ctx.save();
    ctx.translate(f.x*SIZE,f.y*SIZE);ctx.rotate(f.tilt*Math.PI/180);
    ctx.scale(scale,scale);ctx.translate(-set.x,-set.y);
    ctx.globalAlpha=.97;ctx.imageSmoothingQuality="high";ctx.drawImage(source,0,0);
    ctx.restore();
  }

  function draw(){
    const state=current();
    if(!state)return;
    composite(display,state,angle,style.value,showOriginal);
    if(!showOriginal&&mode==="brush"&&state.sample){
      display.save();display.strokeStyle="#ffc86e";display.lineWidth=1.5;
      display.beginPath();display.arc(...state.sample,8,0,Math.PI*2);display.stroke();display.restore();
    }
  }
  function refreshPaint(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw();});}
  function fitUI(state){
    for(const slider of sliders){
      const p=slider.dataset.prop;
      slider.value=Math.round(state.fit[p]*(p==="tilt"?1:100));
    }
  }
  function setMode(next){
    mode=next;stroke=null;
    if(next!=="fit"&&showOriginal){showOriginal=false;originalBtn.setAttribute("aria-pressed","false");}
    for(const [el,key] of [[anchor,"anchor"],[pick,"sample"],[brush,"brush"]])
      el.setAttribute("aria-pressed",String(key===mode));
    canvas.classList.toggle("active-tool",mode!=="fit");
    refreshPaint();
  }
  function setAngle(name){
    angle=name; photoInput.value="";showOriginal=false;originalBtn.setAttribute("aria-pressed","false");
    const state=current();
    canvas.hidden=!state;stage.hidden=!!state;q("#multi-toolbar").hidden=!state;q("#multi-remove").hidden=!state;
    fitBox.disabled=!state;cleanBox.disabled=!state;brush.disabled=!state?.sample;undo.disabled=!state?.history.length;
    q("#multi-pick-label").textContent=(state?"Replace ":"Choose ")+labels[name].toLowerCase()+" photo";
    for(const tab of tabs){
      const selected=tab.dataset.view===name;
      tab.setAttribute("aria-pressed",String(selected));
      tab.classList.toggle("has-photo",states.has(tab.dataset.view));
    }
    sheet.disabled=states.size===0||busy;
    q("#multi-count").textContent=`${states.size} of 6 angles added.`+(states.size<3?" Add at least three to compare the cut.":"");
    if(state){fitUI(state);tell("Adjust the fit or clean up old hair around the edges.");}
    else tell(`Choose a ${labels[name].toLowerCase()} photo.`);
    setMode("fit");draw();
  }
  for(const tab of tabs)tab.addEventListener("click",()=>setAngle(tab.dataset.view));
  photoInput.addEventListener("change",async()=>{
    const name=angle, file=photoInput.files[0];photoInput.value="";
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10_000_000){
      tell("Choose a JPG, PNG or WebP no larger than 10 MB.");return;
    }
    tell("Opening photo on this device…");
    try{
      const image=await createImageBitmap(file);
      try{
        const original=makeCanvas(), ctx=original.getContext("2d",{willReadFrequently:true});
        const edited=makeCanvas(), r=SIZE/Math.max(image.width,image.height);
        const w=image.width*r,h=image.height*r;
        ctx.fillStyle="#2b2929";ctx.fillRect(0,0,SIZE,SIZE);
        ctx.drawImage(image,(SIZE-w)/2,(SIZE-h)/2,w,h);
        edited.getContext("2d",{willReadFrequently:true}).drawImage(original,0,0);
        states.set(name,{original,edited,fit:freshFit(name),sample:null,history:[],layer:null});
      } finally {image.close();}
      setAngle(angle);ensureAsset();
    }catch{if(angle===name)tell("Couldn’t open that image. Try a different photo.");}
  });
  style.addEventListener("change",()=>{
    for(const s of states.values())s.layer=null;
    tell("Loading the selected haircut…");q("#multi-save").disabled=true;sheet.disabled=true;
    ensureAsset().then(()=>{if(current()&&assets.get(style.value)?.img.naturalWidth)tell("New haircut ready across your photos.");});
  });
  for(const slider of sliders){
    slider.addEventListener("input",()=>{
      const s=current();if(!s)return;
      const prop=slider.dataset.prop;s.fit[prop]=Number(slider.value)/(prop==="tilt"?1:100);
      refreshPaint();
    });
    slider.addEventListener("change",()=>{if(current())current().layer=null;refreshPaint();});
  }
  q("#multi-reset").addEventListener("click",()=>{
    const s=current();if(!s)return;s.fit=freshFit(angle);s.layer=null;fitUI(s);setMode("fit");
  });
  q("#multi-remove").addEventListener("click",()=>{states.delete(angle);setAngle(angle);});
  anchor.addEventListener("click",()=>{setMode(mode==="anchor"?"fit":"anchor");tell(mode==="anchor"?"Tap where the middle of the new hairline or neckline should sit.":"Adjust the hair fit.");});
  pick.addEventListener("click",()=>{setMode(mode==="sample"?"fit":"sample");tell(mode==="sample"?"Tap a clean nearby area to copy its texture.":"Adjust the hair fit.");});
  brush.addEventListener("click",()=>{setMode(mode==="brush"?"fit":"brush");tell(mode==="brush"?"Brush across visible old hair. The small circle marks your sample.":"Adjust the hair fit.");});
  originalBtn.addEventListener("click",()=>{
    setMode("fit");showOriginal=!showOriginal;
    originalBtn.setAttribute("aria-pressed",String(showOriginal));draw();
  });

  function dabAt(state,point,from,radius){
    const side=2*radius;
    const dest=state.edited.getContext("2d");
    dabCtx.clearRect(0,0,dab.width,dab.height);
    dabCtx.globalCompositeOperation="source-over";
    dabCtx.drawImage(state.original,radius-clamp(from[0],radius,SIZE-radius),radius-clamp(from[1],radius,SIZE-radius));
    const gradient=dabCtx.createRadialGradient(radius,radius,radius*.20,radius,radius,radius);
    gradient.addColorStop(0,"#000");gradient.addColorStop(.55,"#000c");gradient.addColorStop(1,"#0000");
    dabCtx.globalCompositeOperation="destination-in";dabCtx.fillStyle=gradient;dabCtx.fillRect(0,0,side,side);
    dest.drawImage(dab,0,0,side,side,point[0]-radius,point[1]-radius,side,side);
  }
  canvas.addEventListener("pointerdown",e=>{
    const s=current();
    if(!s||!e.isPrimary||e.button!==0||showOriginal||mode==="fit")return;
    const p=fitPoint(e.clientX,e.clientY,canvas.getBoundingClientRect());
    if(mode==="anchor"){
      s.fit.x=p[0]/SIZE;s.fit.y=p[1]/SIZE;s.layer=null;fitUI(s);setMode("fit");tell("Hairline set. Use Hair size or Tilt to fine-tune.");return;
    }
    if(mode==="sample"){
      s.sample=p;brush.disabled=false;setMode("brush");tell("Sample selected. Brush over the visible old hair.");return;
    }
    if(mode==="brush"&&s.sample){
      const ctx=s.edited.getContext("2d");
      s.history.push(ctx.getImageData(0,0,SIZE,SIZE));
      if(s.history.length>4)s.history.shift();
      undo.disabled=false;
      stroke={id:e.pointerId,start:p,last:p};
      canvas.setPointerCapture(e.pointerId);
      dabAt(s,p,s.sample,Number(q("#multi-radius").value));refreshPaint();
    }
  });
  canvas.addEventListener("pointermove",e=>{
    const s=current();if(!s||!stroke||stroke.id!==e.pointerId)return;
    const p=fitPoint(e.clientX,e.clientY,canvas.getBoundingClientRect()), radius=Number(q("#multi-radius").value);
    for(const point of strokePoints(stroke.last,p,Math.max(2,radius*.4))){
      const from=point.map((v,i)=>s.sample[i]+(v-stroke.start[i])*.65);
      dabAt(s,point,from,radius);
    }
    stroke.last=p;refreshPaint();
  });
  for(const name of ["pointerup","pointercancel","lostpointercapture"])
    canvas.addEventListener(name,()=>{stroke=null;});
  undo.addEventListener("click",()=>{
    const s=current();if(!s?.history.length)return;
    s.edited.getContext("2d").putImageData(s.history.pop(),0,0);
    undo.disabled=!s.history.length;refreshPaint();tell("Last cleanup stroke undone.");
  });

  async function download(image,name) {
    const blob=await new Promise(resolve=>image.toBlob(resolve,"image/jpeg",.94));
    if(!blob){tell("Couldn’t save the image.");return;}
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),15_000);
  }
  q("#multi-save").addEventListener("click",async()=>{
    const s=current();if(!s)return;
    const output=makeCanvas();composite(output.getContext("2d"),s,angle,style.value);
    await download(output,`stylemorph-${style.value}-${angle}.jpg`);
  });
  sheet.addEventListener("click",async()=>{
    const list=tabs.map(t=>t.dataset.view).filter(a=>states.has(a));
    if(!list.length||busy)return;
    busy=true;sheet.disabled=true;
    try{
      const selected=style.value;
      await fetchAsset(selected).ready;
      const cols=Math.min(3,list.length),rows=Math.ceil(list.length/cols),cell=460,caption=32;
      const output=makeCanvas(cols*cell,rows*(cell+caption)),ctx=output.getContext("2d"), frame=makeCanvas();
      ctx.fillStyle="#151515";ctx.fillRect(0,0,output.width,output.height);ctx.font="18px sans-serif";
      list.forEach((name,i)=>{
        const x=i%cols*cell,y=Math.floor(i/cols)*(cell+caption);
        composite(frame.getContext("2d"),states.get(name),name,selected);
        ctx.drawImage(frame,x,y,cell,cell);ctx.fillStyle="#fff5e3";ctx.fillText(labels[name],x+12,y+cell+22);
      });
      await download(output,`stylemorph-${selected}-angles.jpg`);
      tell(`Angle sheet saved with ${list.length} ${list.length===1?"view":"views"}.`);
    }catch{tell("Can’t save the angle sheet until the haircut reference loads.");}
    finally{busy=false;sheet.disabled=states.size===0;}
  });
  setAngle(angle);ensureAsset();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
}
if(typeof document!=="undefined")connect();
