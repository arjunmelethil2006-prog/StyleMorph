import {HEADS,CUTS,SKINS,HAIR,headDimensions,headPoint,hairPoint,sampledSurface} from "./avatar-geometry.mjs?v=1";

const engineURL="https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js";
const tau=Math.PI*2;
let engine;
const loadEngine=()=>engine||=(import(engineURL).catch(e=>{engine=null;throw e;}));

function createAvatar(THREE, shape, cut, skinTone, hairTone) {
  const figure=new THREE.Group();
  const V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const material=(color, opts={})=>new THREE.MeshStandardMaterial({color,roughness:.75,...opts});
  const skin=material(SKINS[skinTone]||SKINS.warm);
  const skinWarm=material(new THREE.Color(skin.color).lerp(new THREE.Color("#934f50"),.21));
  const lip=material(new THREE.Color(skin.color).lerp(new THREE.Color("#501f22"),.36));
  const jacket=material("#252733");
  const hairColour=new THREE.Color(HAIR[hairTone]||HAIR.black);
  const [fore,cheek,jaw,height]=headDimensions(shape);
  const sphere=new THREE.SphereGeometry(1,30,22);
  const oval=(m,x,y,z,sx,sy,sz,rotation=0)=>{
    const mesh=new THREE.Mesh(sphere,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    mesh.rotation.z=rotation;figure.add(mesh);return mesh;
  };
  function surface(data, m, colours){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(data.positions,3));
    if(colours)g.setAttribute("color",new THREE.Float32BufferAttribute(colours,3));
    g.setIndex(data.indices);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,m);figure.add(mesh);return mesh;
  }
  function line(points, radius, mat){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>V(...p)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,16,radius,6,false),mat);
    figure.add(mesh);
  }
  oval(jacket,0,-1.59,-.05,1.19,.40,.51);
  oval(skin,0,-1.14,-.075,.422,.57,.41);
  oval(jacket,0,-1.48,-.015,.48,.24,.45);
  surface(sampledSurface((u,a)=>headPoint(shape,(u-.5)*Math.PI,a),40,64),skin);
  for(const side of [-1,1]){
    const x=.81*cheek*side;
    oval(skin,x,-.12*height,-.015,.13,.263,.155,side*-.14);
    oval(skinWarm,x+side*.063,-.11*height,.084,.073,.151,.064,side*-.14);
    const eyeX=side*.292*cheek, Y=.166*height, z=.682;
    oval(skinWarm,eyeX,Y+.038,z+.003,.177,.087,.080);
    oval(material("#ece0d3"),eyeX,Y,z+.038,.133,.047,.072,side*.045);
    oval(material("#382b26"),eyeX+side*.005,Y,z+.103,.046,.045,.017);
    oval(material("#130e11"),eyeX+side*.005,Y,z+.114,.023,.027,.010);
    oval(material("#eeeeed"),eyeX-side*.007,Y+.012,z+.122,.007,.007,.004);
    const brow=material(hairColour);
    line([[eyeX-side*.15,Y+.113,z+.061],[eyeX,Y+.146,z+.068],[eyeX+side*.145,Y+.126,z+.011]],.019,brow);
    line([[eyeX-side*.129,Y+.008,z+.066],[eyeX,Y+.049,z+.104],[eyeX+side*.128,Y+.009,z+.057]],.007,lip);
  }
  oval(skin,0,-.018*height,.704,.120,.25,.150);
  oval(skin,0,-.175*height,.797,.123,.099,.130);
  for(const side of [-1,1]){
    oval(skinWarm,side*.093,-.225*height,.776,.059,.040,.070);
    oval(lip,side*.085,-.247*height,.817,.029,.011,.021);
  }
  line([[-.181,-.418*height,.665],[-.083,-.402*height,.727],[0,-.417*height,.738],
    [.085,-.403*height,.727],[.181,-.418*height,.665]],.015,lip);
  line([[-.116,-.434*height,.714],[0,-.451*height,.752],[.116,-.434*height,.714]],.016,skinWarm);

  const data=sampledSurface((u,a)=>hairPoint(shape,cut,u,a),44,101);
  const colors=[];
  for(const [u,a] of data.tags){
    const fade=CUTS[cut].fade, t=Math.min(1,u/(.15+fade*.85));
    const root=new THREE.Color(skin.color).lerp(hairColour,.49);
    const glint=.89+.08*Math.sin(a*13+u*28)+.055*Math.sin(a*29-u*42);
    const c=root.lerp(hairColour,t).multiplyScalar(glint);
    colors.push(c.r,c.g,c.b);
  }
  surface(data,material("#ffffff",{vertexColors:true,roughness:.68}),colors);

  // Thousands of short, curved highlights follow the surface rather than float like spikes.
  let seed=4231;
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const positions=[], strandColors=[];
  const preset=CUTS[cut];
  const push=(u,a)=>{
    const [x,y,z]=hairPoint(shape,cut,u,a);
    positions.push(x*1.005,y+.004,z*1.006);
    const colour=hairColour.clone().lerp(new THREE.Color("#c6aa8e"),.065+rng()*.105);
    strandColors.push(colour.r,colour.g,colour.b);
  };
  for(let n=0;n<2600;n++){
    const u=.04+.94*rng(), a=tau*rng(), length=.015+rng()*(preset.volume+.03)*.20;
    if(preset.part&&Math.abs(Math.sin(a)+.63)<.035&&u>.22)continue;
    const flow=(preset.drift>.20?1:.44)*(a>Math.PI?-1:1);
    for(let j=0;j<3;j++){
      const k=j/3,l=(j+1)/3;
      const offset=t=>flow*t*length + (preset.tight?Math.sin(t*Math.PI*2+n)*.024:0);
      push(Math.min(.995,u+k*length),a+offset(k));
      push(Math.min(.995,u+l*length),a+offset(l));
    }
  }
  const strands=new THREE.BufferGeometry();
  strands.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  strands.setAttribute("color",new THREE.Float32BufferAttribute(strandColors,3));
  figure.add(new THREE.LineSegments(strands,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.30,depthWrite:false})));
  return figure;
}

export function connectAvatar(dialog, styles){
  const stage=dialog.querySelector(".avatar-stage"), status=dialog.querySelector("#avatar-status");
  const cut=dialog.querySelector("#avatar-cut"), shape=dialog.querySelector("#avatar-shape");
  const skin=dialog.querySelector("#avatar-skin"), hair=dialog.querySelector("#avatar-hair");
  const play=dialog.querySelector("#avatar-play");
  const controls=dialog.querySelector("#avatar-controls");
  const bySlug=new Map(styles.filter(s=>s.spin&&Object.hasOwn(CUTS,s.slug)).map(s=>[s.slug,s]));
  for(const s of bySlug.values())cut.add(new Option(s.name,s.slug));
  let T, renderer, scene, camera, figure, resize, renderFrame=0, last=0, turn=0, pitch=0;
  let running=false, pointer=null, revision=0, changedFromPhoto=false, sourceShape="", onStyle;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  function updateButtons(){
    play.textContent=running?"Pause rotation":"Play rotation";
    play.setAttribute("aria-pressed",String(running));
  }
  function animate(time){
    renderFrame=0;
    if(!renderer||!dialog.open)return;
    if(running&&last)turn+=(Math.min(50,time-last)/1000)*.66;
    last=time;
    if(figure){figure.rotation.y=turn;figure.rotation.x=pitch;}
    renderer.render(scene,camera);
    if(running)invalidate();
  }
  function invalidate(){if(!renderFrame&&renderer)renderFrame=requestAnimationFrame(animate);}
  function resizeCanvas(){
    if(!renderer)return;
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.position.z=(w/h<.85?6.35:5.8);
    camera.updateProjectionMatrix();invalidate();
  }
  function disposeFigure(){
    if(!figure)return;
    const geometries=new Set(), materials=new Set();
    figure.traverse(n=>{if(n.geometry)geometries.add(n.geometry);if(n.material)materials.add(n.material);});
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    scene.remove(figure);figure=null;
  }
  function redraw(){
    if(!renderer)return;
    disposeFigure();
    const selected=bySlug.get(cut.value);
    figure=createAvatar(T,shape.value,cut.value,skin.value,hair.value);
    scene.add(figure);
    onStyle?.(selected);
    dialog.querySelector("#avatar-model-title").textContent=selected.name;
    const label=shape.selectedOptions[0].textContent;
    dialog.querySelector("#avatar-shape-source").textContent=
      sourceShape===shape.value&&!changedFromPhoto ? label+" · estimated from photo" : label+" · selected face shape";
    stage.setAttribute("aria-label",selected.name+" on a stylized "+label.toLowerCase()+" face");
    status.textContent="";
    invalidate();
  }
  function pause(){running=false;last=0;updateButtons();}
  function reset(){turn=0;pitch=0;pause();resizeCanvas();}
  function clean(){
    revision++;
    pause();cancelAnimationFrame(renderFrame);renderFrame=0;pointer=null;
    resize?.disconnect();resize=null;
    if(renderer){
      disposeFigure();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
      renderer=null;scene=null;camera=null;
    }
  }
  dialog.addEventListener("close",()=>{if(!dialog.open)clean();});
  play.addEventListener("click",()=>{running=!running;last=0;updateButtons();invalidate();});
  dialog.querySelector("#avatar-front").addEventListener("click",reset);
  dialog.querySelector("#avatar-left").addEventListener("click",()=>{pause();turn-=tau/8;invalidate();});
  dialog.querySelector("#avatar-right").addEventListener("click",()=>{pause();turn+=tau/8;invalidate();});
  shape.addEventListener("change",()=>{changedFromPhoto=true;redraw();});
  for(const control of [cut,skin,hair])control.addEventListener("change",redraw);
  stage.addEventListener("pointerdown",e=>{
    if(!renderer||!e.isPrimary||e.button!==0)return;
    pause();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,turn,pitch};
    stage.setPointerCapture(e.pointerId);stage.classList.add("is-grabbing");
  });
  stage.addEventListener("pointermove",e=>{
    if(pointer?.id!==e.pointerId)return;
    turn=pointer.turn+(e.clientX-pointer.x)*.013;
    pitch=Math.max(-.38,Math.min(.38,pointer.pitch+(e.clientY-pointer.y)*.007));
    invalidate();
  });
  for(const evt of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(evt,()=>{
    pointer=null;stage.classList.remove("is-grabbing");
  });
  stage.addEventListener("keydown",e=>{
    if(!renderer||!["ArrowLeft","ArrowRight","Home"].includes(e.key))return;
    e.preventDefault();
    if(e.key==="Home")reset();
    else {pause();turn+=(e.key==="ArrowLeft"?-1:1)*tau/8;invalidate();}
  });
  reduced.addEventListener("change",e=>{if(e.matches)pause();});
  return async (style, {face,fromPhoto,styleChanged}={})=>{
    if(!bySlug.has(style.slug))return false;
    clean();
    const run=revision;
    cut.value=style.slug;
    shape.value=Object.hasOwn(HEADS,face)?face:"oval";
    sourceShape=fromPhoto?face:"";changedFromPhoto=false;onStyle=styleChanged;
    onStyle?.(style);
    dialog.querySelector("#avatar-model-title").textContent=style.name;
    dialog.querySelector("#avatar-shape-source").textContent="";
    controls.disabled=true;
    status.textContent="Loading the 3D model…";
    if(!dialog.open)dialog.showModal();
    try{
      T=await loadEngine();
      if(run!==revision||!dialog.open)return false;
      renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"low-power"});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
      renderer.domElement.setAttribute("aria-hidden","true");
      stage.append(renderer.domElement);
      renderer.domElement.addEventListener("webglcontextlost",e=>{
        e.preventDefault();if(run!==revision)return;
        clean();controls.disabled=true;
        status.textContent="3D rendering stopped on this device. Reopen to retry, or use the barber sheet.";
      });
      scene=new T.Scene();
      camera=new T.PerspectiveCamera(36,1,.1,50);
      camera.position.set(0,.18,5.8);camera.lookAt(0,-.13,0);
      scene.add(new T.HemisphereLight("#fff1df","#545571",2.12));
      const light=(color,power,x,y,z)=>{
        const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);
      };
      light("#ffe5ca",3.18,3.3,4,4.8);light("#b4c7ff",1.08,-4,1,2);
      light("#ffb260",2.88,-3,3,-4);
      resize=new ResizeObserver(resizeCanvas);resize.observe(stage);
      turn=0;pitch=0;last=0;running=!reduced.matches;updateButtons();
      resizeCanvas();redraw();controls.disabled=false;
      return true;
    }catch{
      if(run===revision){
        clean();controls.disabled=true;
        status.textContent="3D is unavailable. Check your connection and browser’s WebGL support, or open the barber sheet.";
      }
      return false;
    }
  };
}
