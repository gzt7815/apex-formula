// A single lazy, content-addressed WebP shared by all seven finishes.
// Keep this independent of WebGL so the flat fallback also gets real cars.
const {file,width,height,rows}=APEX_PLATES;
let sheet;

export function catalogue(){
  if(!sheet){
    const image=new Image();
    image.src=new URL(file,document.baseURI);
    sheet=image.decode().then(()=>image).catch(()=>{
      sheet=null;
      return null;
    });
  }
  return sheet;
}

export function paintCar(image,canvas,car){
  const row=rows[car.id+'-'+car.paint];
  if(!image||row==null||canvas.dataset.finish===String(car.paint))return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.imageSmoothingQuality='high';
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,height*row,width,height,0,0,canvas.width,canvas.height);
  canvas.dataset.finish=car.paint;
}

export function paintCards(vehicles){
  const tray=document.getElementById('cars');
  catalogue().then(image=>{
    if(!tray.isConnected)return;
    for(const [i,c] of tray.querySelectorAll('canvas').entries())paintCar(image,c,vehicles[i]);
  });
}
