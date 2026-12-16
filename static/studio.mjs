import {connectAvatar} from "./avatar-3d.mjs?v=1";
import {best3DStyle} from "./avatar-geometry.mjs?v=1";
import {connectTryOn} from "./tryon.mjs?v=9";
import {estimate,outline} from "./geometry.mjs?v=4";
import {rankStyles} from "./rank.mjs?v=4";
const $=x=>document.querySelector(x), initial=JSON.parse($("#initial-styles").textContent);
const styleRules=JSON.parse($("#style-rules").textContent);
const avatarDialog=$("#avatar-viewer"), tryDialog=$("#try-viewer");
const openAvatar=connectAvatar(avatarDialog,initial);
const tryOn=connectTryOn(tryDialog,detectFace,initial,next=>{activePreview=next;});
let activePreview, photoShape="";
const sheetURL=style=>"/reference/"+encodeURIComponent(style.slug)+"/";
function showAvatar(style){
  activePreview=style;
  const face=$("#shape").value.toLowerCase();
  return openAvatar(style,{face,fromPhoto:!!photoShape&&photoShape===face,styleChanged:latest=>{
    activePreview=latest;$("#avatar-sheet").href=sheetURL(latest);
  }});
}
function showTry(style){activePreview=style;return tryOn.show(style);}
$("#avatar-try").addEventListener("click",()=>{avatarDialog.close();showTry(activePreview);});
$("#try-reference").addEventListener("click",()=>{tryDialog.close();showAvatar(activePreview);});
const bySlug=new Map(initial.map(x=>[x.slug,x]));
const media="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const modelAsset="https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
let detector, stream, cameraVersion=0, scanVersion=0, selected=null, current=initial, installEvent, saved, limit=12;
const allCount=initial.length+" styles, each with a barber brief.";
try { saved=new Set(JSON.parse(localStorage.getItem("stylemorph-saved")||"[]").filter(id=>bySlug.has(id))); }
catch { saved=new Set(); }
const el=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
const title=x=>x.charAt(0).toUpperCase()+x.slice(1);
function button(label,cls,fn){const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function sheetLink(style){
  const link=el("a","btn outline guide-link","5-angle sheet");
  link.href=sheetURL(style);
  link.setAttribute("aria-label","5-angle sheet for "+style.name);
  return link;
}
function tryButton(style){
  const b=button("Try on my photo","btn gold guide-link",()=>showTry(style));
  b.setAttribute("aria-label","Try "+style.name+" on my photo");
  return b;
}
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
  if(style.illustrated)image.src="/static/looks/"+style.slug+".svg"; image.alt="Illustration of "+style.name.toLowerCase(); image.loading="lazy";image.width=600;image.height=610;
  const heart=button(saved.has(style.slug)?"♥":"♡","heart",e=>{const inSaved=e.currentTarget.closest("#saved-cards");toggleSave(style);const host=inSaved?"#saved-cards":"#catalogue";(document.querySelector(host+' [data-style="'+style.slug+'"]')||$("#saved")).focus();});
  heart.dataset.style=style.slug; heart.setAttribute("aria-label","Save "+style.name);heart.setAttribute("aria-pressed",String(saved.has(style.slug)));
  if(style.illustrated) art.append(image);
  else {const blank=el("div","style-placeholder");blank.setAttribute("aria-hidden","true");blank.append(el("span",null,"✂"),el("small",null,style.category));art.append(blank);}
  art.append(heart);
  const body=el("div","look-body"), pill=el("div","pills");
  if(style.fit!==undefined&&style.fit!==null) pill.append(el("span","fit",style.fit+"% fit estimate"));
  pill.append(el("span","pill",({low:"Low upkeep",medium:"Some styling",high:"More styling"})[style.upkeep]||"Styling varies"));
  body.append(pill,el("h3",null,style.name),el("p",null,style.headline));
  if(style.reasons?.length)body.append(el("small","reason","Matches "+style.reasons.join(" · ").toLowerCase()));
  if(style.fit===0)body.append(el("small","reason","No matches for the selected preferences."));
  const actions=el("div","look-links");
  if(style.spin){
    const preview=button("3D preview","btn outline guide-link",()=>showAvatar(style));
    preview.setAttribute("aria-label","3D preview of "+style.name);
    actions.append(tryButton(style),preview,sheetLink(style));
  }
  actions.append(button("Barber guide →","btn outline guide-link",()=>showGuide(style)));
  body.append(actions);
  article.append(art,body);return article;
}
const search=$("#style-search"), category=$("#style-category"), avatarOnly=$("#avatar-only");
$("#avatar-feature").hidden=false;
function firstSupported(){
  return best3DStyle(initial,rankStyles(initial,styleRules,preferences()));
}
$("#open-avatar").addEventListener("click",()=>{const best=firstSupported();if(best)showAvatar(best);});
$("#open-real-face").addEventListener("click",()=>{const best=firstSupported();if(best)showTry(best);});
for(const name of [...new Set(initial.map(s=>s.category))].sort()){
  const option=el("option",null,name);option.value=name;category.append(option);
}
$("#catalogue-filters").hidden=false;
function updateCards(){
  const q=search.value.trim().toLowerCase();
  const shown=current.filter(s=>(!avatarOnly.checked||s.spin)&&(!category.value||s.category===category.value)&&
    (!q||(s.name+" "+s.category).toLowerCase().includes(q)));
  const visible=shown.slice(0,limit);
  $("#catalogue").replaceChildren(...visible.map(card));
  $("#match-count").textContent=shown.length?"Showing "+visible.length+" of "+shown.length+" styles.":"No styles match. Try another search or category.";
  $("#more-styles").hidden=shown.length<=limit;
  $("#saved-cards").replaceChildren(...[...saved].map(id=>card(bySlug.get(id))));
  $("#saved-note").textContent=saved.size?saved.size+" saved locally on this device.":"Tap a heart to keep a style on this device.";
}
for(const element of [search,category,avatarOnly])element.addEventListener("input",()=>{limit=12;updateCards();});
$("#more-styles").addEventListener("click",()=>{limit+=12;updateCards();});
function guideRows(style){return [["Top length & texture",style.top],["Sides & neckline",style.sides],
  ["Finish & styling",style.finish],["What to ask for",style.note]].filter(row=>row[1]);}
function showGuide(style){
  selected=style;
  $("#guide-title").textContent=style.name; $("#guide-desc").textContent=style.headline;
  $("#guide-details").replaceChildren(...guideRows(style).map(([k,v])=>{
    const row=el("div","guide-row");row.append(el("dt",null,k),el("dd",null,v));return row;
  }));
  const sheet=$("#guide-sheet");
  sheet.hidden=!style.spin;
  if(style.spin)sheet.href=sheetURL(style);
  else sheet.removeAttribute("href");
  $("#share-status").textContent=""; $("#guide").showModal();
}
function guideText(){return [selected.name,...guideRows(selected).map(([k,v])=>k+": "+v),"Confirm guard and length with your barber."].join("\n");}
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
const recommendStatus=$("#recommend-status"), quickResults=$("#quick-results"), viewMatches=$("#view-matches");
$("#view-matches").addEventListener("click",e=>{
  e.preventDefault();$("#explore").scrollIntoView({block:"start"});
});
function preferences(){
  return Object.fromEntries([...new FormData($("#preferences"))]
    .filter(([key])=>["shape","texture","length","upkeep"].includes(key))
    .map(([k,v])=>[k,String(v).toLowerCase()]));
}
$("#preferences").addEventListener("submit",e=>{
  e.preventDefault();
  const ranked=rankStyles(initial,styleRules,preferences());
  if(!ranked){
    recommendStatus.textContent="Pick at least one preference above, such as Wavy hair. You don’t need a photo.";
    quickResults.hidden=true;viewMatches.hidden=true;
    return;
  }
  current=ranked;search.value="";category.value="";avatarOnly.checked=false;limit=12;
  $("#catalogue-title").textContent="Your recommended hairstyles";
  $("#catalogue-note").textContent="Ranked by the preferences you selected.";
  $("#reset-catalogue").hidden=false;updateCards();
  quickResults.replaceChildren(...ranked.slice(0,3).map(style=>{
    const li=el("li");li.append(button(style.name+" · "+style.fit+"% fit","btn outline guide-link",()=>showGuide(style)));
    if(style.spin){const preview=button("3D preview","btn outline guide-link",()=>showAvatar(style));preview.setAttribute("aria-label","3D preview of "+style.name);li.append(tryButton(style),preview,sheetLink(style));}
    return li;
  }));
  quickResults.hidden=false;viewMatches.hidden=false;
  recommendStatus.textContent="Top matches for your selections. Try a supported cut on your photo, open its 3D preview, or tap the name for a barber guide.";
});
$("#reset-catalogue").addEventListener("click",()=>{
  current=initial;search.value="";category.value="";avatarOnly.checked=false;limit=12;quickResults.hidden=true;viewMatches.hidden=true;recommendStatus.textContent="Choose at least one preference to get matches. A photo is optional.";$("#catalogue-title").textContent="Explore hairstyles";
  $("#catalogue-note").textContent=allCount;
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
const fallbackCDN="https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15";
let fallbackModel;
function fallback(){
  if(!fallbackModel) fallbackModel=(async()=>{
    const api=await import(fallbackCDN+"/dist/face-api.esm.js");
    await api.tf.setBackend("cpu");await api.tf.ready();
    await Promise.all([api.nets.tinyFaceDetector.loadFromUri(fallbackCDN+"/model"),
      api.nets.faceLandmark68TinyNet.loadFromUri(fallbackCDN+"/model")]);
    return api;
  })().catch(e=>{fallbackModel=null;throw e;});
  return fallbackModel;
}
async function cpuEstimate(canvas){
  const api=await fallback();
  const faces=await api.detectAllFaces(canvas,new api.TinyFaceDetectorOptions({inputSize:416,scoreThreshold:.45}))
    .withFaceLandmarks(true);
  if(faces.length!==1)return {count:faces.length};
  const {positions:p}=faces[0].landmarks;
  const n=faces[0].detection.box;
  const point=(x,y)=>({x:x/canvas.width,y:y/canvas.height});
  const points=Array.from({length:478},()=>point(p[30].x,p[30].y));
  for(const [to,from] of [[234,0],[454,16],[1,30],[152,8],[172,3],[397,13],[33,36],[263,45]])
    points[to]=point(p[from].x,p[from].y);
  const mid=(p[19].y+p[24].y)/2;
  const foreheadY=Math.min(mid-1,Math.max(0,n.y));
  const foreheadInset=Math.abs(p[0].x-p[16].x)*.06;
  points[54]=point(p[0].x+foreheadInset,foreheadY);
  points[284]=point(p[16].x-foreheadInset,foreheadY);
  points[10]=point((p[19].x+p[24].x)/2,foreheadY);
  return {count:1,points,landmarks:p.map(v=>point(v.x,v.y)),kind:"compatibility mode"};
}
function supportsWebGL(){
  const probe=document.createElement("canvas");
  try{return !!(probe.getContext("webgl2")||probe.getContext("webgl"));}
  catch{return false;}
}
async function detectFace(canvas){
  if(supportsWebGL()){
    try{
      const detector=await getDetector(),faces=detector.detect(canvas).faceLandmarks;
      if(faces.length!==1)return {count:faces.length};
      const points=faces[0];return {count:1,points,landmarks:[...outline.filter((_,i)=>i%3===0),1,33,263,61,291].map(i=>points[i]),mesh:outline.map(i=>points[i])};
    } catch {}
  }
  return cpuEstimate(canvas);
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
  photoShape="";
  stopCamera();tryOn.clear();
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
  const tryPhoto=tryOn.usePhoto(file,{estimate:false});
  canvas.hidden=false;placeholder.hidden=true;$("#clear-photo").hidden=false;
  status.textContent="Loading the scanner and checking your photo…";
  let result;
  try {result=await detectFace(canvas);if(!live())return;}
  catch {if(live()){await tryPhoto;if(!live())return;tryOn.faceUnavailable(file);status.textContent="The scanner couldn't load or run. Pick your face shape manually, or try again online.";}return;}
  if(result.count!==1){await tryPhoto;if(!live())return;tryOn.faceUnavailable(file);status.textContent=result.count?"Use a photo with only one face.":"No face found. Try a brighter, straight-on photo.";return;}
  await tryPhoto;if(!live())return;
  if(!tryOn.align(file,result.points,canvas.width,canvas.height))tryOn.faceUnavailable(file);
  try{
    const {shape,height,forehead,jaw}=estimate(result.points,canvas.width,canvas.height);
    if(result.mesh){
      ctx.strokeStyle="#f3ce85";ctx.lineWidth=Math.max(2,canvas.width/240);ctx.beginPath();
      for(const [i,p] of result.mesh.entries()){const x=p.x*canvas.width,y=p.y*canvas.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
      ctx.stroke();
    }
    for(const p of result.landmarks){
      ctx.beginPath();ctx.fillStyle="#fff3d7";ctx.arc(p.x*canvas.width,p.y*canvas.height,Math.max(1.3,canvas.width/(result.mesh?170:240)),0,2*Math.PI);ctx.fill();
    }
    photoShape=shape;
    $("#shape").value=title(shape);$("#result").textContent="Estimated: "+title(shape);
    $("#measurements").textContent="Length / width "+height.toFixed(2)+" · Forehead / width "+forehead.toFixed(2)+" · Jaw / width "+jaw.toFixed(2)+".";
    status.textContent=(result.kind?"Scan complete in compatibility mode. ":"Scan complete. ")+"Confirm the estimate, then try a cut on your photo or get recommendations.";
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

const mapLink=$("#maps-result"), barberStatus=$("#barber-status"), areas=$("#barber-area"),
  find=$("#find-barbers"), places=$("#places-results"), placesList=$("#places-list");
let barberRequest=0;
function mapsFor(query){return "https://www.google.com/maps/search/?"+new URLSearchParams({api:"1",query});}
function mapsResult(url,text){mapLink.href=url;mapLink.textContent=text;}
areas.addEventListener("submit",e=>{
  e.preventDefault();const area=$("#area-input").value.trim();if(!area)return;
  ++barberRequest;find.disabled=false;places.hidden=true;
  mapsResult(mapsFor("barber shops near "+area),"See barber reviews near "+area+" ↗");
  barberStatus.textContent="Search ready. Open Google Maps to compare nearby shops.";
});
find.addEventListener("click",()=>{
  if(!navigator.geolocation){barberStatus.textContent="Location isn't available in this browser. Enter your area instead.";return;}
  const current=++barberRequest; find.disabled=true; places.hidden=true;
  barberStatus.textContent="Waiting for location permission…";
  navigator.geolocation.getCurrentPosition(async pos=>{
    if(current!==barberRequest)return;
    const lat=+pos.coords.latitude.toFixed(3),lng=+pos.coords.longitude.toFixed(3);
    mapsResult(mapsFor("barber shops near "+lat+","+lng),"See barber reviews near me ↗");
    barberStatus.textContent="Search ready. Open Google Maps for nearby ratings, reviews and directions.";
    if($("#barbers").dataset.places==="yes"){
      try{
        barberStatus.textContent="Checking nearby ratings…";
        const token=$("#preferences input[name='csrfmiddlewaretoken']").value;
        const response=await fetch("/api/barbers/",{method:"POST",headers:{"Content-Type":"application/json","X-CSRFToken":token},body:JSON.stringify({lat,lng})});
        if(!response.ok)throw Error();
        const result=await response.json();
        if(current!==barberRequest)return;
        if(result.mode==="ranked" && result.places.length){
          placesList.replaceChildren(...result.places.map(p=>{
            const li=el("li"), link=el("a",null,p.name);
            link.href=p.map_url;link.target="_blank";link.rel="noopener noreferrer";
            const stats=p.rating===null?"Not yet rated":"★ "+p.rating+" ("+p.reviews+" ratings)";
            li.append(link,el("small",null,stats+" · "+p.km+" km straight-line"),el("small",null,p.address));
            return li;
          }));
          places.hidden=false;barberStatus.textContent="Nearby barber recommendations are ready.";
        }else{barberStatus.textContent=result.note||"No ranked results here. Open Google Maps to widen the search.";}
      }catch{if(current===barberRequest)barberStatus.textContent="Live ratings are unavailable. Open Google Maps instead.";}
    }
    if(current===barberRequest)find.disabled=false;
  },()=>{
    if(current!==barberRequest)return;
    barberStatus.textContent="Couldn't get your location. Enter your area to find barbers.";
    find.disabled=false;
  },{enableHighAccuracy:false,timeout:10000,maximumAge:0});
});
