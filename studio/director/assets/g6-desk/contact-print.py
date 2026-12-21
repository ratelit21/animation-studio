"""Original contact-card print artwork, physical page and portfolio mockup only."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
w,h=1120,750
im=Image.new('RGB',(w,h),'#eee6d0');d=ImageDraw.Draw(im)
font='/System/Library/Fonts/Supplemental/'
d.rectangle((17,17,w-18,h-18),outline='#a6917a',width=3)
d.rectangle((58,62,70,688),fill='#894437')
d.text((103,75),'ЛИНИЯ   /   АТЕЛЬЕ',font=ImageFont.truetype(font+'Arial Bold.ttf',50),fill='#743b30')
d.text((101,224),'КОНТАКТЫ',font=ImageFont.truetype(font+'Arial Bold.ttf',155),fill='#342a26')
d.line((104,470,1016,470), fill='#ad8a72', width=4)
d.text((104,500),'ШКОЛА РИСУНКА И АНИМАЦИИ',font=ImageFont.truetype(font+'Arial.ttf',46),fill='#554637')
d.text((104,635),'DIRECTORY / 02',font=ImageFont.truetype(font+'Arial.ttf',38),fill='#743b30')
im.save(Path(__file__).with_name('contact-print.jpg'),quality=92,optimize=True)
