const tau=2*Math.PI;
const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
const mix=(a,b,t)=>a+(b-a)*t;
const bell=(x,centre,width)=>Math.exp(-(((x-centre)/width)**2));

// Upper width, cheek width, jaw width and vertical scale are independent.
export const HEADS=Object.freeze({
  oval:[.95,1,.86,1], round:[.99,1.10,1.03,.91], square:[1.02,1.05,1.10,.97],
  oblong:[.95,.94,.90,1.13], heart:[1.09,1.02,.72,1.01], diamond:[.89,1.10,.77,1.03],
});
// Different geometry, rather than six colors or poses of a single haircut.
export const CUTS=Object.freeze({
  "textured-quiff":{volume:.34, lift:.20, fade:.15, ripple:.039, drift:.20, trim:0, tight:0},
  "french-crop":{volume:.17, lift:.05, fade:.17, ripple:.031, drift:0, trim:.22, tight:0},
  "low-taper":{volume:.24, lift:.09, fade:.08, ripple:.041, drift:.13, trim:0, tight:0},
  "side-part":{volume:.20, lift:.11, fade:.05, ripple:.018, drift:.26, trim:0, tight:0, part:1},
  "crew-cut":{volume:.074, lift:.028, fade:.18, ripple:.013, drift:.02, trim:0, tight:0},
  "curly-taper":{volume:.255, lift:.095, fade:.04, ripple:.067, drift:.08, trim:.02, tight:1},
});
export const SKINS={warm:"#aa7153",fair:"#d39c7d",tan:"#915d40",deep:"#644231"};
export const HAIR={black:"#211618",brown:"#493025",auburn:"#6d3828",silver:"#766d6d"};

export function headDimensions(shape){
  return HEADS[shape]||HEADS.oval;
}

export function headPoint(shape, lat, angle){
  const [fore,cheek,jaw,height]=headDimensions(shape);
  const y=Math.sin(lat), r=Math.cos(lat), front=Math.cos(angle);
  const width=y>=0?mix(cheek,fore,clamp(y*2.5)):mix(cheek,jaw,clamp(-y*1.8));
  const xn=Math.sin(angle)*r, chin=Math.max(0,-y);
  const x=.83*width*xn*(1+.14*chin);
  const cheekBulge=.075*bell(y,-.16,.30)*front*front;
  const jawFront=.11*bell(y,-.79,.23)*Math.max(0,front)**4;
  const forehead=.075*bell(y,.43,.40)*Math.max(0,front)**3;
  // A shallower mid-face and fuller back of the skull than a circular ellipsoid.
  const z=(front>=0?.71:.86)*r*front + (front>0?cheekBulge+jawFront+forehead:0);
  return [x,(y+.07)*1.24*height,z];
}

export function hairEdge(slug,angle){
  const cut=CUTS[slug]||CUTS["low-taper"];
  const front=Math.cos(angle);
  // Broad forehead hairline, then a softer turn through the temples.
  const sweep=clamp((front-.13)/.58);
  const faceLine=sweep*sweep*(3-2*sweep);
  const temple=.055*bell(front,.7,.17);
  return -.23+.16*cut.fade + (.72-.68*cut.trim)*faceLine + temple
    -.125*Math.max(0,-front) -.019*Math.max(0,front)**10;
}

export function hairPoint(shape,slug,u,angle){
  const cut=CUTS[slug]||CUTS["low-taper"];
  const edge=hairEdge(slug,angle), lat=mix(edge,Math.PI/2,clamp(u));
  const [x,y,z]=headPoint(shape,lat,angle);
  const front=Math.max(0,Math.cos(angle));
  const top=clamp((u-.11)/.65);
  const envelope=Math.sin(Math.PI*clamp(u))**.62;
  const groove=cut.part?1-.70*bell(Math.sin(angle),-.63,.10)*envelope:1;
  const pattern=cut.tight?
    Math.sin(18*angle+15*u)*Math.cos(29*u-4*angle)+.49*Math.sin(29*angle-29*u):
    Math.sin(11*angle+18*u)*.6+Math.sin(21*angle-15*u)*.4;
  const base=.009+(.035-cut.fade*.10)*top;
  const lift=(cut.volume*top + cut.lift*front**2*envelope)*groove;
  const detail=cut.ripple*pattern*envelope*top;
  const outward=base+(lift+detail)*.42;
  return [x+Math.sin(angle)*Math.cos(lat)*outward+cut.drift*.25*envelope*front,
    y+(lift+detail)*Math.sin(clamp(u+.09)*Math.PI/2),
    z+Math.cos(angle)*Math.cos(lat)*outward+.025*front*envelope];
}

export function sampledSurface(fn, rows, columns){
  const positions=[], indices=[], tags=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
    const u=i/rows, a=j/columns*tau;
    positions.push(...fn(u,a));tags.push([u,a]);
  }
  for(let i=0;i<rows;i++)for(let j=0;j<columns;j++){
    const a=i*(columns+1)+j, b=a+columns+1;
    indices.push(a,a+1,b,b,a+1,b+1);
  }
  return {positions,indices,tags};
}

export function best3DStyle(styles, ranked){
  return (ranked||styles).find(s=>s.spin&&Object.hasOwn(CUTS,s.slug))||
    styles.find(s=>s.spin&&Object.hasOwn(CUTS,s.slug));
}
