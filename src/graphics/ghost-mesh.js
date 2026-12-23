// The reference car uses the same quantised coordinates, normals, moving
// parts and triangle order on disk and in WebGL. Deltas wrap modulo 65536.
// Keep the high bytes together so the repeated runs compress well.
function restore(bytes,offset,count,stride){
  const out=new Uint16Array(count);
  for(let i=0;i<count;i++){
    const delta=bytes[offset+i]|bytes[offset+count+i]<<8;
    out[i]=delta+(i<stride?0:out[i-stride]);
  }
  return out;
}

export function unpackGhost(buffer){
  const [magic,n,f]=new Uint32Array(buffer,0,3);
  if(magic!==0x41505833||!n||n>65535||!f||f%3||60+10*n+2*f!==buffer.byteLength)
    throw Error('Invalid reference mesh');
  const bytes=new Uint8Array(buffer);
  const hubs=new Float32Array(buffer,12,12);
  const positions=new Int16Array(restore(bytes,60,3*n,3).buffer);
  const normals=new Int8Array(buffer,60+6*n,3*n);
  const parts=new Uint8Array(buffer,60+9*n,n);
  const faces=restore(bytes,60+10*n,f,1);
  if(faces.some(i=>i>=n)||!hubs.every(Number.isFinite)||parts.some(v=>v>36))
    throw Error('Invalid reference coordinates');
  // Do not pin the complete filtered stream in the per-car cache.
  return {hubs:hubs.slice(),positions,normals:normals.slice(),parts:parts.slice(),faces};
}
