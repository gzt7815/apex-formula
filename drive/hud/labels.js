export const $=id=>document.getElementById(id);
export function write(id,value){
  const element=$(id),text=String(value);
  if(element.textContent!==text)element.textContent=text;
}
