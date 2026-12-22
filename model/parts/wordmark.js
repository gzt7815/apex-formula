// V5 title frame, in its original 1920 × 1080 coordinates. Keep the G,
// its swept crossbar and the Z identical at every scale and on both skins.
const gShape='M533 512H502C500 498 490 492 473 492C439 492 419 522 419 556C419 578 431 589 453 589C476 589 492 576 500 553H528L517 612H490L492 594C480 608 464 615 445 615C409 615 389 595 389 561C389 507 427 465 478 465C511 465 532 481 533 512Z';
const bar='M443 551L468 528H537L523 551Z';
const zShape='M557 468H655L651 489L566 589H633L628 612H529L534 591L618 492H552Z';
const one='M712 506C740 506 756 523 756 548C756 584 727 615 691 615C663 615 647 599 647 574C647 536 676 506 712 506ZM707 531C687 531 677 551 677 572C677 583 683 590 696 590C716 590 726 570 726 550C726 537 719 531 707 531Z'+
  'M779 508H804L802 525C812 512 824 506 840 506C866 506 877 522 871 551L860 612H831L843 551C845 537 840 530 827 530C813 530 802 539 799 555L787 612H759Z'+
  'M986 567H910C909 583 916 591 930 591C940 591 947 587 953 580H981C970 602 949 615 925 615C898 615 881 599 881 573C881 536 910 506 947 506C981 506 998 530 986 567ZM914 550H961C962 537 955 529 943 529C930 529 920 536 914 550Z';
const track='M1057 468H1169L1164 491H1122L1099 612H1071L1095 491H1052Z'+
  'M1171 508H1196L1195 527C1206 513 1220 506 1238 506L1232 536H1223C1204 536 1193 544 1189 562L1179 612H1150Z'+
  'M1239 544C1246 520 1267 506 1295 506C1325 506 1339 522 1333 550L1321 612H1297V597C1288 609 1276 615 1260 615C1238 615 1228 606 1228 590C1228 566 1247 551 1277 551H1304C1308 536 1303 529 1289 529C1278 529 1271 534 1267 544ZM1300 569H1280C1266 569 1259 574 1259 583C1259 589 1263 593 1272 593C1286 593 1296 584 1300 569Z'+
  'M1452 546H1422C1421 536 1415 530 1404 530C1385 530 1373 549 1373 571C1373 583 1380 590 1392 590C1403 590 1411 585 1416 575H1446C1437 600 1415 615 1387 615C1358 615 1343 598 1343 573C1343 536 1372 506 1408 506C1435 506 1452 521 1452 546Z'+
  'M1482 464H1510L1494 549L1537 508H1570L1519 556L1556 612H1521L1491 563L1482 612H1453Z';

const silver=[[0,'#a9bbd2'],[.15,'#fff'],[.39,'#dce9fc'],[.58,'#8192aa'],[1,'#edf5ff']];
const blue=[[0,'#59d2ff'],[.54,'#097eff'],[1,'#0037d8']];
const layer=(id,stops,x,y)=>'<linearGradient id="'+id+'" x2="'+x+'" y2="'+y+'">'+
  stops.map(([at,ink])=>'<stop offset="'+at+'" stop-color="'+ink+'"/>').join('')+'</linearGradient>';

// Compiled into the first HTML chunk and the site icon. No font request
// or dependency on a running graphics engine, even on a failed download.
export function brandSvg(icon=false){
  if(icon)return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="365 442 196 196">'+
    '<rect x="365" y="442" width="196" height="196" rx="40" fill="#061229"/>'+
    '<path fill="#eff6ff" d="'+gShape+'"/><path fill="#21aaff" d="'+bar+'"/></svg>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="388 463 1183 153"><defs>'+
    layer('gz-silver',silver,0,1)+layer('gz-blue',blue,0,1)+layer('gz-bar',blue,1,0)+'</defs>'+
    '<path fill="url(#gz-silver)" fill-rule="evenodd" d="'+gShape+one+track+'"/>'+
    '<path fill="url(#gz-blue)" d="'+zShape+'"/><path fill="url(#gz-bar)" d="'+bar+'"/></svg>';
}

// Narrow decals use GZone. Full-size signs and headers use GZone Track.
// Print inks account for the receiving paint. Only UI artwork simulates
// the chrome reflection, since physical decals receive actual scene light.
export function emblem(g,x,y,size,ink='#edf5ff'){
  g.save();
  g.translate(x,y);
  g.scale(size/150,size/150);
  g.translate(-463,-540);
  g.fillStyle=ink;
  g.fill(new Path2D(gShape));
  g.fillStyle=ink.startsWith('#1')?'#065beb':'#43c5ff';
  g.fill(new Path2D(bar));
  g.restore();
}

export function gZone(g,x,y,w,h,ink,full=false){
  const gradient=(stops,x1,y1,x2,y2)=>{
    const paint=g.createLinearGradient(x1,y1,x2,y2);
    for(const [t,c] of stops)paint.addColorStop(t,c);
    return paint;
  };
  g.save();
  g.translate(x-w/2,y-h/2);
  g.scale(w/(full?1183:604),h/153);
  g.translate(-388,-463);
  g.fillStyle=ink??gradient(silver,0,464,0,615);
  g.fill(new Path2D(gShape+one+(full?track:'')),'evenodd');
  const accent=ink&&(/^#[012]/i.test(ink)?'#065bdf':'#56caff');
  g.fillStyle=accent||gradient(blue,0,468,0,612);
  g.fill(new Path2D(zShape));
  g.fillStyle=accent||gradient(blue,443,0,537,0);
  g.fill(new Path2D(bar));
  g.restore();
}
