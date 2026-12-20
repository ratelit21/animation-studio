export const PEN_DISPLAY={width:.94,height:.702,bezelWidth:1.026,bezelHeight:.771,centerX:.012,surfaceZ:.021};
export const EDITOR={width:720,height:540,artRect:{x:186,y:12,w:344,h:516}};
const {width,height,artRect}=EDITOR;
export const DRAW_UV={left:artRect.x/width,right:(artRect.x+artRect.w)/width,bottom:1-(artRect.y+artRect.h)/height,top:1-artRect.y/height};
