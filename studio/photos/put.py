# Places the Tide & Timber logo on AI-generated blanks (made through Figma).
# Run here with wordmark.png and mark.png, rendered from backend/src/scripts/demo/*.svg.
import numpy as np
from PIL import Image, ImageFilter
def alpha(n):
    return np.asarray(Image.open(n+'.png').convert('RGBA'))[...,3]/255.
def place(photo, art, fn, colour, keep, amount, out, blur=.5):
    """fn maps picture x,y to artwork u,v (0..1)."""
    im=np.asarray(Image.open(photo).convert('RGB'))/255.; H,W=im.shape[:2]
    y,x=np.mgrid[0:H*3,0:W*3]/3.; u,v=fn(x,y)
    ah,aw=art.shape; ok=(u>=0)&(u<1)&(v>=0)&(v<1); m=np.zeros_like(u)
    m[ok]=art[(v[ok]*ah).astype(int),(u[ok]*aw).astype(int)]
    m=m.reshape(H,3,W,3).mean((1,3)); m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur)))/255.
    lin=im**2.2; lum=lin@[.2126,.7152,.0722]
    soft=np.asarray(Image.fromarray((np.clip(lum,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(30)))/255.
    ref=np.median(lum[m>.5]); shade=(lum/ref)          # folds, dirt, falloff
    paint=np.array(colour)**2.2*np.clip(shade,.2,2)[...,None]**keep
    a=(m*amount)[...,None]; o=lin*(1-a)+paint*a
    Image.fromarray((np.clip(o,0,1)**(1/2.2)*255).astype('uint8')).save(out,quality=93)
w=alpha('wordmark'); k=alpha('mark'); print(w.shape,k.shape)
# shop: fascia lies almost flat to the camera
def shop(x,y):
    W=560; H=W*176/949; cx=630; cy=229.5-(x-630)*.0062
    return (x-cx)/W+.5,(y-cy)/H+.5
place('shop.jpg',w,shop,(.80,.76,.66),.8,.95,'shop-brand.jpg')
# cup: wraps a cylinder that narrows, seen slightly from above
def cup(x,y):
    cx=376-(y-720)*.004; r=170-(y-585)*.085; s=np.clip((x-cx)/r,-.98,.98); th=np.arcsin(s)
    yy=y-10*(np.sqrt(1-s*s)-1); arc=th*r; S=205
    return arc/S+.5,(yy-722)/S+.5
place('cup.jpg',k,cup,(.93,.89,.80),.6,.93,'cup-brand.jpg')
def bag(x,y):
    S=250; return (x-499)/S+.5,(y-640)/S+.5
place('bag.jpg',k,bag,(.07,.16,.18),.9,.9,'bag-brand.jpg',.7)
