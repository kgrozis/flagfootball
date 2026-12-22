import { expect,test } from '@playwright/test';

test('weekly culture, negotiated contract, and coordinator movement persist through reload',async({page})=>{
  test.setTimeout(60000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{let seed=123;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
  await page.goto('/');
  await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.getByRole('button',{name:'Start season'}).click();
  await page.locator('#development-panel summary').click();
  await expect(page.locator('#development-panel')).toContainText('Team chemistry 60%');
  await page.locator('#training-focus').selectOption('bonding');
  await page.locator('#training-submit').click();
  await expect(page.locator('#training-feedback')).toContainText('Completed: Team chemistry');
  await expect(page.locator('#development-panel')).toContainText('Team chemistry 65%');
  await expect(page.locator('#training-submit')).toBeDisabled();
  await page.locator('#contract-panel summary').click();
  const selected=await page.locator('#contract-player').inputValue();
  const wanted=await page.locator('#contract-salary').inputValue();
  await page.locator('#contract-salary').fill('1');
  await page.locator('#contract-submit').click();
  await expect(page.locator('#contract-feedback')).toContainText('Agent counters');
  await page.locator('#contract-salary').fill(wanted);
  await page.locator('#contract-submit').click();
  await expect(page.locator('#contract-feedback')).toContainText('Extended');
  await page.locator('#career-section summary').click();
  const market=page.locator('#carousel-oc'),recruit=page.locator('#carousel-recruit-oc');
  if(await recruit.isDisabled()){
    const options=await market.locator('option').evaluateAll(opts=>opts.map(o=>(o as HTMLOptionElement).value));
    for(const id of options){await market.selectOption(id);if(await recruit.isEnabled())break;}
  }
  await expect(recruit).toBeEnabled();await recruit.click();
  await expect(page.locator('.carousel-moves')).toContainText('recruited from');
  await expect(recruit).toBeDisabled();
  await page.reload();await page.getByRole('button',{name:'Season',exact:true}).click();
  await page.locator('#development-panel summary').click();
  await expect(page.locator('#training-submit')).toBeDisabled();
  await expect(page.locator('#development-panel')).toContainText('Team chemistry 65%');
  await page.locator('#contract-panel summary').click();
  await page.locator('#contract-player').selectOption(selected);
  await expect(page.locator('#contract-ask')).toContainText('4 year(s) left');
  await page.locator('#career-section summary').click();
  await expect(page.locator('.carousel-moves')).toContainText('recruited from');
  await expect(page.locator('#carousel-recruit-oc')).toBeDisabled();
  await page.getByRole('button',{name:'Simulate week'}).click();
  await expect(page.locator('#training-submit')).toBeEnabled();
  await page.locator('#rivalry-trophies summary').click();
  await expect(page.locator('#rivalry-trophies')).toContainText('rivalry series trophies');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
