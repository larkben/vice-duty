import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {Store} from './store.js';
import {income} from './economy.js';
import {handler} from './server.js';
import {Readable} from 'node:stream';
const fixture={handlerName:'Test Handler',handlerPin:'793124',runnerName:'Test Runner',runnerPin:'682415'};
test('accounts, approval gate, edits, economy and SQLite restart',()=>{
 const dir=mkdtempSync(join(process.env.TMPDIR,'vice-test-'));let db=new Store(join(dir,'test.sqlite'));
 try{
 const h=db.handle('setup',fixture).token;
 assert.throws(()=>db.handle('setup',fixture));
 assert.throws(()=>db.handle('login',{role:'runner',pin:'9999'}));
 const r=db.handle('login',{role:'runner',pin:fixture.runnerPin}).token;
 const call=(action,body={},token=h)=>db.handle(action,{...body,token});
 const fields={title:'QA surprise mission',category:'Surprise',xp:375,note:'Keep this unusual note',due:'2027-03-17'};
 let s=call('create',fields);const id=s.missions[0].id;
 assert.throws(()=>call('create',fields,r));
 s=call('edit',{...fields,id,title:'QA edited mission',category:'Deep Clean'});
 assert.equal(s.missions[0].note,fields.note);assert.equal(s.missions[0].due,fields.due);assert.equal(s.missions[0].xp,375);
 assert.throws(()=>call('edit',{...fields,id,xp:-10}));
 assert.equal(call('state').missions[0].title,'QA edited mission');
 assert.equal(call('state').missions[0].category,'Deep Clean');
 assert.throws(()=>call('verify',{id}));
 call('claim',{id},r);s=call('submit',{id},r);assert.equal(s.xp,0);assert.equal(s.cash,0);
 assert.throws(()=>call('verify',{id},r));
 s=call('return',{id,note:'One more pass'});assert.equal(s.missions[0].status,'open');assert.equal(s.xp,0);
 call('submit',{id},r);s=call('verify',{id});assert.equal(s.xp,375);assert.equal(s.cash,3750);assert.equal(s.points,2);
 assert.throws(()=>call('verify',{id}));assert.throws(()=>call('submit',{id},r));
 assert.throws(()=>call('skill',{skill:'hustle'}));
 s=call('skill',{skill:'hustle'},r);assert.equal(s.skills.hustle,1);assert.equal(s.points,1);
 s=call('buy',{id:'window'},r);assert.equal(s.cash,2250);assert.equal(s.businesses[0].tier,1);
 assert.throws(()=>call('buy',{id:'palm'},r));
 const home=db.load('personal');home.businesses[0].collected=Date.now()-16*3600000;db.save('personal',home);
 s=call('collect',{id:'window'},r);assert.equal(s.cash,3210);assert.equal(s.points,2);
 s=call('buy',{id:'window'},r);assert.equal(s.businesses[0].tier,2);assert.equal(s.cash,210);
 assert.throws(()=>call('collect',{id:'window'},r));
 s=call('create',{...fields,title:'Bonus mission',xp:100});const bonus=s.missions[0].id;
 call('submit',{id:bonus},r);s=call('verify',{id:bonus});assert.equal(s.missions[0].paid.xp,105);
 const saved=call('state');db.close();db=new Store(join(dir,'test.sqlite'));
 assert.deepEqual(call('state').missions,saved.missions);assert.equal(call('state').xp,480);assert.equal(call('state').businesses[0].tier,2);
 s=call('create',fields);call('delete',{id:s.missions[0].id});assert.equal(call('state').missions.length,2);
 call('logout',{},r);assert.throws(()=>call('state',{},r));
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
test('passive income caps and skill fractions',()=>{
 const now=Date.now(),b={id:'window',tier:4,collected:now-48*3600000,credit:0};
 assert.deepEqual(income(b,now),{cash:3840,points:4,fraction:0});
 assert.deepEqual(income({...b,collected:now+1000},now),{cash:0,points:0,fraction:0});
});
test('same-origin JSON handler supports explicit session and rejects invalid auth',async()=>{
 const store=new Store(':memory:');const handle=handler(store);
 async function request(action,body){const req=Readable.from([JSON.stringify(body)]);req.url='/api/'+action;req.method='POST';req.socket={remoteAddress:'test'};let status=200,out;const res={setHeader(){},writeHead(n){status=n;},end(value){out=JSON.parse(value)}};await handle(req,res);return {status,out};}
 try{const demo=await request('demo',{});assert.equal(demo.status,200);const token=demo.out.token;const state=await request('state',{token});assert.equal(state.out.role,'runner');assert.equal((await request('state',{token:'invalid'})).status,400);}finally{store.close();}
});
