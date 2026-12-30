"""Survol hors réseau, dont les vraies lignes de session des deux rôles."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=which('chromium'))
    p=browser.new_page(viewport={'width':390,'height':650})
    p.set_default_timeout(2000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content('<section id="journal"><h3>Journal</h3></section><dialog></dialog>')
    p.add_style_tag(path='harmonie.css')
    for f in ['dashboard','talents','character-sheet','registre','journal','table']:
        p.add_script_tag(path=f+'.js')
    p.evaluate("""()=>{
      window.Dice2D={bind:()=>()=>{},parse:()=>null};
      window.db={from(){return {select(){return this},eq(){return this},order(){return this},
          limit(){return this},gt(){return this},async abortSignal(){return {data:[]}}}}};
      const dialog=document.querySelector('dialog');
      dialog.showModal();
      const sk={skill_key:'dodge',skill_name:'Esquive',attribute_key:'dexterity',value:95,usage_count:0};
      const item={id:1,name:'Cuir <b>test</b>',damage_reduction:2,dodge_bonus:4,relic:{effects:{dexterity:6,hp:3,mp:2}}};
      const sheet={c:{id:'h'},...CharacterSheet.stats([item],[{inventory_id:1}],[sk,{skill_key:'endurance',value:75}])};
      const {sources}=sheet;
      for(const mj of [true,false]){
        const log=SessionJournal.mount(journal,{id:'j',clock:{watch(){},running:()=>1}},mj,()=>{});
        dialog.append(log.skillLine(sheet,sk,document.createElement('small')));
        log.stop();
      }
      const row=document.createElement('div');
      row.className='final-line'; row.innerHTML='<span>Bluff</span><span>35 %</span>';
      dialog.append(row);
      CharacterSheet.skillHint(row.lastChild,{}, {skill_key:'bluff',value:40},35,{MJ:-5});
      const plain=document.createElement('div');plain.textContent='Culture';
      dialog.append(plain);CharacterSheet.skillHint(plain,{}, {skill_key:'culture',value:50},50);
      const meters=document.createElement('div');
      CharacterSheet.vitalitySources(sources,[{name:'Vigueur'}]);
      TableView.updateMeters(meters,{hp_current:2,hp_max:9,mp_current:1,mp_max:4},sources);
      dialog.append(meters,TableView.defenses(sheet.rd,sheet.dodge));
      CharacterSheet.decorate(dialog,sources,sheet.rd,sheet.dodge);
      window.db=new Proxy({},{get(){throw Error('lecture au survol')}});
    }""")
    tip=p.locator('.stat-hint')
    for selector,expected in [
        ('.hero-skill',['95 %','Cuir <b>test</b> · Dextérité','+4 %','+6 %','+10 %','Plafond','100 %']),
        ('.gm-skill',['95 %','+10 %','100 %']),
        ('.final-line',['40 %','MJ','-5 %','35 %']),
        ('dialog > div:text-is("Culture")',['50 %','0 %']),
        ('.hero-meter:has(.PV)',['Vigueur','+1','+3','9']),
        ('.hero-meter:has(.PM)',['+2','4']),
        ('.hero-defense:not(.dodge)',['Colosse','+2','+1'])]:
        row=p.locator(selector)
        before=row.bounding_box()
        row.hover(position={'x':2,'y':3})
        tip.wait_for()
        assert all(t in tip.inner_text() for t in expected),tip.inner_text()
        assert row.bounding_box()==before
        box=tip.bounding_box()
        assert box['x']>=0 and box['x']+box['width']<=391
        assert p.locator('.stat-hint b b').count()==0
        p.mouse.move(1,1)
        assert not tip.count()
    assert not errors,errors
    print('PASS survol et sortie, rôles, plafond, malus, PV/PM, RD, géométrie')
    browser.close()
