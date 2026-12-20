// Two global stages. Colour is impossible until the line-art mask is complete.
// A wide soft brush advances only under real local motion. The final <0.5% of
// each mask is snapped to full coverage to avoid pixel-hunting at the edges.
export function createInkSurface(width,height,artworkAlpha){
  const pixels=new Uint8ClampedArray(width*height*4);
  const radius=Math.max(8,Math.round(Math.min(width,height)*.070));
  let phase='ink',covered=0;
  let total=0;for(const a of artworkAlpha)total+=a/255;total=total||1;
  function stroke(from,to){
    if(phase==='ready')return false;
    const ax=from.x*width,ay=(1-from.y)*height,bx=to.x*width,by=(1-to.y)*height;
    if(![ax,ay,bx,by].every(Number.isFinite))return false;
    const distance=Math.hypot(bx-ax,by-ay);
    if(distance<.05||distance>width*.32)return false;
    const channel=phase==='ink'?0:1,steps=Math.max(1,Math.ceil(distance/(radius*.22)));
    let changed=false;
    for(let step=0;step<=steps;step++){
      const cx=ax+(bx-ax)*step/steps,cy=ay+(by-ay)*step/steps;
      for(let y=Math.max(0,Math.floor(cy-radius));y<=Math.min(height-1,Math.ceil(cy+radius));y++){
        for(let x=Math.max(0,Math.floor(cx-radius));x<=Math.min(width-1,Math.ceil(cx+radius));x++){
          const i=y*width+x,a=artworkAlpha[i]/255;if(a===0)continue;
          const r=Math.hypot(x+.5-cx,y+.5-cy)/radius;if(r>=1)continue;
          const t=Math.max(0,Math.min(1,(1-r)/.28)),value=Math.round(255*t*t*(3-2*t)),p=i*4;
          if(value<=pixels[p+channel])continue;
          covered+=(value-pixels[p+channel])*a/255;
          pixels[p+channel]=value;pixels[p+3]=255;changed=true;
        }
      }
    }
    if(covered/total>=.995){
      for(let i=0;i<artworkAlpha.length;i++)if(artworkAlpha[i]){pixels[i*4+channel]=255;pixels[i*4+3]=255;}
      phase=channel===0?'color':'ready';covered=0;changed=true;
    }
    return changed;
  }
  return {pixels,stroke,radius,
    reset(){pixels.fill(0);covered=0;phase='ink';},
    get phase(){return phase;},
    get progress(){return phase==='ready'?1:Math.min(1,(phase==='color'?.5:0)+.5*covered/total);},
    hint(){
      const channel=phase==='ink'?0:1;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const i=y*width+x;if(artworkAlpha[i]>0&&pixels[i*4+channel]<250)return{x:(x+.5)/width,y:1-(y+.5)/height};
      }
      return{x:.5,y:.5};
    }
  };
}
