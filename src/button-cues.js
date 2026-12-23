// The four short mono controls travel in the page. Logarithmic (µ-law)
// packing preserves quiet mechanical tails at one byte per sample.
// The packer runs only in the build and is tree-shaken from the player.
export const buttonRate=16000;
const slope=Math.log(256)/127;

export function packButton(pcm){
  return Uint8Array.from(pcm,s=>128+Math.round(Math.sign(s)*Math.log1p(255*Math.abs(s))/slope));
}

export function decodeButton(encoded){
  const packed=atob(encoded),samples=new Float32Array(packed.length);
  for(let i=0;i<packed.length;i++){
    const code=packed.charCodeAt(i)-128;
    samples[i]=Math.sign(code)*Math.expm1(Math.abs(code)*slope)/255;
  }
  return samples;
}
