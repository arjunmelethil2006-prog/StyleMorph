const fields=[["shape","unsure","shapes","Face shape",35],["texture","unsure","textures","Hair texture",35],
  ["length","any","lengths","Hair length",20],["upkeep","any","upkeep","Maintenance",10]];
export function rankStyles(styles,rules,p){
  const active=fields.filter(([key,blank])=>p[key]&&p[key]!==blank);
  const total=active.reduce((n,field)=>n+field[4],0);
  if(!total)return null;
  return styles.map(style=>{
    const info=rules[style.slug]||{};
    const matches=active.filter(([key,,property])=>{
      const allowed=info[property];
      return Array.isArray(allowed)?allowed.includes(p[key]):allowed===p[key];
    });
    return {...style,fit:Math.round(100*matches.reduce((n,v)=>n+v[4],0)/total),
      reasons:matches.map(v=>v[3])};
  }).sort((a,b)=>b.fit-a.fit);
}
