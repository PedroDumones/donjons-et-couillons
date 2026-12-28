# Depuis la racine du dépôt, avec Playwright et Chromium installés. Aucun accès réseau.
from shutil import which
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=which('chromium'))
 for mobile in [False,True]:
  p=b.new_page(viewport={'width':360 if mobile else 1100,'height':660},has_touch=mobile)
  p.set_default_timeout(1600)
  errors=[]
  p.on('pageerror',lambda e: (print(e),errors.append(str(e))))
  p.on('dialog',lambda d:(print(d.message),d.dismiss()))
  p.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<main id="room"><nav id="nav"></nav><div id="surface"></div></main>'))
  p.goto('https://test.local/')
  for css in ['combat','whiteboard','magic']:p.add_style_tag(path=css+'.css')
  p.add_style_tag(content='#surface{position:fixed;inset:0}canvas{width:100%;height:100%} .enemy-rail{display:none!important}')
  for f in ['dashboard','talents','movement','board-art','whiteboard','attacks','pawn-menu','combat','spell-zones','spells','magic','nature','filou','bard']:p.add_script_tag(path=f+'.js')
  p.evaluate("""()=>{
  const piece={id:'a',name:'Orc',x:0,y:0,w:74,color:'#ff0000'};
  window.actor={id:'h',name:'H',hp:6,mp:3};
  window.doc={id:'B',active:true,revision:1,tiles:{},versions:{},scene:{items:[],grid:false,fog:false},enemies:[piece,{...piece,id:'b',x:140,name:'Troll'}]};
  window.state={active:true,fight:'f',enemies:doc.enemies,weapons:[{id:'W',label:'Épée',skill:'armed_combat',formula:'1D6',rotation:true,modes:[{id:'triple',hits:3,name:'Triple touche'}]}]};
  window.magic={mp:3,max:5,skills:[{key:'elemental_magic',value:95}],talents:[{school:'elemental_magic',family:'magic_damage',threshold:85,name:'Boule',id:'T'},{school:'elemental_magic',threshold:80,name:'Zone'}],orders:[],roster:state.enemies.map(t=>({...t,enemy:true}))};
  window.calls=[];window.pawns={actor:()=>actor};window.bags={};
  window.db={rpc(name,args){
    const value={data:structuredClone(({board_read:doc,combat_read:state,magic_read:magic})[name]||{})};
    if(name.endsWith('_action'))calls.push(args);
    const promise=Promise.resolve(value);promise.abortSignal=()=>promise;return promise;
  }};
  const session={id:'s'},log={sync(){},afterDice:f=>f()};
  Whiteboard.mount(surface,{id:'m'},session,false,null,pawns);
  Combat.mount(room,nav,session,false,log,pawns,bags);
  window.book=Grimoire.book(room,session,log,null,pawns);
  pawns.powers=(h,id,add)=>add('Sorts offensifs',book.offensive(id));
  }""")
  p.wait_for_timeout(120)
  # Une panne transitoire conserve les portraits sans autoriser une frappe.
  p.evaluate("""()=>{
    const rpc=db.rpc;
    window.savedRpc=rpc;
    db.rpc=(key,args)=>key==='combat_read'?{abortSignal:async()=>({error:{code:'57014'}})}:rpc(key,args);
    bags.refreshCombat();
  }""")
  p.wait_for_selector('.enemy-rail[inert]:not([hidden]) .enemy-entry',state='attached')
  p.evaluate("()=>{db.rpc=savedRpc;bags.refreshCombat()}")
  p.wait_for_selector('.enemy-rail:not([inert]):not([hidden]) .enemy-entry',state='attached')
  m=p.locator('.pawn-actions')
  def tap():
   x,y=p.evaluate('()=>{const r=document.querySelector("canvas").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}')
   (p.touchscreen.tap if mobile else p.mouse.click)(x,y)
   p.wait_for_timeout(60)
  tap()
  assert not p.evaluate('calls.length')
  assert m.is_visible()
  p.keyboard.press('Escape');assert not m.count()
  tap();p.mouse.click(5,5);assert not m.count()
  tap();m.get_by_text('Triple touche',exact=False).click()
  assert p.evaluate("calls.length===1&&calls[0].p_data.mode==='triple'&&calls[0].p_data.enemy==='a'")
  tap();m.get_by_text('Sorts offensifs').click()
  m.get_by_text('Boule · Individuel',exact=False).click()
  p.locator('.spell-ready button').first.click()
  assert p.evaluate("calls.length===2&&calls[1].p_data.targets.join()==='a'"),p.evaluate('calls')
  p.evaluate("document.querySelector('.spellbook').hidden=true")
  tap();m.get_by_text('Sorts offensifs').click()
  m.get_by_text('Boule · Explosion',exact=False).click()
  assert p.evaluate("pawns.aim.geometry().parts[0].x===0")
  p.evaluate("()=>{pawns.aim.exit();document.querySelector('.spellbook').hidden=true}")
  tap();m.get_by_text('Spéciale · Rotation',exact=False).click()
  p.wait_for_timeout(150);assert m.locator('input').first.is_checked()
  m.locator('input').last.check();m.get_by_text('Proposer la rotation').click()
  assert p.evaluate("calls.at(-1).p_data.targets.join()==='a,b'")
  # Déplacer la caméra depuis le pion puis revenir sans lancer une action.
  x=p.viewport_size['width']//2
  for start,end in [(x,x+50),(x+50,x)]:
   p.mouse.move(start,330)
   p.mouse.down(button='middle')
   p.mouse.move(end,330,steps=5)
   p.mouse.up(button='middle')
   assert not m.count()
  assert p.evaluate("calls.length===3")
  for code in ["state.enemies[0].visible=false","state.enemies[0].visible=true;actor.hp=0","actor.hp=5;state.enemies[0].removed=true","state.enemies[0].removed=false;state.enemies[0].ally=true","state.enemies[0].ally=false;doc.scene.fog=true;doc.revision++;pawns.refresh()"]:
   p.evaluate('()=>{'+code+'; bags.refreshCombat()}');p.wait_for_timeout(70);tap();assert not m.count(),code
  p.evaluate("""()=>{doc.scene.fog=false;doc.revision++;pawns.refresh();actor.form={active:true};
    state.weapons=[{label:'Griffes',formula:'1D8',id:'claw',skill:'unarmed_combat'}];bags.refreshCombat()}""")
  p.wait_for_timeout(60);tap();assert 'Griffes' in m.inner_text() and 'Sorts' not in m.inner_text()
  p.mouse.wheel(0,-150);p.wait_for_timeout(80)
  rect=m.bounding_box()
  assert rect['x']>=0 and rect['x']+rect['width']<=p.viewport_size['width'] and rect['y']+rect['height']<=660
  p.keyboard.press('Escape')
  assert not errors
  p.close()
  print('OK', 'tactile' if mobile else 'souris')
