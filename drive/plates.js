// One lazy sheet for the six cards and the alternate paint. Keep the
// 900 px source for the flat hero even on devices with a small card strip.
const {full,small,rows}=APEX_PLATES;
const sheets=new Map();

export function catalogue(hero=false){
  const pixels=Math.max(114,.31*innerWidth)*devicePixelRatio;
  const size=!hero&&pixels<=small.width&&!sheets.has(full)?small:full;
  if(!sheets.has(size)){
    const image=new Image();
    image.fetchPriority='high';
    image.src=new URL(size.file,document.baseURI);
    const pending=image.decode().then(()=>image).catch(()=>{
      sheets.delete(size);
      return size===small?catalogue(true):null;
    });
    sheets.set(size,pending);
  }
  return sheets.get(size);
}

export function paintCar(image,canvas,car){
  const row=rows[car.id+'-'+car.paint];
  if(!image||row==null)return;
  const width=image.naturalWidth,height=image.naturalHeight/Object.keys(rows).length;
  if(canvas.dataset.finish===String(car.paint)&&+canvas.dataset.sourceWidth>=width)return;
  // These static thumbnails need only one small CPU blit per finish.
  // Do not queue them behind the workshop's multisample/shadow passes.
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return;
  ctx.imageSmoothingQuality='high';
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,height*row,width,height,0,0,canvas.width,canvas.height);
  canvas.dataset.sourceWidth=width;
  canvas.dataset.finish=car.paint;
}

export function paintCards(vehicles){
  const tray=document.getElementById('cars');
  return catalogue().then(image=>{
    if(!tray.isConnected)return;
    for(const [i,c] of tray.querySelectorAll('canvas').entries())paintCar(image,c,vehicles[i]);
  });
}
