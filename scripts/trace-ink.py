"""Encode a pen-travel reveal from the existing registered line art. No external assets.
Run from project root: python3 scripts/trace-ink.py
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
alpha=np.array(Image.open(root/'public/assets/cc-lineart.png'))[:,:,3]
contours,_=cv2.findContours((alpha>16).astype(np.uint8),cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
# Head/face, hair, bodice, folds and finally boots: deliberate drawing order.
def region(c):
    p=c.reshape(-1,2); x,y=p.mean(axis=0)
    if y<230 and x>330: return 0
    if y<510 and x<400: return 1
    if y<520: return 2
    if y<850: return 3
    return 4
contours=sorted((c for c in contours if len(c)>1),key=lambda c:(region(c),cv2.boundingRect(c)[1],-cv2.arcLength(c,False)))
lengths=[cv2.arcLength(c,True) for c in contours];total=sum(lengths)
order=np.full(alpha.shape,255,np.uint8);travel=0
for contour in contours:
    points=contour.reshape(-1,2)
    for i in range(len(points)):
        a,b=points[i],points[(i+1)%len(points)]
        length=float(np.linalg.norm(b-a));steps=max(1,int(length/2))
        for step in range(steps):
            p=a+(b-a)*step/steps;q=a+(b-a)*(step+1)/steps
            value=1+int(252*(travel+length*(step+1)/steps)/total)
            cv2.line(order,tuple(np.rint(p).astype(int)),tuple(np.rint(q).astype(int)),value,7)
        travel+=length
coverage=np.mean(order[alpha>16]<255)
assert coverage>.999,coverage
Image.fromarray(order).save(root/'public/assets/cc-ink-order.png',optimize=True)
print(f'{len(contours)} pen paths; {travel:.0f}px travel; {coverage:.2%} line coverage')
