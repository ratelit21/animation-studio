"""Extract approved art locally; no external service or regenerated imagery.
Run from the project root: python3 scripts/extract-art.py
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets'; OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'design/approved'

# Hand-traced silhouettes initialize GrabCut. Only a narrow edge band is uncertain.
standing=[(797,112),(830,119),(854,137),(868,161),(872,190),(868,218),(882,245),(898,272),(932,305),(963,345),(978,381),(978,411),(960,402),(963,442),(981,493),(1003,538),(1007,576),(976,609),(965,625),(1019,780),(982,813),(961,819),(925,800),(927,839),(954,868),(960,881),(942,889),(906,885),(875,874),(840,876),(808,875),(798,895),(774,914),(745,917),(725,908),(723,880),(708,886),(666,860),(620,821),(644,738),(668,651),(647,630),(636,597),(642,557),(660,514),(659,475),(645,485),(631,524),(608,558),(579,560),(556,532),(562,564),(541,565),(518,548),(503,524),(488,512),(474,518),(449,494),(440,471),(449,439),(433,408),(427,380),(433,350),(456,322),(490,297),(548,272),(603,247),(649,227),(693,196),(725,162),(747,133),(774,116)]
bowing=[(833,137),(867,142),(900,158),(922,185),(926,220),(918,255),(914,276),(923,302),(946,338),(970,383),(974,425),(987,461),(1002,490),(1012,525),(1014,550),(1002,565),(1005,590),(1027,727),(1025,771),(1004,797),(978,821),(939,848),(924,848),(905,802),(891,821),(883,857),(880,888),(863,908),(833,914),(811,910),(801,894),(797,880),(771,881),(746,868),(726,855),(726,819),(705,799),(683,790),(647,853),(622,848),(578,801),(548,767),(545,738),(580,642),(610,567),(607,553),(594,541),(588,522),(567,561),(547,569),(519,557),(493,538),(476,522),(463,502),(457,476),(447,447),(453,419),(466,395),(487,365),(515,340),(550,316),(604,290),(658,266),(699,241),(740,213),(773,180),(800,151)]

def cut(name,filename,polygon):
    rgb=np.array(Image.open(SRC/filename).convert('RGB'))
    mask=np.zeros(rgb.shape[:2],np.uint8)
    cv2.fillPoly(mask,[np.array(polygon,np.int32)],1)
    inner=cv2.erode(mask,np.ones((9,9),np.uint8))
    outer=cv2.dilate(mask,np.ones((15,15),np.uint8))
    gc=np.zeros(mask.shape,np.uint8)
    gc[outer==1]=cv2.GC_PR_BGD
    gc[mask==1]=cv2.GC_PR_FGD
    hsv0=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV)
    green=(hsv0[:,:,0]>23)&(hsv0[:,:,0]<48)&(hsv0[:,:,1]>65)
    neutral=(hsv0[:,:,1]<62)&(hsv0[:,:,2]>110)
    dark=(hsv0[:,:,2]<92)
    gc[(inner==1)&(green|neutral|dark)]=cv2.GC_FGD
    skin_polys = ([[(768,174),(777,164),(787,169),(787,153),(808,161),(824,157),(839,167),(850,159),(857,172),(855,196),(848,210),(820,212),(800,203),(784,187),(776,194)],[(791,204),(820,211),(821,222),(798,217)],[(706,488),(738,493),(739,511),(733,515),(734,528),(728,535),(724,524),(718,520),(713,526),(705,518)],[(950,500),(966,504),(976,529),(967,548),(955,554),(956,534),(948,519)]] if name=='cc-standing' else [[(813,213),(821,216),(826,233),(837,225),(858,235),(880,231),(891,238),(881,251),(860,266),(845,260),(829,248),(820,236)],[(606,511),(637,498),(648,511),(643,531),(633,535),(625,553),(616,562),(611,549),(605,535)],[(969,503),(989,503),(1004,515),(1014,538),(1008,548),(1003,534),(998,533),(1000,554),(991,558),(990,543),(978,533)]])
    for points in skin_polys: cv2.fillPoly(gc,[np.array(points,np.int32)],cv2.GC_FGD)
    cv2.grabCut(cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),gc,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
    alpha=np.where((gc==1)|(gc==3),255,0).astype(np.uint8)
    # Hair gaps are paper, recognizable by near-uniform warm chroma. Keep garment safe.
    hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV)
    yy,xx=np.indices(alpha.shape)
    hair_zone=(xx<680)&(yy<480)&(yy>245)
    paper=(hsv[:,:,0]<19)&(hsv[:,:,1]<125)&(hsv[:,:,2]>125)
    alpha[hair_zone & paper]=0
    alpha=cv2.GaussianBlur(alpha,(3,3),.45)
    rgba=np.dstack((rgb,alpha))
    # Identical shared canvas and foot registration for both poses.
    canvas=Image.fromarray(rgba).crop((400,100,1050,930)).resize((780,996),Image.Resampling.LANCZOS)
    canvas.save(OUT/(name+'.png'),optimize=True)

cut('cc-standing','03-tablet-shared-bridge.png',standing)
cut('cc-curtsy','04-tablet-curtsy.png',bowing)

# Rectify the physical surfaces from the approved desk image into reusable textures.
rgb=np.array(Image.open(SRC/'02-studio-desk-program-contacts.png').convert('RGB'))
def surface(name,quad,size):
    w,h=size
    transform=cv2.getPerspectiveTransform(np.float32(quad),np.float32([(0,0),(w,0),(w,h),(0,h)]))
    target=cv2.warpPerspective(rgb,transform,(w,h))
    Image.fromarray(target).save(OUT/(name+'.webp'),quality=94)
surface('monitor',[(284,160),(664,192),(667,382),(284,377)],(1000,540))
surface('program',[(124,605),(380,614),(352,887),(26,894)],(600,800))
surface('contacts',[(1265,640),(1456,640),(1526,819),(1314,829)],(500,600))
surface('sketches',[(760,2),(1065,0),(1070,302),(758,307)],(720,720))
# Rainy window comes from an unobstructed region of the approved workshop.
Image.fromarray(rgb[0:420,8:270]).resize((512,1024),Image.Resampling.LANCZOS).save(OUT/'rain-window.webp',quality=92)
# Paper sampled from the tablet, with no character, ink or frame in the sample.
paper=rgb[450:750,515:635]
paper=cv2.resize(paper,(512,512),interpolation=cv2.INTER_CUBIC)
paper=np.concatenate((paper,np.flip(paper,axis=1)),axis=1)
paper=np.concatenate((paper,np.flip(paper,axis=0)),axis=0)
Image.fromarray(paper).save(OUT/'paper.webp',quality=92)

# Landmarks in original image coordinates; one shared topology will morph both poses.
pairs=[
 ((400,100),(400,100)),((1050,100),(1050,100)),((1050,930),(1050,930)),((400,930),(400,930)),
 # Head, eyes, nose, jaw, neck, collar: correspondence follows anatomy, not canvas position.
 ((797,113),(843,138)),((864,157),(927,201)),((827,154),(881,218)),
 ((809,167),(844,229)),((850,164),(885,242)),((857,185),(880,252)),
 ((843,192),(867,258)),((844,209),(852,270)),((776,179),(809,217)),
 ((809,228),(835,286)),((816,242),(836,308)),((757,144),(797,167)),
 # Torso, shoulder seams and three points along the belt.
 ((749,257),(756,280)),((873,268),(905,308)),((784,325),(778,369)),
 ((818,321),(820,374)),((868,311),(868,366)),((788,377),(771,431)),
 ((824,406),(816,464)),((870,386),(861,419)),
 # Arms, cuffs and hands.
 ((745,314),(738,337)),((718,386),(695,419)),((666,470),(594,485)),
 ((765,507),(712,529)),((715,512),(629,536)),
 ((910,400),(921,425)),((935,481),(925,509)),((994,517),(1008,566)),((970,530),(991,534)),
 # Legs and boots: preserve left/right ordering through the overlapping final stance.
 ((802,610),(801,613)),((876,610),(830,624)),
 ((765,795),(746,799)),((902,799),(814,803)),
 ((739,876),(741,845)),((751,899),(783,872)),((887,855),(812,886)),((946,877),(847,908)),
 # Lifted coat hems, the gesture that makes this a curtsy.
 ((750,555),(677,587)),((620,821),(548,740)),((709,866),(646,849)),
 ((797,800),(707,794)),((937,610),(988,610)),((1019,780),(1025,768)),((978,814),(930,846)),
 # Major hair masses and the independent outer strands.
 ((697,208),(712,236)),((601,268),(611,295)),((493,316),(515,356)),
 ((445,391),(467,432)),((487,485),(486,516)),((555,548),(551,561)),
 ((621,494),(616,513)),((905,306),(920,327)),((966,379),(963,400)),((970,416),(973,440)),
]
a=[p[0] for p in pairs];b=[p[1] for p in pairs]
a=np.array([((x-400)/650,(y-100)/830) for x,y in a],np.float32)
b=np.array([((x-400)/650,(y-100)/830) for x,y in b],np.float32)
# Use only correspondences whose shared triangulation stays non-folding.
# Border vertices stay fixed, so the transparent canvas and the paper cannot move.
for attempt in range(12):
    mid=(a+b)/2
    sub=cv2.Subdiv2D((0,0,1002,1002))
    for p in mid:sub.insert(tuple(p*1000+.5))
    faces=[]
    for t in sub.getTriangleList():
        ids=[int(np.argmin(np.sum((mid*1000+.5-p)**2,axis=1))) for p in t.reshape(3,2)]
        if len(set(ids))==3:faces.append(ids)
    def signed(face,points):
        p=points[face];u=p[1]-p[0];v=p[2]-p[0];return u[0]*v[1]-u[1]*v[0]
    for face in faces:
        if signed(face,mid)<0:face[1],face[2]=face[2],face[1]
    bad=[f for f in faces if any(signed(f,(1-t)*a+t*b)<0.000001 for t in np.linspace(0,1,51))]
    if not bad:break
    candidates={i for f in bad for i in f if i>3}
    # Prefer removing a hem/foot detail rather than distorting face or hand landmarks.
    candidates=sorted(candidates,key=lambda i:float(mid[i,1]),reverse=True)
    drop=candidates[0]
    a=np.delete(a,drop,axis=0);b=np.delete(b,drop,axis=0)
assert not bad,'Morph topology folds'
tri=[i for face in faces for i in face]
import json
(OUT/'cc-morph.json').write_text(json.dumps({'standing':a.tolist(),'curtsy':b.tolist(),'indices':tri},separators=(',',':')))
print('Extracted artwork, document covers, monitor, rainy window and shared morph landmarks.')
# Line art shares exactly the standing pose and registration, including the alpha mask.
art=np.array(Image.open(OUT/'cc-standing.png'))
gray=cv2.cvtColor(art[:,:,:3],cv2.COLOR_RGB2GRAY)
edges=cv2.Canny(gray,45,115)
edges=cv2.dilate(edges,np.ones((2,2),np.uint8))
line=np.zeros_like(art);line[:,:,:3]=[133,65,56]
line[:,:,3]=(edges.astype(np.float32)/255*art[:,:,3]).astype(np.uint8)
Image.fromarray(line).save(OUT/'cc-lineart.png',optimize=True)
# Signed distance mattes interpolate a single silhouette rather than two ghosted outlines.
for name in ['cc-standing','cc-curtsy']:
    alpha=np.array(Image.open(OUT/(name+'.png')))[:,:,3]
    inside=(alpha>127).astype(np.uint8)
    distance=cv2.distanceTransform(inside,cv2.DIST_L2,5)-cv2.distanceTransform(1-inside,cv2.DIST_L2,5)
    encoded=np.clip((distance/64+.5)*255,0,255).astype(np.uint8)
    Image.fromarray(encoded).save(OUT/(name+'-distance.png'),optimize=True)
