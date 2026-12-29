# Journal filtré simulé et diagnostic sans identifiants. Exécuter depuis la racine.
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=which('chromium'))
    p=b.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_content('<section id="journal"><h3>Journal</h3></section>')
    p.add_style_tag(content='.event-feed{height:150px;overflow:auto}')
    for f in ['dashboard','talents','journal']:
        p.add_script_tag(path=f+'.js')
    table=Path('table.js').read_text()
    p.add_script_tag(content=table[table.index('    const node ='):table.index('    function presence(')]+table[table.index('    function diagnostics('):table.index('    function mount(room,campaign')])
    p.evaluate("""async()=>{
      window.Dice2D={bind:()=>()=>{},parse:()=>null};
      window.rows=Array.from({length:1000},(_,i)=>({id:i+1,kind:'message',payload:{text:'test-secret-'+i},created_at:Date.now()}));
      window.reads=[];
      window.db={getChannels:()=>[{state:'joined',topic:'test-secret'}],from(){
        let result=rows;
        return {select(){return this},eq(k,v){if(k==='kind')result=result.filter(o=>o[k]===v);return this},
          order(k,opt){if(opt)result=result.slice().reverse();return this},
          lt(k,v){result=result.filter(o=>o[k]<v);return this},
          gt(k,v){result=result.filter(o=>o[k]>v);return this},
          limit(n){result=result.slice(0,n);return this},
          async abortSignal(){reads.push(result.length);return {data:result}}};
      }};
      window.session={id:'test-secret',clock:{watch(){return ()=>{}},running:()=>1,rejoins:2}};
      window.log60=SessionJournal.mount(journal,session,true,()=>{});
      await log60.sync();
      window.clean=diagnostics(journal,session,{},dcNode('span','','Connecté'));
    }""")
    assert p.evaluate('reads')==[100,0]
    assert p.locator('.event').count()==100
    p.get_by_text('Charger les entrées précédentes').click()
    assert p.locator('.event').count()==200
    p.evaluate("""async()=>{
      rows.push({id:1001,kind:'message',payload:{text:'message récent'},created_at:Date.now()});
      await Promise.all([log60.sync(),log60.sync()]);
      await log60.sync();
    }""")
    assert p.locator('.event').count()==201
    assert p.get_by_text('message récent').count()==1
    p.get_by_text('Diagnostic',exact=True).click()
    report=p.locator('pre').inner_text()
    assert 'test-secret' not in report and '1/1' in report
    p.get_by_text('Fermer',exact=True).click()
    p.evaluate('''async()=>{
      rows.push({id:1002,kind:'message',payload:{clearJournal:true}},
                {id:1003,kind:'message',payload:{text:'Après coupure'},created_at:Date.now()});
      await log60.sync();
    }''')
    assert p.locator('.event').count()==1
    assert p.get_by_text('Après coupure').count()==1
    assert not p.get_by_text('Charger les entrées précédentes').count()
    p.evaluate('clean();log60.stop()')
    assert not errors,errors
    print('PASS journal paginé, déduplication et diagnostic')
    b.close()
