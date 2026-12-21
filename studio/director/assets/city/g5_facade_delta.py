"""Small targeted acceptance candidate: upper occupied floors of the right-hand stack, and the rear annex.
Does not auto-change city.py. Source module remains separately reproducible until director signs off.
"""
def patched(s):
 def swap(a,b):
  nonlocal s
  assert s.count(a)==1,a[:100]
  s=s.replace(a,b)
 swap('    def projection(g,bx,by,bz,seed):','''    from pathlib import Path
    def facade_image(n,stem,glow=1.0,rough=.63):
        return texture(M(n,"ffffff",rough,.07,glow),stem+".jpg",glow=glow)
    glaze=[facade_image("reflective split sash "+str(i),"glaze-select-"+str(i),.87,.25+i*.045) for i in range(3)]
    unlit_back=facade_image("one unlit upper apartment ambient back","fluoro-room-g5",.54,.87)
    linen_dim=M("soft folded cool woven screen","455a67",.83,e=.45)
    ceramic_patch=texture(M("right weathered plaster","ffffff",.78,e=.57),"facade-mid-g5.jpg","concrete-tile-nor-gl-1k.jpg",.57)
    edge_shadow=M("weathered galvanized balcony ledge","5a6c76",.58,.18,.43)
    joint_shadow=M("weathered drip-line and frame channel","33485a",.64,.15,.46)
    awning=M("smoky polycarbonate night awning","536678",.36,.06,.52)
    glass_bar=M("anodized graphite in oblique sash","616d76",.45,.20,.42)
    roof_tone=M("satin rolled zinc with sky fill","546679",.62,.21,.56)
    roofs=M("stained weathered plaster upper return","526272",.8,e=.49)
    prickle=M("small sodium airside practical","caa379",.65,e=.82)
    def projection(g,bx,by,bz,seed):''')
 swap('        settle=kind!="annex"','''        settle=kind!="annex"
        hero=kind=="stack" and variant=="a"
        upper_annex=g=="04_airlight_east" and variant=="a"
        if hero:
            face=ceramic_patch
        if upper_annex:
            face=roofs''')
 swap('        if kind=="stack": light_index[n-1,2]=3;light_index[n-1,4]=2','''        if kind=="stack": light_index[n-1,2]=3;light_index[n-1,4]=2
        if kind=="stack" and variant=="a":
            light_index[n-1,1]=0
            light_index[n-2,3]=2
            light_index[n-2,4]=4
        if g=="04_airlight_east" and variant=="a":
            light_index[n-1,2]=3
            light_index[n-1,4]=2
            light_index[n-2,3]=0''')
 swap('                    gm=glass[(f+i+seed)%len(glass)];B(gm,bx,yFrame+.09,zo,span-.11,.048,frameH-.083)','''                    gm=glass[(f+i+seed)%len(glass)]
                    if (hero and f>=n-2) or (upper_annex and f>=n-2):
                        # Reflected sky/roof geometry of adjacent buildings in
                        # split sashes: use authored graded reflected radiance,
                        # never carry the distant photo onto the middle plane.
                        xf=bt+.048;xr=en-.048
                        xk=bx+((i%3)-1)*span*.09
                        unfurnished_detail=hero and f==n-1 and i==3
                        for q,(xl,xr) in enumerate(((xf,xk-.016),(xk+.016,xr))):
                            yy=yFrame+.061+q*.015;hh=frameH*.472
                            if xr<=xl: continue
                            if unfurnished_detail and q==1:
                                # Keep the left pane reflecting the city. Through
                                # the second pane see cool spill on the real rear
                                # wall and a fold of linen, not another light.
                                yy=yFrame+.28
                                P(unlit_back,[(xl,yy,zo-hh),(xr,yy,zo-hh),(xr,yy,zo+hh),(xl,yy,zo+hh)],[(0,0),(1,0),(1,1),(0,1)])
                                for k in range(5):
                                    cxn=xr-(xr-xl)*(.08+.059*k)
                                    B(linen_dim if k%2 else blueblind,cxn,yFrame+.136+(k%2)*.019,zo+(k%3)*.008,(xr-xl)*.081,.039,frameH*.905)
                                B(glass_bar,xl+(xr-xl)*.29,yFrame+.16,zo-hh+.075,(xr-xl)*.38,.078,.073)
                            else:
                                P(glaze[(i+f+q)%3],[(xl,yy,zo-hh),(xr,yy,zo-hh),(xr,yy,zo+hh),(xl,yy,zo+hh)],[(0,0),(1,0),(1,1),(0,1)])
                        B(glass_bar,xk,yFrame-.038,zo,.027,.059,frameH-.038)
                        B(glass_bar,bx,yFrame-.016,zo-frameH*.28,span-.080,.043,.018)
                        if (i+f)%3==0:
                            # One tilted vent leaf; catches grazing luminance.
                            P(awning,[(bt+.072,yFrame-.016,zo+.08),(en-.072,yFrame-.016,zo+.08),(en-.072,yFrame+.04,zo+frameH*.41),(bt+.072,yFrame+.04,zo+frameH*.41)])
                    else:
                        B(gm,bx,yFrame+.09,zo,span-.11,.048,frameH-.083)''')
 swap('                if balc:\n                    bd=','''                if hero and (f>=n-2):
                    # Working wall equipment and rain details along the actual
                    # two occupied layers. Translation and normals are real.
                    if i==3 or (i==1 and f==n-2):
                        wx=bx+span*.43;zv=zo+frameH*.24
                        B(joint_shadow,wx,-.012,zv,.120,.057,.206)
                        B(edge_shadow,wx,-.063,zv+.077,.153,.132,.025)
                        for t in range(5): B(edge_shadow,wx,-.046,zv-.067+t*.036,.091,.022,.010)
                        R(joint_shadow,(wx,-.039,zv-.102),(wx+.076,-.049,zv-.183),.010,5)
                    if i in (1,4) and f==n-1:
                        B(edge_shadow,bx,-.098,zo+frameH*.493,span+.16,.215,.055)
                        P(awning,[(bt-.08,-.22,zo+frameH*.494),(en+.08,-.22,zo+frameH*.494),(en+.08,.047,zo+frameH*.543),(bt-.08,.047,zo+frameH*.543)])
                        for v in (.23,.70):
                            xx=bt+span*v
                            R(joint_shadow,(xx,-.18,zo+frameH*.506),(xx,.062,zo+frameH*.57),.009,5)
                    if f==n-1 and i==1:
                        B(prickle,bx-span*.34,.10,zo+frameH*.373,.103,.071,.032)
                if balc:
                    bd=''')
 swap('                    if (i+f+seed)%4==0:\n                        B(slate,','''                    if hero and f>=n-2 and i%2==0:
                        # Some apartments feature different balcony screens and
                        # slat spacing, not the same door repeated over a blank wall.
                        g0=fl+sill+.32
                        for xx in range(9):B(edge_shadow if xx in (0,8) else joint_shadow,bx+span*(xx/8-.5),-bd+.095,g0,.023,.024,.424)
                        B(glass_bar,bx,-bd+.089,g0+.223,span+.093,.057,.029)
                        B(edge_shadow,bx,-bd+.114,g0-.20,span+.090,.044,.032)
                    elif (i+f+seed)%4==0:
                        B(slate,''')
 swap('            B(face,0,.050,roof+.125,w,.13,.228)\n            B(flashing,0,.048,roof+.238,w+.062,.171,.035)','''            if hero:
                # The concrete apron is cut back in separate maintenance
                # bays; a darker continuous bottom holds the structure.
                B(ceramic_patch,0,.034,roof+.089,w,.14,.141)
                for k,split in enumerate((-.365,-.111,.165,.381)):
                    width=(.23,.26,.23,.17)[k]*w; xx=w*split
                    B(roofs,xx,.084,roof+.167,width,.151,.105 if k%2 else .137)
                    B(roof_tone,xx,.048,roof+.225-(k%2)*.016,width+.032,.163,.025)
                    for joint in (-1,1):
                        B(joint_shadow,xx+joint*(width*.5-.023),-.009,roof+.134,.016,.027,.105)
                B(awning,w*.11,.421,roof+.25,w*.31,.144,.171)
                B(edge_shadow,w*.11,.372,roof+.335,w*.34,.176,.045)
                for strip in (-.185,-.10,.105,.156):
                    x=w*strip
                    R(joint_shadow,(x,-.057,roof+.07),(x,.105,roof+.325),.017,6)
            else:
                B(face,0,.050,roof+.125,w,.13,.228)
                B(flashing,0,.048,roof+.238,w+.062,.171,.035)''')
 swap('        B(pale,w*.23,d*.33,roof+.23,w*.17,d*.17,.46)','''        B(edge_shadow if hero else pale,w*.23,d*.33,roof+.23,w*.17,d*.17,.46)
        if hero or upper_annex:
            # Fitted rooftop service gear at two Y distances to give genuine
            # parallax with the aperture and with the distant city.
            B(roofs,w*.33,d*.61,roof+.34,w*.212,d*.298,.68)
            B(roof_tone,w*.33,d*.61,roof+.676,w*.231,d*.33,.050)
            for k in range(7):
                B(joint_shadow,w*.33,d*.443,roof+.155+.064*k,w*.154,.023,.022)
            for x in (-w*.23,w*.255):
                R(edge_shadow,(x,d*.29,roof+.16),(x,d*.29,roof+.46),.055,8)
                R(roof_tone,(x,d*.29,roof+.46),(x,d*.29,roof+.49),.071,8)
            B(prickle,-w*.025,d*.45,roof+.505,.058,.068,.033)
            if upper_annex:
                B(haze[1],-w*.31,d*.47,roof+.36,w*.18,d*.24,.52)
                for u in (-.33,-.28):
                    R(roof_tone,(w*u,d*.39,roof+.14),(w*u,d*.39,roof+.616),.015,6)''')
 return s

if __name__=="__main__":
 from pathlib import Path
 import sys
 p=Path(__file__).resolve().parents[2]/"city.py"
 result=patched(p.read_text())
 if sys.argv[1:] == ["--approve-and-install"]:
  p.write_text(result)
 elif sys.argv[1:]:
  raise SystemExit("Known optional flag: --approve-and-install")
 else:
  compile(result,str(p),"exec")
  print("Patch anchors and syntax verified; city.py untouched.")
