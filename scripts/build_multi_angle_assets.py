"""Build six-angle alpha cutouts from existing synthetic model contact sheets."""
import json
from pathlib import Path
from sys import argv

import mediapipe as mp
import numpy as np
from PIL import Image

angles = ("front", "left-front", "left-rear", "back", "right-rear", "right-front")
styles = ("textured-quiff","french-crop","low-taper","side-part","crew-cut","curly-taper")
target = Path("static/multi-cuts")
target.mkdir(parents=True, exist_ok=True)
vision = mp.tasks.vision
opts = vision.ImageSegmenterOptions(
    base_options=mp.tasks.BaseOptions(model_asset_path=argv[1]),
    output_confidence_masks=True,
    output_category_mask=True,
)
meta = {}
with vision.ImageSegmenter.create_from_options(opts) as segmenter:
    for slug in styles:
        with Image.open(f"static/spins/{slug}.webp") as ref:
            w,h = ref.width//3, ref.height//2
            row = {}
            atlas = Image.new("RGBA", (384*6,384))
            for index, angle in enumerate(angles):
                x,y = (index%3)*w,(index//3)*h
                rgb = np.asarray(ref.crop((x,y,x+w,y+h)).convert("RGB"))
                result = segmenter.segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
                hair = result.confidence_masks[1].numpy_view().squeeze()
                alpha=np.clip((hair-.39)/.47,0,1)
                alpha=alpha*alpha*(3-2*alpha)
                alpha[int(h*.67):]=0
                ys,xs=np.nonzero(alpha>.55)
                if len(ys)<.016*w*h:
                    raise RuntimeError(f"Bad matte: {slug}, {angle}")
                left,right=np.quantile(xs,[.02,.98])
                top,bottom=np.quantile(ys,[.03,.97])
                xm=(left+right)/2
                ym=top+(bottom-top)*(.72 if angle in {"front","left-front","right-front"} else .80)
                s=384/w
                tint=np.median(rgb[alpha>.80],axis=0).round().astype(int).tolist()
                rgba=np.dstack((rgb,np.round(alpha*255).astype(np.uint8)))
                sprite=Image.fromarray(rgba).resize((384,384),Image.Resampling.LANCZOS)
                atlas.paste(sprite,(index*384,0))
                row[angle]={"frame":index,"x":round(xm*s,2),"y":round(ym*s,2),
                            "width":round((right-left)*s,2),"tint":tint}
            atlas.save(target/(slug+".webp"),quality=88,method=6)
            meta[slug]=row
            print(slug,target.joinpath(slug+".webp").stat().st_size)
Path("static/multi-assets.mjs").write_text("// Generated angle metadata.\nexport const ASSETS = "+json.dumps(meta,indent=2)+";\n")
