const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const outline=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10];
export function estimate(points,w,h){
  if(points.length<455) throw new Error("Face landmarks incomplete.");
  const xy=i=>({x:points[i].x*w,y:points[i].y*h});
  const [l,r,n]=[234,454,1].map(xy), width=dist(l,r);
  if(width<Math.min(w,h)*.17) throw new Error("Move closer so your face fills more of the frame.");
  if(Math.abs(dist(n,l)-dist(n,r))/width>.24 || Math.abs(l.y-r.y)/width>.24)
    throw new Error("Face the camera straight on and keep your head level.");
  const height=dist(xy(10),xy(152))/width;
  const forehead=dist(xy(54),xy(284))/width;
  const jaw=dist(xy(172),xy(397))/width;
  let shape="oval";
  if(height>1.55) shape="oblong";
  else if(forehead>jaw+.22 && forehead>=.81) shape="heart";
  else if(forehead<.80 && jaw<.72 && height>=1.22) shape="diamond";
  else if(height<1.31 && jaw>=.78) shape="square";
  else if(height<1.24) shape="round";
  return {shape,height,forehead,jaw};
}
