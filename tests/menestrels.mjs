// Base de test jetable uniquement, campagne avec session et deux participants.
export async function test({mj,players,campaign,session,scalar,run,assert,uuid}){
 const {c,hero}=players[1],other=players[2];
 const act=(cmd='read',d={},client=c,id=hero)=>scalar(client,'bard_action($1,$2,$3,$4)',id,session,cmd,d);
 const send=async(cmd,d={})=>act(cmd,{version:(await act()).version,...d});
 const perm=value=>run("update character_skills set value=$1 where character_id=$2 and skill_key='leadership'",value,hero);
 await assert.rejects(act('read',{},other.c));
 await perm(95);
 const prior=await act();
 assert.equal(prior.skills.leadership,'Chanter');
 assert.equal(prior.chosen,0);
 for(let i=0;i<7;i++)await send('choose',{n:3});
 await assert.rejects(send('choose',{n:3}));
 await assert.rejects(act('use',{n:1,version:prior.version}));
 for(const [v,total] of [[50,3],[80,21],[85,25],[95,33]]){
   await perm(v);
   const x=await act();
   assert.equal(x.rank+x.ranks.reduce((a,b)=>a+b),total);
 }
 const rest=()=>scalar(mj,"vital_action($1,$2,'group')",campaign,uuid());
 await rest();
 await assert.rejects(send('plus'));
 await assert.rejects(send('give',{target:other.hero,n:6}));
 await send('give',{target:other.hero,n:2});
 assert.equal((await act()).pi,3);
 const gift=await act('read',{},other.c,other.hero);
 assert.equal(gift.gifts,2);
 await act('use',{n:1,version:gift.version},other.c,other.hero);
 await rest();
 assert.equal((await act()).pi,5);
 assert.equal((await act('read',{},other.c,other.hero)).gifts,0);
 await run('select dc_trade.check_article(article) from dc_trade.templates where tile between 239 and 248');
}
