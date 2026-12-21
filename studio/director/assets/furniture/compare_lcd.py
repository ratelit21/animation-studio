"""Numeric/visual LCD comparison with the actual G2 r2 assembly renders."""
from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageStat
here=Path(__file__).parent.resolve()
r2=here.parents[3]/'.project/evidence/g2'
d=here/'lcd-proof'
jobs={
'entry':((372,310,698,462),{'drawing':(466,350,525,375),'tool column':(627,341,648,364)}),
'desk':((220,185,820,504),{'drawing':(488,274,551,327),'tool column':(712,264,744,318)}),
}
result={}
for key,(crop,masks) in jobs.items():
    images=[Image.open(r2/f'{key}-r2.png').convert('RGB'),Image.open(d/f'{key}-lcd.png').convert('RGB')]
    output=Image.new('RGB',(2*(crop[2]-crop[0]),crop[3]-crop[1]+24),'#242522')
    drawer=ImageDraw.Draw(output)
    for i,im in enumerate(images):
        assert im.size==(1200,675),im.size
        w=crop[2]-crop[0]; output.paste(im.crop(crop),(i*w,24))
        drawer.text((12+i*w,6),['G2 r2   diffuse + emission','CURRENT   absorbing LCD'][i], fill='#e8e5d7')
    output.save(d/f'{key}-comparison.png')
    result[key]={n:{k:[round(v,1) for v in ImageStat.Stat(im.crop(box)).mean]
                    for k,im in zip(('r2','lcd'),images)} for n,box in masks.items()}
(d/'comparison.json').write_text(json.dumps(result,indent=2))
print(result)
