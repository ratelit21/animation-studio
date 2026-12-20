export const PEN_DISPLAY={width:.81,height:.455,nibGap:.00035};
export const EDITOR={width:1440,height:810,artRect:{x:480,y:42,w:480,h:720}};
const {width,height,artRect}=EDITOR;
export const DRAW_UV={left:artRect.x/width,right:(artRect.x+artRect.w)/width,bottom:1-(artRect.y+artRect.h)/height,top:1-artRect.y/height};
