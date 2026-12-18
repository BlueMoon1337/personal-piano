"""Reader for Korg Pa-series PCM sample files (KORF chunks), as found in
Yamaha-C5-v6.SET/PCM/RAMxx.PCM. Layout, as observed:
  [id u32][size u32] chunks, big-endian; the file is one 0x01000114 chunk.
  0x05000018: name table, 24 bytes/entry: 16-char name + 8 bytes.
  0x12000018: one sample: 66-byte header (8-byte id, u16 flags, u16, u16 rate,
              u32 data bytes, 48 bytes = 12 u32 with the loop start and end
              at [8] and [9]) then mono data, one signed byte per sample, each
              the difference from the previous sample (see decode())."""
import struct,sys,os,glob
def chunks(b,off,end):
    while off+8<=end:
        cid,size=struct.unpack('>II',b[off:off+8]);yield cid,off+8,size;off+=8+size
def read(path):
    b=open(path,'rb').read();cid,size=struct.unpack('>II',b[:8]);names=[];samples=[]
    for cid,o,s in chunks(b,8,8+size):
        if cid==0x05000018:
            names=[b[o+i:o+i+16].decode('latin1') for i in range(0,s,24)]
        elif cid==0x12000018:
            h=b[o:o+66];sid=h[:8].hex();flags,unk,rate=struct.unpack('>HHH',h[8:14]);n=struct.unpack('>I',h[14:18])[0]
            samples.append(dict(id=sid,flags=flags,unk=unk,rate=rate,nbytes=n,extra=h[18:66].hex(),data=b[o+66:o+66+n]))
    for nm,sm in zip(names,samples):sm['name']=nm
    return samples
if __name__=='__main__':
    allz=[]
    for f in sorted(glob.glob(sys.argv[1]+'/*.PCM')):
        for s in read(f):allz.append((os.path.basename(f),s))
    print('total samples',len(allz))
    from collections import Counter
    print('flags',Counter(s['flags'] for _,s in allz),'rates',Counter(s['rate'] for _,s in allz),'unk',Counter(s['unk'] for _,s in allz))
    layers=Counter(s['name'][:8].strip() for _,s in allz);print('layers',sorted(layers.items()))
    pos=Counter(s['name'][-4:-2] for _,s in allz);print('positions',len(pos),min(pos),max(pos))
    side=Counter(s['name'][-1] for _,s in allz);print('sides',side)
    for f,s in allz[:3]:print(f,repr(s['name']),s['nbytes'],s['extra'][:32])

def decode(sample, sr=44100):
    """8-bit first-difference data -> float signal, with integration drift removed."""
    import numpy as np, scipy.signal as sg
    y=np.cumsum(np.frombuffer(sample['data'],np.int8).astype(np.float64))
    return sg.sosfiltfilt(sg.butter(2,12/(sr/2),'high',output='sos'),y)
def load_set(pcm_dir):
    import glob,struct
    out={}
    for f in sorted(glob.glob(pcm_dir+'/*.PCM')):
        for s in read(f):
            nm=s['name'];layer=int(nm[6:8]);pos=int(nm[-4:-2]);side=nm[-1]
            ex=struct.unpack('>12I',bytes.fromhex(s['extra']));s['loop']=(ex[8],ex[9])
            out[(layer,pos,side)]=s
    return out
