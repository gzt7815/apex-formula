import assert from 'node:assert/strict';

// Called from both the normal menu and a return from a wet session. Measure
// actual overflow, not just whether the start button happens to be visible.
export async function qualifyingLayout(page,sizes){
  const original=page.viewportSize();
  try{
    await page.locator('#rank-list[aria-busy=false]').waitFor({state:'attached'});
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      for(const expanded of [false,true]){
        if(expanded)await page.click('#rank-scope');
        const result=await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
          const node=s=>document.querySelector(s);
          const bounds=s=>node(s).getBoundingClientRect();
          const overflow=['#home','.rank-setup','.rank-board'].map(s=>{
            const el=node(s);
            return [s,el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth];
          });
          const top=bounds('.pit-nav').bottom,bottom=bounds('.pit-footer').top;
          const outside=['#rank-name','#rank-map','#rank-climate','#rank-launch','#rank-flying',
            '#rank-title','#rank-parts','#rank-scroll','.rank-pages'].filter(s=>{
            const r=bounds(s);
            return !r.height||r.top<top-1||r.bottom>bottom+1;
          });
          const filters=node('#rank-models');
          if(!filters.hidden){
            const selected=filters.querySelector('[aria-pressed=true]');
            const box=filters.getBoundingClientRect(),choice=selected.getBoundingClientRect();
            if(document.activeElement!==selected||choice.top<box.top-1||choice.bottom>box.bottom+1)
              outside.push('current model');
          }
          return {overflow,outside,expanded:!filters.hidden,
            map:bounds('#rank-map').height,list:bounds('#rank-scroll').height,
            footer:bounds('.pit-footer').bottom};
        });
        const label=width+'×'+height+' '+JSON.stringify(result);
        assert.equal(result.expanded,expanded,label);
        assert.ok(result.overflow.every(([,y,x])=>y<=1&&x<=1),label);
        assert.ok(!result.outside.length&&result.footer<=height+1,label);
        assert.ok(result.map>=72&&result.list>=44,label);
        if(expanded){
          await page.keyboard.press('Escape');
          assert.ok(await page.locator('#rank-scope[aria-expanded=false]:focus').count(),label);
        }
      }
    }
  }finally{
    await page.setViewportSize(original);
  }
}
