// Paths trace only the hair on the first 256×256 reference tile. The source
// photo never enters a URL sent over the network or any persistent storage.
const CUTS = {
  "textured-quiff": {anchor:[128,57], width:94, path:"M87 100 C85 92 84 77 82 72 L78 62 81 51 73 42 83 40 78 32 90 33 86 26 99 27 100 20 109 22 117 16 125 21 131 15 140 22 150 20 156 29 165 27 170 34 179 35 176 42 186 47 C188 64 182 76 179 91 L176 103 171 99 C171 91 172 83 169 77 C168 64 161 57 149 55 C136 52 122 57 107 56 C100 57 95 64 94 74 L92 98 Z"},
  "french-crop": {anchor:[128,75], width:100, path:"M78 103 L75 86 73 76 C71 68 69 54 75 43 L79 30 89 25 97 16 111 13 122 15 137 12 148 16 158 20 169 27 175 34 182 48 C186 59 186 71 182 85 L178 102 175 98 175 81 173 76 166 81 165 73 158 80 155 73 150 80 149 74 142 80 140 73 132 77 130 73 122 77 120 73 111 81 109 75 101 82 98 77 90 83 88 80 80 89 Z"},
  "low-taper": {anchor:[132,62], width:98, path:"M84 105 L79 92 76 80 73 69 74 58 71 52 76 41 80 39 82 31 94 25 106 22 118 20 135 22 148 22 155 28 162 31 173 42 177 46 186 49 190 60 191 70 186 84 182 102 176 103 172 96 172 79 166 69 162 62 157 57 147 57 139 62 129 64 117 63 108 62 100 66 96 75 93 93 90 103 Z"},
  "side-part": {anchor:[130,53], width:96, path:"M85 103 L82 96 78 78 75 69 74 55 76 45 85 34 96 26 110 22 122 20 139 20 149 22 158 26 168 34 177 37 182 47 184 57 184 70 180 86 179 103 174 105 172 94 173 78 170 66 166 57 161 52 155 50 143 51 128 53 113 55 103 61 97 65 94 75 93 93 90 103 Z"},
  "crew-cut": {anchor:[130,67], width:94, path:"M80 106 L78 96 78 84 76 71 77 57 80 46 87 38 101 32 111 29 126 27 141 30 154 34 167 42 177 53 182 65 181 81 179 93 179 105 174 104 174 92 171 83 169 73 161 67 157 62 148 62 137 66 126 68 113 69 101 72 94 80 91 95 87 107 Z"},
  "curly-taper": {anchor:[128,77], width:101, path:"M84 105 L78 99 75 92 71 91 70 81 67 76 70 70 65 65 69 58 67 51 75 47 73 40 81 36 80 31 90 29 91 22 102 24 109 19 117 23 123 18 133 21 141 19 148 26 157 23 164 29 172 28 179 36 185 39 185 47 192 53 190 61 191 69 186 77 188 84 182 91 180 99 175 104 171 98 170 86 166 82 161 83 155 77 146 81 141 74 131 80 121 75 113 80 106 76 100 80 93 80 89 86 88 99 Z"}
};
const DEFAULT = {x:.5,y:.34,width:.51,tilt:0};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function selfiePlacement(points,w,h) {
  const left=points?.[54], right=points?.[284], top=points?.[10];
  if (![left,right,top].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)) || !w || !h) return null;
  const width=Math.abs(right.x-left.x);
  if(width<.055||width>1)return null;
  return {x:clamp(top.x,.06,.94),y:clamp(top.y,.04,.88),width:clamp(width*1.16,.1,1.2),
    tilt:clamp(Math.atan2((right.y-left.y)*h,Math.abs(right.x-left.x)*w)*180/Math.PI,-25,25)};
}

export function connectTryOn(dialog, detectFace) {
  const q=s=>dialog.querySelector(s), canvas=q("#try-canvas"), ctx=canvas.getContext("2d");
  const status=q("#try-status"), tools=q("#try-tools"), input=q("#try-photo");
  const fields=[...tools.querySelectorAll("input[type=range]")], paths=new Map(), images=new Map();
  let photo, fileKey, head, auto=DEFAULT, placement={...DEFAULT}, version=0, style, cut, animation=0;
  let maskState="idle", showingOriginal=false, gesture, moved=false;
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
    ctx.clip(paths.get(style.slug));
    ctx.drawImage(head,0,0,head.naturalWidth/3,head.naturalHeight/2,0,0,256,256);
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
    if(photo && maskState==="ready") message("Drag the hair into place or adjust the sliders.");
    else if(photo && maskState==="error") message("Couldn’t load this haircut. Reopen the viewer when you’re online.");
    schedule();
  }
  function clear() {
    ++version;photo=null;fileKey=null;auto=DEFAULT;placement={...DEFAULT};moved=false;showingOriginal=false;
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
      photo=img;auto=DEFAULT;moved=false;showingOriginal=false;
      q("#try-original").setAttribute("aria-pressed","false");setPlacement(DEFAULT);
      update();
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
    if(next){auto=next;if(!moved)setPlacement(auto);}
  }
  for(const field of fields)field.addEventListener("input",()=>{
    moved=true;const key=field.dataset.fit;placement[key]=Number(field.value)/(key==="tilt"?1:100);schedule();
  });
  canvas.addEventListener("pointerdown",e=>{
    if(!head||showingOriginal||e.button!==0||!e.isPrimary)return;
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
    canvas.addEventListener(event,()=>{gesture=null;});
  q("#try-reset").addEventListener("click",()=>{moved=false;setPlacement(auto);});
  q("#try-original").addEventListener("click",e=>{
    showingOriginal=!showingOriginal;e.currentTarget.setAttribute("aria-pressed",String(showingOriginal));update();
  });
  input.addEventListener("change",()=>{usePhoto(input.files[0]);input.value="";});
  q("#try-remove").addEventListener("click",clear);
  function load(slug){
    if(!images.has(slug)){
      const img=new Image();img.src="/static/spins/"+slug+".webp";
      images.set(slug,img.decode().then(()=>img).catch(e=>{images.delete(slug);throw e;}));
    }
    return images.get(slug);
  }
  async function show(next) {
    if(!CUTS[next.slug])return;
    style=next;cut=CUTS[next.slug];head=null;maskState="loading";
    if(!paths.has(next.slug))paths.set(next.slug,new Path2D(cut.path));
    q("h2").textContent=next.name;
    q("#try-original").setAttribute("aria-pressed","false");showingOriginal=false;
    message(photo?"Loading haircut…":"Choose a front-facing photo to try on this haircut.");
    update();
    if(!dialog.open)dialog.showModal();
    try {
      const asset=await load(next.slug);
      if(style!==next)return;
      head=asset;maskState="ready";
    } catch {
      if(style!==next)return;
      maskState="error";
    }
    update();
  }
  return {show, usePhoto, clear, align};
}
