import {estimate,outline} from "./geometry.mjs";
const $=x=>document.querySelector(x), initial=JSON.parse($("#initial-styles").textContent);
const bySlug=new Map(initial.map(x=>[x.slug,x]));
const media="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const modelAsset="https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
let detector, stream, cameraVersion=0, scanVersion=0, selected=null, current=initial, installEvent, saved;
try { saved=new Set(JSON.parse(localStorage.getItem("stylemorph-saved")||"[]").filter(id=>bySlug.has(id))); }
catch { saved=new Set(); }
const el=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
const title=x=>x.charAt(0).toUpperCase()+x.slice(1);
function button(label,cls,fn){const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function toggleSave(style){
  if(saved.has(style.slug))saved.delete(style.slug);else saved.add(style.slug);
  let warning="";
  try {localStorage.setItem("stylemorph-saved",JSON.stringify([...saved]));}
  catch {warning=" Browser storage is unavailable; this shortlist lasts until you close the page.";}
  updateCards();
  if(warning)$("#saved-note").textContent+=warning;
}
function card(style){
  const article=el("article","look"), art=el("div","look-art"), image=el("img");
  image.src="/static/looks/"+style.slug+".svg"; image.alt="Illustration of "+style.name.toLowerCase(); image.loading="lazy";image.width=600;image.height=610;
  const heart=button(saved.has(style.slug)?"♥":"♡","heart",e=>{const inSaved=e.currentTarget.closest("#saved-cards");toggleSave(style);const host=inSaved?"#saved-cards":"#catalogue";(document.querySelector(host+' [data-style="'+style.slug+'"]')||$("#saved")).focus();});
  heart.dataset.style=style.slug; heart.setAttribute("aria-label","Save "+style.name);heart.setAttribute("aria-pressed",String(saved.has(style.slug)));
  art.append(image,heart);
  const body=el("div","look-body"), pill=el("div","pills");
  if(style.fit!==undefined&&style.fit!==null) pill.append(el("span","fit",style.fit+"% fit estimate"));
  pill.append(el("span","pill",style.upkeep==="low"?"Low upkeep":"Some styling"));
  body.append(pill,el("h3",null,style.name),el("p",null,style.headline));
  if(style.reasons?.length)body.append(el("small","reason","Matches "+style.reasons.join(" · ").toLowerCase()));
  if(style.fit===0)body.append(el("small","reason","No matches for the selected preferences."));
  body.append(button("Barber guide →","btn outline guide-link",()=>showGuide(style)));
  article.append(art,body);return article;
}
function updateCards(){
  $("#catalogue").replaceChildren(...current.map(card));
  $("#saved-cards").replaceChildren(...[...saved].map(id=>card(bySlug.get(id))));
  $("#saved-note").textContent=saved.size?saved.size+" saved locally on this device.":"Tap a heart to keep a style on this device.";
}
function showGuide(style){
  selected=style;
  $("#guide-title").textContent=style.name; $("#guide-desc").textContent=style.headline;
  $("#guide-details").replaceChildren(...[["Top length & texture",style.top],["Sides & neckline",style.sides],["Finish & styling",style.finish]].map(([k,v])=>{
    const row=el("div","guide-row");row.append(el("dt",null,k),el("dd",null,v));return row;
  }));
  $("#share-status").textContent=""; $("#guide").showModal();
}
function guideText(){return [selected.name,"Top: "+selected.top,"Sides: "+selected.sides,"Finish: "+selected.finish,"Confirm guard and length with your barber."].join("\n");}
async function copy(){
  try {await navigator.clipboard.writeText(guideText());$("#share-status").textContent="Instructions copied.";}
  catch {
    const box=el("textarea","copy-text");box.value=guideText();box.readOnly=true;
    $("#share-status").replaceChildren("Copy the selected text:",box);box.focus();box.select();
  }
}
$("#copy").addEventListener("click",copy);
$("#share").addEventListener("click",async()=>{
  if(!navigator.share)return copy();
  try{await navigator.share({title:selected.name+" · Barber Guide",text:guideText()});}
  catch(e){if(e.name!=="AbortError")await copy();}
});
$("#print").addEventListener("click",()=>window.print());
$("#preferences").addEventListener("submit",async e=>{
  e.preventDefault(); const form=e.currentTarget, submit=form.querySelector("button");
  const data=new FormData(form);const request=Object.fromEntries(["shape","texture","length","upkeep"].map(key=>[key,data.get(key).toLowerCase()]));
  submit.disabled=true;submit.textContent="Matching styles…";
  try{
    const response=await fetch("/api/recommend/",{method:"POST",headers:{"Content-Type":"application/json","X-CSRFToken":data.get("csrfmiddlewaretoken")},body:JSON.stringify(request)});
    if(!response.ok)throw Error("Could not rank styles. Reload online and try again.");
    current=(await response.json()).styles;
    $("#catalogue-title").textContent="Your recommended hairstyles";$("#catalogue-note").textContent="Ranked by your selected face shape, hair texture, length and styling effort.";
    $("#reset-catalogue").hidden=false;updateCards();location.hash="explore";
  } catch(err) {$("#measurements").textContent=err.message==="Failed to fetch"?"You're offline. Your saved styles and guides still work.":err.message;}
  finally {submit.disabled=false;submit.textContent="Get recommendations →";}
});
$("#reset-catalogue").addEventListener("click",()=>{
  current=initial;$("#catalogue-title").textContent="Explore hairstyles";
  $("#catalogue-note").textContent="Eight cuts, each with simple instructions for your barber.";
  $("#reset-catalogue").hidden=true;updateCards();
});
async function getDetector(){
  if(!detector) detector=(async()=>{
    const {FaceLandmarker,FilesetResolver}=await import(media+"/vision_bundle.mjs");
    const vision=await FilesetResolver.forVisionTasks(media+"/wasm");
    return FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:modelAsset,delegate:"CPU"},runningMode:"IMAGE",numFaces:2});
  })().catch(e=>{detector=null;throw e;});
  return detector;
}
const canvas=$("#scanCanvas"), ctx=canvas.getContext("2d");
const status=$("#scan-status"), placeholder=$("#placeholder");
const preview=$("#camera-preview");
function stopCamera(){
  cameraVersion++;
  stream?.getTracks().forEach(track=>track.stop());stream=null;preview.srcObject=null;preview.hidden=true;
  $("#capture-photo").hidden=true;$("#close-camera").hidden=true;
  if(canvas.hidden)placeholder.hidden=false;
}
function clearPhoto(){
  stopCamera();
  ++scanVersion;canvas.width=1;canvas.height=1;canvas.hidden=true;placeholder.hidden=false;
  $("#clear-photo").hidden=true;$("#result").textContent="Find your fit";
  $("#measurements").textContent="Face shapes are estimates. You can correct the result before getting recommendations.";
  $("#shape").value="unsure";status.textContent="JPG, PNG or WebP · up to 10 MB. You can also pick a face shape manually.";
}
async function scan(file){
  if(!file)return;
  clearPhoto();
  const run=scanVersion;
  const live=()=>run===scanVersion;
  if(file.size>10*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)){
    status.textContent="Choose a JPG, PNG or WebP photo smaller than 10 MB.";return;
  }
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();if(!live())return;
    const scale=Math.min(1,960/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
  }catch {if(live())status.textContent="This photo could not be opened. Try a different JPG, PNG or WebP.";return;}
  finally{URL.revokeObjectURL(url);}
  canvas.hidden=false;placeholder.hidden=true;$("#clear-photo").hidden=false;
  status.textContent="Loading the scanner and checking your photo…";
  let result;
  try {const landmarker=await getDetector();if(!live())return;result=landmarker.detect(canvas);}
  catch {if(live())status.textContent="The scanner couldn't load or run. Pick your face shape manually, or try again online.";return;}
  const faces=result.faceLandmarks;
  if(faces.length!==1){status.textContent=faces.length?"Use a photo with only one face.":"No face found. Try a brighter, straight-on photo.";return;}
  const points=faces[0];
  try{
    const {shape,height,forehead,jaw}=estimate(points,canvas.width,canvas.height);
    ctx.strokeStyle="#f3ce85";ctx.lineWidth=Math.max(2,canvas.width/240);ctx.beginPath();
    for(const [i,id] of outline.entries()){const p=points[id],x=p.x*canvas.width,y=p.y*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
    ctx.stroke();
    for(const id of [...outline.filter((_,i)=>i%3===0),1,33,263,61,291]){
      const p=points[id];ctx.beginPath();ctx.fillStyle="#fff3d7";ctx.arc(p.x*canvas.width,p.y*canvas.height,Math.max(2,canvas.width/170),0,2*Math.PI);ctx.fill();
    }
    $("#shape").value=title(shape);$("#result").textContent="Estimated: "+title(shape);
    $("#measurements").textContent="Length / width "+height.toFixed(2)+" · Forehead / width "+forehead.toFixed(2)+" · Jaw / width "+jaw.toFixed(2)+".";
    status.textContent="Scan complete. Confirm the estimate and select your hair texture.";
  }catch(e){status.textContent=e.message+" You can select a shape manually instead.";}
}
for(const id of ["photo","camera"])$("#"+id).addEventListener("change",e=>{scan(e.target.files[0]);e.target.value="";});
$("#clear-photo").addEventListener("click",clearPhoto);
$("#open-camera").addEventListener("click",async()=>{
  if(!navigator.mediaDevices?.getUserMedia){$("#camera").click();return;}
  clearPhoto();const opening=cameraVersion;$("#close-camera").hidden=false;
  status.textContent="Allow camera access to preview a photo.";
  try{
    const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
    if(opening!==cameraVersion){opened.getTracks().forEach(track=>track.stop());return;}
    stream=opened;preview.srcObject=stream;await preview.play();
    if(opening!==cameraVersion)return;
    preview.hidden=false;placeholder.hidden=true;$("#capture-photo").hidden=false;
    status.textContent="Look straight ahead, then choose Capture.";
  }catch{
    if(opening!==cameraVersion)return;
    stopCamera();status.textContent="Camera unavailable. Upload a photo or pick a face shape manually.";
  }
});
$("#close-camera").addEventListener("click",clearPhoto);
$("#capture-photo").addEventListener("click",()=>{
  if(!preview.videoWidth)return;
  const shot=document.createElement("canvas"), ratio=Math.min(1,960/Math.max(preview.videoWidth,preview.videoHeight));
  shot.width=Math.round(preview.videoWidth*ratio);shot.height=Math.round(preview.videoHeight*ratio);
  shot.getContext("2d").drawImage(preview,0,0,shot.width,shot.height);
  stopCamera();const version=cameraVersion, scanAt=scanVersion;
  shot.toBlob(file=>{if(file&&version===cameraVersion&&scanAt===scanVersion)scan(file);},"image/jpeg",.9);
});
window.addEventListener("pagehide",stopCamera);
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;});
$("#install").addEventListener("click",async()=>{
  if(installEvent){const event=installEvent;installEvent=null;try{await event.prompt();}catch{$("#install-info").showModal();}}
  else $("#install-info").showModal();
});
if("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(()=>{});
updateCards();
