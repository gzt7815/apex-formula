// One lazy sheet for the eight cards and the alternate paint. Keep the
// 900 px source for the flat hero even on devices with a small card strip.
import {overview} from '../../model/studio-pixels.js';
import {assets} from '../startup/assets.js';
const {full,small,rows,portraits,entries}=assets().plates;

export function showEntryCar(button,car){
  const img=button.querySelector('img'),file=entries[car.id+'-'+car.paint];
  if(img.getAttribute('src')===file&&(!img.complete||img.naturalWidth))return;
  img.hidden=true;
  if(!file||navigator.connection?.saveData){img.removeAttribute('src');return;}
  img.onload=()=>{img.hidden=false;};
  img.src=file;
}

// Pick a single rendered livery, never the whole high-resolution fleet.
// Keep the image, the controls and the last selection in sync even if a
// second card is clicked during the first network request.
export function portrait(car,cards){
  const img=document.getElementById('bay-photo'),card=document.getElementById('bay-card');
  const key=car&&car.id+'-'+car.paint;
  const file=car&&portraits[key];
  if(!img)return;
  if(!file||car.modifiedChassis||(car.compound&&car.compound!=='medium')){
    card.hidden=true;
    if(card.width>300)card.width=1;
    img.hidden=true;
    delete img.dataset.choice;
    img.removeAttribute('src');
    return;
  }
  if(img.dataset.choice!==key){
    img.hidden=card.hidden=true;
    img.parentElement.style.setProperty('--drop',(100*overview.drop)+'%');
    img.dataset.choice=key;
    if(navigator.connection?.saveData)img.removeAttribute('src');
    else img.src=file;
  }
  // If the card sheet wins the race, crop its matching row at source
  // resolution. Only upgrade it while that exact paint is still selected.
  if(cards)cards.then(sheet=>{
    if(!sheet||img.dataset.choice!==key||!img.hidden)return;
    const w=sheet.naturalWidth,h=sheet.naturalHeight/Object.keys(rows).length;
    const height=Math.round(w*overview.tall/overview.wide);
    const ctx=card.getContext('2d',{willReadFrequently:true});
    if(!ctx)return;
    card.width=w;card.height=height;
    ctx.drawImage(sheet,0,h*rows[key]+(h-height)*.5,w,height,0,0,w,height);
    card.dataset.finish=String(car.paint);
    card.hidden=false;
  });
  if(!img.hasAttribute('src'))return;
  return img.decode().then(()=>{
    if(img.getAttribute('src')!==file)return;
    card.hidden=true;
    img.hidden=false;
  }).catch(()=>{});
}
const sheets=new Map();

export function catalogue(hero=false){
  // Before the panel opens its canvases have no layout. Only the narrow
  // scrolling strip uses 31% of the viewport. Desktops show all eight.
  const width=document.querySelector('#cars canvas')?.clientWidth;
  const scrolling=matchMedia('(max-width:740px) and (min-height:501px),(max-width:640px)').matches;
  const pixels=Math.ceil((width||(scrolling?Math.max(114,.31*innerWidth):innerWidth/8))*devicePixelRatio);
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
    return image;
  });
}
