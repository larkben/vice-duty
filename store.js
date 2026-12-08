import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {blank,rank,rewards,income,businesses,categories} from './economy.js';
const fail=(message)=>{throw new Error(message)};
const hash=(pin,salt)=>scryptSync(pin,salt,32).toString('hex');
export class Store{
 constructor(file){this.db=new DatabaseSync(file);this.db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS homes(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS users(role TEXT PRIMARY KEY,name TEXT,salt TEXT,hash TEXT); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,home TEXT,role TEXT,expires INTEGER);`);}
 load(id){const row=this.db.prepare('SELECT data FROM homes WHERE id=?').get(id);return row?JSON.parse(row.data):null;}
 save(id,s){this.db.prepare('INSERT OR REPLACE INTO homes VALUES(?,?)').run(id,JSON.stringify(s));}
 session(home,role){const token=randomBytes(32).toString('hex');this.db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(token,home,role,Date.now()+30*86400000);return token;}
 auth(token){const u=this.db.prepare('SELECT * FROM sessions WHERE token=? AND expires>?').get(token||'',Date.now());if(!u)fail('Please log in again.');return u;}
 view(u){const s=this.load(u.home);return {...s,role:u.role,demo:u.home!=='personal',rank:rank(s.xp),names:s.names,businessCatalog:businesses,missions:s.missions.map(m=>({...m,reward:rewards(s,m)})),businesses:s.businesses.map(b=>({...b,available:income(b)}))};}
 handle(action,b={}){
  if(action==='info')return {configured:!!this.load('personal')};
  if(action==='demo'){const s=blank();s.names={handler:'The Boss',runner:'Player One'};s.xp=740;s.cash=2650;s.points=2;s.missions=[['Kitchen confidential','Dishes',150,'Clear the sink, load the dishwasher, and wipe down the counters.'],['Fresh threads','Laundry',200,'Wash, dry, fold. The full clean-clothes operation.'],['The clean sweep','Deep Clean',300,'Vacuum the living room and give the bathroom a proper clean.'],['Supply run','Errand',175,'Restock the fridge. Don’t forget the snacks.']].map(([title,category,xp,note],i)=>({id:randomBytes(6).toString('hex'),title,category,xp,note,due:'',status:i===3?'pending':'open',created:Date.now(),events:[]}));const home=randomBytes(12).toString('hex');this.save(home,s);const token=this.session(home,'runner');return {token,state:this.view(this.auth(token))};}
  if(action==='setup'){
   if(this.load('personal'))fail('Your crew is already set up. Log in instead.');
   for(const role of ['handler','runner']){if(typeof b[role+'Name']!=='string'||!b[role+'Name'].trim()||b[role+'Name'].length>30||!/^\d{4,12}$/.test(b[role+'Pin']))fail('Use a name and a 4–12 digit PIN for each player.');}
   if(b.handlerPin===b.runnerPin)fail('Choose different PINs for the two roles.');
   this.db.exec('BEGIN');try{const s=blank();s.names={handler:b.handlerName.trim(),runner:b.runnerName.trim()};this.save('personal',s);for(const role of ['handler','runner']){const salt=randomBytes(16).toString('hex');this.db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(role,s.names[role],salt,hash(b[role+'Pin'],salt));}this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}const token=this.session('personal','handler');return {token,state:this.view(this.auth(token))};
  }
  if(action==='login'){const u=this.db.prepare('SELECT * FROM users WHERE role=?').get(b.role||'');if(!u||typeof b.pin!=='string'||b.pin.length>12||!timingSafeEqual(Buffer.from(u.hash,'hex'),Buffer.from(hash(b.pin,u.salt),'hex')))fail('That PIN does not match.');const token=this.session('personal',u.role);return {token,state:this.view(this.auth(token))};}
  const u=this.auth(b.token);
  if(action==='state')return this.view(u);
  if(action==='logout'){this.db.prepare('DELETE FROM sessions WHERE token=?').run(b.token);return {ok:true};}
  if(action==='switch'){if(u.home==='personal')fail('Log out to switch player.');u.role=u.role==='runner'?'handler':'runner';this.db.prepare('UPDATE sessions SET role=? WHERE token=?').run(u.role,b.token);return this.view(u);}
  const s=this.load(u.home);
  this.mutate(action,b,u,s);
  this.save(u.home,s);return this.view(u);
 }
 mutate(action,b,u,s){
  const requireRole=r=>{if(u.role!==r)fail('This action belongs to the '+r+'.');};
  const log=text=>s.history.unshift({id:randomBytes(6).toString('hex'),text,time:Date.now(),actor:s.names[u.role]});
  if(action==='create'||action==='edit'){
   requireRole('handler');const old=s.missions.find(m=>m.id===b.id);if(action==='edit'&&(!old||old.status!=='open'))fail('Only open missions can be edited.');
   if(typeof b.title!=='string'||!b.title.trim()||b.title.length>80||!categories.includes(b.category)||!Number.isInteger(b.xp)||b.xp<10||b.xp>10000||typeof b.note!=='string'||b.note.length>1000||typeof b.due!=='string'||(b.due&&!/^\d{4}-\d{2}-\d{2}$/.test(b.due)))fail('Check the mission fields. XP must be 10–10,000.');
   const fields={title:b.title.trim(),category:b.category,xp:b.xp,note:b.note,due:b.due};if(old)Object.assign(old,fields);else s.missions.unshift({...fields,id:randomBytes(6).toString('hex'),status:'open',created:Date.now(),events:[]});log((old?'Updated: ':'Posted: ')+fields.title);return;
  }
  if(['claim','submit','verify','return','delete'].includes(action)){
   const m=s.missions.find(m=>m.id===b.id);if(!m)fail('Mission not found.');
   requireRole(['claim','submit'].includes(action)?'runner':'handler');
   if(action==='delete'){if(m.status!=='open')fail('Only open missions can be removed.');s.missions=s.missions.filter(x=>x.id!==m.id);log('Removed: '+m.title);return;}
   if(action==='claim'){if(m.status!=='open')fail('Mission is not open.');m.status='claimed';}
   if(action==='submit'){if(!['open','claimed'].includes(m.status))fail('Mission already submitted.');m.status='pending';}
   if(action==='return'){if(m.status!=='pending')fail('Mission is not awaiting sign-off.');if(typeof b.note!=='string'||b.note.length>1000)fail('Keep feedback under 1,000 characters.');m.status='open';m.feedback=b.note;}
   if(action==='verify'){if(m.status!=='pending')fail('Mission is not awaiting sign-off.');const r=rewards(s,m),before=rank(s.xp).level;s.xp+=r.xp;s.cash+=r.cash;s.points+=rank(s.xp).level-before;m.status='closed';m.paid=r;m.closed=Date.now();}
   m.events.push({action,time:Date.now(),actor:s.names[u.role],note:action==='return'?b.note:''});log(({claim:'Claimed',submit:'Submitted for sign-off',return:'Sent back',verify:'Verified'})[action]+': '+m.title);return;
  }
  requireRole('runner');
  if(action==='skill'){if(!Object.hasOwn(s.skills,b.skill))fail('Unknown skill.');if(s.points<1||s.skills[b.skill]>=5)fail('Not enough skill points, or track maxed out.');s.points--;s.skills[b.skill]++;log('Upgraded '+b.skill);return;}
  if(action==='buy'){const def=businesses.find(x=>x.id===b.id);if(!def)fail('Unknown business.');const owned=s.businesses.find(x=>x.id===b.id);if(owned?.tier>=4)fail('Business is at its maximum tier.');const cost=def.price*((owned?.tier||0)+1);if(s.cash<cost)fail('Not enough Vice Cash.');s.cash-=cost;if(owned){const earned=income(owned);s.cash+=earned.cash;s.points+=earned.points;owned.credit=earned.fraction;owned.collected=Date.now();owned.tier++;}else s.businesses.push({id:b.id,tier:1,collected:Date.now(),credit:0});log((owned?'Upgraded ':'Purchased ')+def.name);return;}
  if(action==='collect'){const owned=s.businesses.find(x=>x.id===b.id);if(!owned)fail('You do not own this business.');const earned=income(owned);if(!earned.cash&&!earned.points)fail('Income is still building. Check back shortly.');s.cash+=earned.cash;s.points+=earned.points;owned.collected=Date.now();owned.credit=earned.fraction;log('Collected $'+earned.cash+' and '+earned.points+' skill points');return;}
  fail('Unknown action.');
 }
 close(){this.db.close();}
}
