import sys
from PIL import Image, ImageDraw, ImageFont, ImageEnhance
W,H=1080,1920
bgp,out=sys.argv[1],sys.argv[2]
F='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
def font(n): return ImageFont.truetype(F,n)
bg=Image.open(bgp).convert('RGB')
r=max(W/bg.width,H/bg.height); bg=bg.resize((int(bg.width*r),int(bg.height*r)))
bg=bg.crop(((bg.width-W)//2,(bg.height-H)//2,(bg.width-W)//2+W,(bg.height-H)//2+H))
bg=ImageEnhance.Brightness(bg).enhance(0.45)
def base():
    im=bg.copy(); d=ImageDraw.Draw(im)
    # corner label for generated art
    d.rounded_rectangle((40,40,250,108),radius=16,fill=(0,0,0,0),outline=(255,255,255),width=3)
    d.text((145,74),'イメージ',font=font(36),fill=(255,255,255),anchor='mm')
    return im,d
def lines(d,txt,y,size,fill=(255,255,255),gap=18,stroke=6):
    f=font(size)
    for t in txt:
        d.text((W/2,y),t,font=f,fill=fill,anchor='mm',stroke_width=stroke,stroke_fill=(10,10,30))
        y+=size+gap
    return y
def foot(d,t):
    d.text((W/2,1800),t,font=font(34),fill=(230,230,230),anchor='mm',stroke_width=4,stroke_fill=(10,10,30))
scenes=[]
im,d=base()
lines(d,['見逃しやすい！'],620,110,fill=(255,230,90))
lines(d,['ルシアの','隠しヘアスタイル','＆メイク'],820,120)
foot(d,'GTA6｜今日の注目動画'); scenes.append(im)
im,d=base()
lines(d,['紹介動画では'],640,80)
lines(d,['全15種類'],840,200,fill=(255,230,90))
lines(d,['入手方法を解説しています'],1130,66)
foot(d,'※動画のタイトルより'); scenes.append(im)
im,d=base()
lines(d,['ヘアスタイル＆メイク'],330,76)
lines(d,['全15種類（イメージ図）'],430,54,fill=(255,230,90))
cell=170; gapc=26; x0=(W-(5*cell+4*gapc))//2; y0=620
for i in range(15):
    c,rw=i%5,i//5
    x=x0+c*(cell+gapc); y=y0+rw*(cell+gapc)
    d.rounded_rectangle((x,y,x+cell,y+cell),radius=24,fill=(255,255,255),outline=(255,120,190),width=6)
    d.text((x+cell/2,y+cell/2),str(i+1),font=font(80),fill=(40,40,80),anchor='mm')
foot(d,'数字は種類の数を示す図解です（実際の見た目ではありません）'); scenes.append(im)
im,d=base()
lines(d,['公開から約8時間で'],700,70)
lines(d,['約8,000回','再生'],860,170,fill=(255,230,90))
lines(d,['（12/21夜に確認した数字）'],1330,48)
foot(d,'出典：YouTube検索結果'); scenes.append(im)
im,d=base()
lines(d,['詳しい入手方法は','元動画でチェック！'],560,92,fill=(255,230,90))
lines(d,['元動画：ゐ星人チャンネル','「【GTA6攻略】普通に遊んでいると','見逃す！ルシアの隠しヘアスタイル','＆メイク15種類の入手方法！」'],900,56,gap=16)
lines(d,['背景はAI生成のイメージです'],1500,44)
foot(d,'概要欄にリンクあり'); scenes.append(im)
for i,s in enumerate(scenes,1): s.save(f'{out}/s{i}.png')
