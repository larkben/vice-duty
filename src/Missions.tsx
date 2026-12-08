import React,{useState} from 'react';
import {Plus,Clock,Check,LockKeyhole,Pencil,Trash2,Search,Flag} from 'lucide-react';
import {icons,money,Empty} from './ui';

export function MissionBoard({s,act,edit,busy}:any){
 const [filter,setFilter]=useState('active');
 const [search,setSearch]=useState('');
 const [sendBack,setSendBack]=useState('');
 const [note,setNote]=useState('');
 const [deleting,setDeleting]=useState('');
 const list=s.missions.filter((m:any)=>
  (filter==='all'||(filter==='active'?['open','claimed'].includes(m.status):m.status===filter)) &&
  m.title.toLowerCase().includes(search.toLowerCase())
 );
 return <section className="mission-section">
  <div className="section-heading">
   <div><span className="eyebrow">THE DAILY HUSTLE</span><h2>Your missions<span className="heading-dot">.</span></h2></div>
   {s.role==='handler'&&<button id="new-mission" className="primary small" onClick={()=>edit({})}><Plus size={16}/>New mission</button>}
  </div>
  <div className="board-tools">
   <div className="tabs">
    {[['active','Active'],['pending','Sign-off'],['closed','Completed'],['all','All']].map(([id,label])=>
     <button id={'filter-'+id} key={id} className={filter===id?'selected':''} onClick={()=>setFilter(id)}>
      {label}<span>{s.missions.filter((m:any)=>id==='all'||(id==='active'?['open','claimed'].includes(m.status):m.status===id)).length}</span>
     </button>
    )}
   </div>
   <label className="search"><Search size={15}/><input id="mission-search" aria-label="Search missions" placeholder="Find a mission" value={search} onChange={e=>setSearch(e.target.value)}/></label>
  </div>
  <div className="mission-grid">
   {list.map((m:any)=>{
    const Icon=icons[m.category]||Flag;
    return <article className={'mission-card '+m.category.toLowerCase().replace(' ','-')} key={m.id} data-title={m.title}>
     <div className="mission-top"><div className="category-icon"><Icon size={22}/></div><span className={'status '+m.status}>{({open:'Available',claimed:'In progress',pending:'Awaiting sign-off',closed:'Mission passed'})[m.status]}</span></div>
     <small className="category">{m.category}</small>
     <h3>{m.title}</h3>
     <p className="mission-note">{m.note||'Your next move starts here.'}</p>
     {m.feedback&&m.status!=='closed'&&<p className="feedback">Handler feedback: {m.feedback}</p>}
     <div className="mission-meta"><span><Clock size={13}/>{m.due?'Due '+m.due:'No deadline'}</span><span>Assigned by {s.names.handler}</span></div>
     {s.role==='runner'&&<>
      <div className="reward-row">
       <b>+{m.paid?.xp||m.reward.xp} <span>XP</span></b>
       <b className="mint-text">{money(m.paid?.cash||m.reward.cash)} <span>VICE CASH</span></b>
      </div>
      {m.reward.xp!==m.xp&&m.status!=='closed'&&<small className="bonus-note">{m.xp} base XP + skill bonus</small>}
     </>}
     <div className="mission-actions">
      {s.role==='runner'&&['open','claimed'].includes(m.status)&&<>
       {m.status==='open'&&<button disabled={busy} onClick={()=>act('claim',{id:m.id})}>Claim</button>}
       <button className="mission-submit" disabled={busy} onClick={()=>act('submit',{id:m.id},'Submitted. Rewards unlock after her sign-off.')}><Check size={15}/>Mark done</button>
      </>}
      {m.status==='pending'&&(s.role==='runner'?<span className="pending-text"><LockKeyhole size={14}/>Waiting for {s.names.handler}</span>:<>
       <button onClick={()=>{setSendBack(m.id);setNote('')}}>Send back</button>
       <button disabled={busy} className="verify-button" onClick={()=>act('verify',{id:m.id})}><Check size={16}/>Verify</button>
      </>)}
      {s.role==='handler'&&m.status==='open'&&<>
       <button aria-label={'Edit '+m.title} onClick={()=>edit(m)}><Pencil size={14}/>Edit mission</button>
       <button aria-label={'Delete '+m.title} onClick={()=>setDeleting(m.id)}><Trash2 size={15}/></button>
      </>}
      {m.status==='closed'&&<span className="mint-text"><Check size={15}/>Verified · {new Date(m.closed).toLocaleDateString()}</span>}
     </div>
     {sendBack===m.id&&<form className="inline-form" onSubmit={async e=>{e.preventDefault();if(await act('return',{id:m.id,note},'Mission returned. No rewards paid.'))setSendBack('')}}>
      <label>What needs another look?<textarea maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional feedback"/></label>
      <button type="button" onClick={()=>setSendBack('')}>Cancel</button>
      <button disabled={busy}>Return mission</button>
     </form>}
     {deleting===m.id&&<div className="inline-form"><p>Remove this open mission?</p><button onClick={()=>setDeleting('')}>Keep it</button><button disabled={busy} onClick={()=>act('delete',{id:m.id},'Mission removed.')}>Remove mission</button></div>}
    </article>;
   })}
  </div>
  {!list.length&&<Empty title={search?'No missions found':'All clear on this channel'}>
   {search?'Try a different search or clear the field.':filter==='active'?(s.role==='handler'?'Post a mission to get your operation going.':'Your handler can post your next mission.'):'Missions will appear here as your crew makes moves.'}
  </Empty>}
 </section>;
}
