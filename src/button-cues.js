// Each switch is packed as mono 16-bit little-endian PCM in the page.
// Decode on first use so even the first press can start synchronously.
export const buttonRate=24000;

export function decodeButton(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  const samples=new Float32Array(bytes.length/2);
  for(let i=0;i<samples.length;i++)samples[i]=view.getInt16(2*i,true)/32768;
  return samples;
}
