// Read-only replay of QA-FLOW-1612. Pass a signed-in Playwright page on localhost.
// The captions describe the recorded checkpoints. The app shows current records.
module.exports = async function walkthrough(page) {
  const base = 'http://localhost:3000'
  const tag = 'QA-FLOW-1612'
  const steps = [
    ['categories','Material Categories','මොන වර්ගයේ ද්‍රව්‍යයක්ද? Steel & Metal Sections යටතේ Angle Bar තෝරනවා. මේ වර්ගය වෙනත් වැඩවලටත් භාවිත කරන්න පුළුවන්.','Steel & Metal Sections'],
    ['standard-material-sizes','Standard Material Sizes','Angle Bar එකේ දෙපැත්ත අඟල් 1 බැගින්. ඝනකම 3 mm. මේක නැවත භාවිත කළ හැකි මිනුමක්. තවම ගබඩාවට කිසිවක් ආවේ නැහැ.','1" x 1" - 3mm'],
    ['products','Materials','QA-FLOW-1612 නමින් 6 m දිග bar එක හඳුන්වා දුන්නා. Individual තෝරපු නිසා සෑම bar එකටම වෙනම අංකයක් ලැබෙනවා. මුලදී stock 0.'],
    ['material-receipts','Material Receipts','Supplier ගෙන් 6 m bars 3ක් ලැබුණා. එකක් රු. 3,000යි. Receipt එක save කළ විට stock 0 → 3. මුළු දිග 18 m.'],
    ['inventory','Inventory','ගබඩාවේ තියෙන ද්‍රව්‍ය මෙතැනින් බලනවා. එදා receipt එකෙන් කැබලි 3ක් ලැබුණා. දැන් පෙන්වන්නේ වැඩෙන් පසු ඉතිරි ගණන.'],
    ['material-reservations','Material Reservations','ගේට්ටුවට bars 3ම වෙන් කළා. ගබඩාවේ 3යි. වෙනත් වැඩකට නිදහස් 0යි. දැන් CLOSED කියන්නේ තුනම ඊළඟ පියවරේදී නිකුත් කළ නිසා.'],
    ['material-issue','Material Issue','JOB-20261216-21DED629 සඳහා bars 3ම workshop එකට දුන්නා. ගබඩාව 3 → 0. පසුව කැබලි තුනට වෙන වෙනම කළ දේ ඊළඟ පියවර තුනෙන් බලමු.'],
    ['material-cutting','Material Cutting & Offcuts','A කැබැල්ල 6 m → 2 m + 2 m කැපුවා. ඉතිරි 2 m වෙනම අංකයකින් ගබඩාවට ස්වයංක්‍රීයව ආවා. Stock 0 → 1. A නැවත Usage හෝ Return කරන්න එපා.'],
    ['material-usage','Material Usage','B කැබැල්ලේ 6 m සම්පූර්ණයෙන් භාවිත කළා. රු. 3,000ක් job එකට ගණන් ගත්තා. Issue කරනකොටම ගබඩාවෙන් අඩු කරපු නිසා stock තවම 1යි.'],
    ['material-returns','Material Returns','C කැබැල්ල අවශ්‍ය වුණේ නැහැ. මුළු 6 m ආපසු ගබඩාවට දුන්නා. Stock 1 → 2. මේක තමයි කපා ඉතිරි වූ කොටසක් සහ ආපසු දුන් bar එකක් අතර වෙනස.'],
    ['inventory','Inventory · View pieces','AVAILABLE පේළි දෙක බලන්න. ORIGINAL 6,000 mm සහ OFFCUT 2,000 mm. CONSUMED පේළි දෙක ඉතිහාසයයි. ඉතිරි දිග 8 m. භාවිතය 10 m.'],
    ['jobs','Job Details','රු. 9,000ක ද්‍රව්‍යවලින් කැපූ කොටස් රු. 2,000යි. සම්පූර්ණයෙන් භාවිත කළ bar එක රු. 3,000යි. Job වියදම රු. 5,000යි. ඉතිරි stock වටිනාකම රු. 4,000යි.']
  ]
  let current = 0
  async function show(index) {
    if (new URL(page.url()).origin !== base || !steps[index]) return
    current = index
    const [section,title,caption,match = tag] = steps[index]
    await page.goto(base+'/?section='+section)
    const main = page.locator('main')
    const target = main.getByText(match,{exact:false}).first()
    if (section === 'inventory') {
      await main.locator('input[placeholder*="Search material"]').first().fill(tag,{timeout:4000}).catch(()=>{})
    }
    await target.waitFor({timeout:3500}).catch(()=>{})
    let focus = target
    if (index === 10) {
      const button = main.getByRole('row').filter({hasText:tag}).getByRole('button',{name:'View pieces'})
      if (await button.count() === 1) {
        await button.click()
        focus = main.getByText('OFFCUT',{exact:true}).first()
      }
    }
    if (section === 'jobs') {
      const button = main.getByRole('row').filter({hasText:tag}).getByRole('button',{name:/Job details|වැඩ විස්තර/i})
      if (await button.count() === 1) await button.click()
      focus = page.getByText(/Recorded job costs|සටහන් කළ වැඩ වියදම/).first()
    }
    await focus.evaluate(el=>el.scrollIntoView({block:'center'}),null,{timeout:2500}).catch(()=>{})
    await page.evaluate(({index,title,caption,count})=>{
      const host = document.createElement('aside')
      host.style.cssText='position:fixed;bottom:16px;right:16px;z-index:2147483646;width:min(415px,92vw);background:white;color:#182c42;border:1px solid #bd9473;border-radius:16px;padding:16px;box-shadow:0 8px 36px #0003;font:14px/1.65 system-ui'
      const head = document.createElement('strong')
      head.textContent=(index+1)+' / '+count+'  ·  '+title
      const body = document.createElement('p')
      body.style.margin='8px 0'
      body.textContent=caption
      const foot = document.createElement('small')
      foot.textContent='QA-FLOW-1612 · තිරයේ දැන් තිබෙන දත්ත පෙන්වයි.'
      const nav = document.createElement('div')
      nav.style.cssText='display:flex;gap:8px;margin-top:10px'
      function button(text,fn) {
        const b=document.createElement('button')
        b.type='button'
        b.style.cssText='background:#854b39;color:white;border-radius:8px;padding:5px 12px;cursor:pointer'
        b.textContent=text
        b.onclick=fn
        nav.append(b)
      }
      if(index) button('← Back',()=>window.qaGateMove(-1))
      button(index===count-1?'Restart':'Next →',()=>window.qaGateMove(1))
      button('Close',()=>host.remove())
      host.append(head,body,foot,nav)
      ;(document.querySelector('dialog[open]') || document.body).append(host)
    },{index,title,caption,count:steps.length})
  }
  await page.exposeFunction('qaGateMove',direction=>{
    if (direction === 1 || direction === -1) setTimeout(()=>show((current+direction)%steps.length).catch(console.error),0)
  })
  await show(0)
}
