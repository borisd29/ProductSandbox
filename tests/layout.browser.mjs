// Optional visual regression checks. Run after building with Playwright Core and Edge available.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {preview} from 'vite'

const {chromium}=createRequire(import.meta.url)('playwright-core')
const browser=await chromium.launch({channel:'msedge',headless:true})
const server=await preview({preview:{host:'127.0.0.1',port:4917}})
const failures=[]
const pages=['Overview','Product Backlog','PriorityLab','ScopeShift','SpecProof','Smart Import','Import History','Mapping Templates']
try {
  const page=await browser.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror',error=>failures.push(error.message))
  page.on('console',message=>{if(message.type()==='error')failures.push(message.text())})
  const button=name=>page.getByRole('button',{name,exact:true}).first()
  async function visit(name){
    if(await button('Open menu').isVisible())await button('Open menu').click()
    await page.locator('nav').getByRole('button',{name,exact:true}).click()
    await page.getByRole('heading',{name,exact:true,level:1}).waitFor()
    await page.evaluate(()=>document.fonts.ready)
  }
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('header')
  for(const [width,height] of [[320,680],[375,812],[768,1024],[1024,576],[1100,750],[1280,720],[1366,768],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height})
    const titles=[]
    for(const name of pages){
      await visit(name)
      const result=await page.evaluate(()=>{
        const errors=[]
        const box=el=>el.getBoundingClientRect()
        const bounds=selector=>[...document.querySelectorAll(selector)].map(box).filter(b=>b.width>0)
        if(document.documentElement.scrollWidth>innerWidth)errors.push('Page exceeds viewport')
        const backlog=document.querySelector('.backlog-grid')
        if(backlog&&backlog.scrollWidth>backlog.clientWidth+1)errors.push('Default backlog requires horizontal scrolling')
        const title=box(document.querySelector('main h1'))
        const card=box(document.querySelector('main section'))
        if(Math.abs(title.left-card.left)>1)errors.push('Title and content start at different positions')
        const top=box(document.querySelector('.topbar'))
        if(Math.abs(top.left+parseFloat(getComputedStyle(document.querySelector('.topbar')).paddingLeft)-title.left)>1)errors.push('Header gutter')
        if(top.height>56)errors.push('Header wrapped')
        for(const selector of ['.page-actions button','.list-actions button','.metrics b','.feature-data small']){
          const group=bounds(selector)
          if(innerWidth>760&&group.some(b=>Math.abs(b.top-group[0].top)>1))errors.push(selector+' vertical alignment')
        }
        for(const el of document.querySelectorAll('main button, main .control, header button, dialog')){
          if(el.closest('.sheet, .backlog-grid, details:not([open])'))continue
          const rect=box(el)
          if(!rect.width)continue
          if(rect.left<0||rect.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)errors.push('Clipped control '+el.innerText.slice(0,40))
        }
        return {title:title.top,errors}
      })
      titles.push(result.title)
      failures.push(...result.errors.map(e=>width+' '+name+' '+e))
    }
    if(Math.max(...titles)-Math.min(...titles)>1)failures.push(width+' inconsistent page heading')
    console.log('Checked '+pages.length+' screens at '+width+' x '+height)
  }
  for(const width of [360,1280]){
    await page.setViewportSize({width,height:640})
    await visit('Product Backlog')
    await button('Add item').click()
    const dialog=page.getByRole('dialog')
    await dialog.waitFor()
    for(const end of [false,true]){
      const issue=await dialog.evaluate((el,end)=>{
        el.scrollTop=end?el.scrollHeight:0
        const rect=el.getBoundingClientRect()
        const top=el.querySelector('.dialog-heading').getBoundingClientRect()
        const bottom=el.querySelector('footer').getBoundingClientRect()
        return top.top<rect.top-1||bottom.bottom>rect.bottom+1||top.bottom>bottom.top||el.scrollWidth>el.clientWidth+1
      },end)
      if(issue)failures.push(width+' dialog layout')
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'detached'})
    await visit('ScopeShift')
    await button('View selected items').click()
    assert.equal(await page.getByLabel('Filter backlog').inputValue(),'In scope')
    assert.equal(await page.locator('.backlog tbody tr').count(),7)
    await button('Reset view').click()
    assert.equal(await page.locator('.backlog tbody tr').count(),12)
  }
  const picker=page.getByRole('dialog',{name:'Workspaces',exact:true})
  const manage=async(name,count)=>{
    await button(name).click()
    await picker.waitFor()
    assert.ok((await picker.innerText()).includes(count ? count+' sample items.' : 'No demo data here.'))
    assert.equal(await picker.evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
    assert.equal(await button('Delete demo data').count(),count ? 1 : 0)
  }
  const apply=async action=>{
    await button(action).click()
    const confirmation=page.getByRole('dialog',{name:action+'?'})
    assert.ok((await confirmation.innerText()).includes('Demo workspace only.'))
    await confirmation.getByRole('button',{name:action}).click()
    await confirmation.waitFor({state:'detached'})
  }
  assert.equal(await page.locator('aside').getByText(/demo data/i).count(),0)
  await manage('My workspace',12)
  await button('Delete demo data').click()
  await page.mouse.click(2,2)
  await page.getByRole('dialog').waitFor({state:'detached'})
  await manage('My workspace',12)
  await button('Open demo workspace').click()
  await page.setViewportSize({width:320,height:680})
  await manage('Demo workspace',24)
  await apply('Delete demo data')
  await page.reload()
  await manage('Demo workspace',0)
  await button('Return to my workspace').click()
  await manage('My workspace',12)
  await button('Open demo workspace').click()
  await manage('Demo workspace',0)
  await apply('Reset demo data')
  await manage('Demo workspace',24)
  await page.keyboard.press('Escape')
  await picker.waitFor({state:'detached'})
  assert.ok(await button('Demo workspace').evaluate(el=>el===document.activeElement))
  assert.deepEqual(failures,[])
  console.log('Layout, release filters and workspace controls passed')
}finally{
  await browser.close()
  server.httpServer.close()
}
