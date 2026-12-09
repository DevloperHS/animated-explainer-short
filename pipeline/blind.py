# usage: blind.py video round slotForOurs(A|B)
import sys,subprocess,os,re,shutil
from PIL import Image,ImageDraw
ours,rnd,slot=sys.argv[1],sys.argv[2],sys.argv[3]
ref='/mnt/user-data/uploads/55557004-1000021968.mp4'
out=f'/tmp/panel{rnd}';shutil.rmtree(out,ignore_errors=True)
def dur(v):return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',v]))
def grab(v,t,w=360):
    subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{t:.3f}','-i',v,'-frames:v','1','-vf',f'scale={w}:-1','/tmp/_g.png'],check=True);return Image.open('/tmp/_g.png').convert('RGB')
def grid(ims,cols,path):
    w,h=ims[0].size;s=Image.new('RGB',(w*cols,h*((len(ims)+cols-1)//cols)),'black')
    for i,im in enumerate(ims):s.paste(im,(i%cols*w,i//cols*h))
    s.save(path,quality=85)
for name,v in ((slot,ours),('B' if slot=='A' else 'A',ref)):
    d=f'{out}/{name}';os.makedirs(d);D=dur(v)
    fr=[grab(v,(i+.5)*D/60,288) for i in range(60)]
    for k in range(3):grid(fr[k*20:k*20+20],5,f'{d}/overview{k+1}.jpg')
    for k,f in enumerate((.07,.23,.41,.58,.74,.9)):
        grid([grab(v,D*f+j*.2) for j in range(5)],5,f'{d}/motion{k+1}.jpg')
        grab(v,D*f+.5,720).save(f'{d}/full{k+1}.jpg',quality=90)
    a=subprocess.run(['ffmpeg','-i',v,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr.split('Summary:')[-1]
    c=subprocess.run(['ffmpeg','-i',v,'-vf',"select='gt(scene,0.2)',showinfo",'-an','-f','null','-'],capture_output=True,text=True).stderr.count('pts_time')
    open(f'{d}/stats.txt','w').write(f'duration {D:.1f}s\ndetected cuts {c} (every {D/(c+1):.1f}s)\n{a}')
