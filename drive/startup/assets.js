// Only the revision-stamped document owns the current resource URLs.
// Texture workers import the survey arrays too, but never need a DOM.
let manifest;
export function assets(){
  return manifest??=JSON.parse(document.getElementById('game-assets').textContent);
}
