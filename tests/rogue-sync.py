# Chromium + Playwright, depuis la racine. Réponses serveur simulées.
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    p = browser.new_page()
    p.set_default_timeout(2500)
    p.route('**/*', lambda r: r.fulfill(content_type='text/html', body='<main id="room"></main><aside id="mj"></aside>'))
    p.goto('https://test.local/')
    for script in ('dashboard', 'reviews', 'filou'):
        p.add_script_tag(path=script+'.js')
    p.evaluate("""()=>{
      window.CharacterSheet={stats:()=>({})};window.tintHero=()=>{};window.Nature={holders(){}};
      const s={hero:'h',sneak:3,fight:'f',enemies:[{id:'e',name:'Orc'}],requests:[],
          weapons:[{id:'w',label:'Arc',formula:'1D6',modes:[{id:'triple',name:'Triple tir'}]}]};
      window.counts=[];window.hits=[];window.reads=0;
      window.db={async rpc(name,a){
        if(name==='attack_action'){hits.push(a.p_data);return {data:{}}}
        if(name==='book_action'){
          reads++;
          const pending=s.requests.filter(q=>q.phase==='pending');
          const data=structuredClone({heroes:[{id:'h',name:'PJ',pending}],requests:[]});
          if(window.hold)await new Promise(r=>window.release=r);
          return {data};
        }
        if(a.cmd==='ask')s.requests.push({...a.d,kind:'rogue',game:a.g,phase:'pending'});
        if(a.cmd==='grant')s.requests[0].phase='ready';
        return {data:structuredClone(s)};
      }};
      window.reviews=HeroReviews.mount(room,'c',true,()=>{},mj,n=>counts.push(n),()=>{},null,()=>player.sync());
      window.player=Rogue.mount(room,'c','g',(_,cmd)=>{if(cmd==='ask')reviews.invalidate()},()=>{},false);
      room.append(player.button,player.slot);player.button.click()
    }""")
    p.locator('[aria-label="Attaque"]').select_option('triple')
    p.evaluate("()=>{window.hold=true;reviews.invalidate()}")
    p.get_by_text('Demander au MJ', exact=True).click()
    p.evaluate("()=>{window.hold=false;reviews.invalidate();release()}")
    p.wait_for_function('counts.at(-1)===1')
    assert p.evaluate('reads') == 3
    p.locator('#mj input').fill('Autorisé')
    p.evaluate("""()=>{db.rpc('rogue_book',{cmd:'ask',d:{id:'b',technique:'eye'}});reviews.invalidate()}""")
    p.wait_for_function('counts.at(-1)===2')
    assert p.locator('#mj input').first.input_value() == 'Autorisé'
    assert p.locator('#mj input').last.input_value() == ''
    p.get_by_text('Autoriser', exact=True).first.click()
    p.get_by_text('Attaquer', exact=True).click()
    assert p.evaluate("hits.length===1 && hits[0].mode==='triple' && hits[0].enemy==='e' && !!hits[0].permit && counts.at(-1)===1")
    browser.close()
