(function(){
const db=JSON.parse(localStorage.getItem('__mockdb')||'{"users":[],"trainers":{},"clients":{},"sessions":{},"templates":{},"measures":{}}');
db.templates=db.templates||{};db.entries=db.entries||{};db.measures=db.measures||{};db.nutrition=db.nutrition||{};const save=()=>localStorage.setItem('__mockdb',JSON.stringify(db));
let sess=JSON.parse(localStorage.getItem('__mocksess')||'null');
const key=t=>(t||'').trim().replace(/\s+/g,' ').toLowerCase();
const ok=d=>Promise.resolve({data:d,error:null});
function from(t){const st={t,f:null};
 const api={
  select(){let F=null;const rows=()=>Object.values(db[t]).filter(x=>(t==='trainers'?x.id===sess.user.id:x.trainer_id===sess.user.id)&&(!F||x[F[0]]===F[1])).map(x=>({id:x.id,data:x.data,by:x.by,client_access:x.client_access,client_token:x.token,setup_code:x.setup_code||"TEST12",client_id:x.client_id,day:x.day,kind:x.kind,img:x.img,created_at:x.created_at,join_code:x.join_code,cal_token:x.cal_token,settings:x.settings||{}}));const q={then:(r,j)=>ok(rows()).then(r,j),gte:()=>q,or:()=>q,eq:(c,v)=>{F=[c,v];return q},maybeSingle:()=>ok(rows()[0]||null)};return q},
  upsert(row){if(t==='trainers'){db.trainers[row.id]={...(db.trainers[row.id]||{}),...row};save();return ok(null)}
    if(t==='nutrition'){db.nutrition[row.id]={...row,trainer_id:sess.user.id};save();return ok(null)}
    const ex=db[t][row.id];if(ex&&ex.trainer_id!==sess.user.id)return Promise.resolve({error:{message:'rls'}});
    if(t==='sessions'&&(!db.clients[row.client_id]||db.clients[row.client_id].trainer_id!==sess.user.id))return Promise.resolve({error:{message:'rls'}});
    db[t][row.id]={client_access:true,token:Math.random().toString(36).slice(2),created_at:new Date().toISOString(),...(ex||{}),...row,trainer_id:sess.user.id};save();return ok(null)},
  delete(){return {eq:(c,v)=>{if(db[t][v]&&db[t][v].trainer_id===sess.user.id)delete db[t][v];save();return ok(null)}}},
  update(p){return {eq:(c,v)=>{const x=db[t][v];if(p.client_token){x.token=p.client_token}if('pin_hash' in p)x.pin=null;Object.assign(x,p);save();return ok(null)}}}};
 return api}
const rpc=(n,a)=>{
 if(n==='trainer_status'){const t=db.trainers[sess.user.id]||{};return ok({active:!!t.active,admin:!!t.admin})}
 if(n==='trainer_activate'){const t=db.trainers[sess.user.id];if(t)return ok({ok:!!t.active});db.trainers[sess.user.id]={id:sess.user.id,name:a.p_name||'',active:true};save();return ok({ok:true})}
 if(n==='redeem_invite'){const iv=(db.invites||{})[(a.p_code||'').toUpperCase()];if(!iv||iv.used)return ok({error:'bad_code'});iv.used=sess.user.id;db.trainers[sess.user.id]={...(db.trainers[sess.user.id]||{}),id:sess.user.id,name:a.p_name,active:true};save();return ok({ok:true})}
 if(n==='create_invite'){db.invites=db.invites||{};const code='CODE'+Object.keys(db.invites).length;db.invites[code]={code,note:a.p_note};save();return ok({code})}
 if(n==='list_invites'){return ok(Object.values(db.invites||{}).map(i=>({code:i.code,note:i.note,used:!!i.used})))}
 if(n==='set_join_code'){const t=db.trainers[sess.user.id];if(!a.p_on){t.join_code=null}else if(!t.join_code||a.p_reset){t.join_code='QR'+Math.random().toString(36).slice(2,8).toUpperCase()}save();return ok({ok:true,code:t.join_code})}
 if(n==='set_cal_token'){const t=db.trainers[sess.user.id];t.cal_token=a.p_on?(t.cal_token||'cal-'+Math.random().toString(36).slice(2)):null;t.settings={...(t.settings||{}),cal:a.p_on};save();return ok({ok:true,token:t.cal_token})}
 if(n==='join_info'){const t=Object.values(db.trainers).find(t=>t.join_code&&t.join_code===String(a.p_code).toUpperCase());return ok(t?{name:t.name}:{error:'not_found'})}
 if(n==='client_join'){const t=Object.values(db.trainers).find(t=>t.join_code&&t.join_code===String(a.p_code).toUpperCase());if(!t)return ok({error:'bad_code'});const cap=x=>x.trim().charAt(0).toUpperCase()+x.trim().slice(1).toLowerCase();const nm=cap(a.p_first)+' '+cap(a.p_last);
   if(Object.values(db.clients).some(c=>c.trainer_id===t.id&&key(c.data.name)===key(nm)))return ok({error:'exists'});const id='q'+Math.random().toString(36).slice(2,10);const token='tok'+Math.random().toString(36).slice(2);
   db.clients[id]={id,trainer_id:t.id,data:{id,name:nm,created:Date.now(),programs:[],joined:'qr'},client_access:true,token};save();return ok({ok:true,token,name:nm})}
 if(n==='client_pin_status'){const c=Object.values(db.clients).find(c=>c.token===a.p_token);return ok(c?{has_pin:!!c.pin}:{error:'not_found'})}
 if(n==='client_set_pin'){const c=Object.values(db.clients).find(c=>c.token===a.p_token);if(!c)return ok({error:'not_found'});c.pin=a.p_pin;save();return ok({ok:true})}
 if(n==='client_delete_my_data'){return ok({ok:true})}
 if(n==='delete_my_trainer_account'){return ok({ok:true})}
 if(n==='client_login'){const k=key(a.p_first+' '+a.p_last);let m=Object.values(db.clients).filter(c=>key(c.data.name)===k&&c.client_access);
   if(a.p_trainer)m=m.filter(c=>key((db.trainers[c.trainer_id]||{}).name).startsWith(key(a.p_trainer)));
   if(!m.length)return ok({error:'not_found'});if(m.length>1)return ok({error:'ambiguous'});const c=m[0];
   const sc=c.setup_code||'TEST12';if(!c.pin){if(!a.p_code)return ok({need_code:true});if(a.p_code.toUpperCase()!==sc)return ok({error:'bad_code',left:3});return ok({token:c.token,setup:true})}if(!a.p_pin)return ok({need_pin:true});if(a.p_pin!==c.pin)return ok({error:'bad_pin',left:3});return ok({token:c.token})}
 const c=Object.values(db.clients).find(c=>c.token===a.p_token&&c.client_access);if(!c)return ok({error:'not_found'});
 if(n==='client_load'){const progs=(c.data.programs||[]).map(p=>({...p,days:p.days.filter(d=>!d.trainerOnly)}));const vis=progs.flatMap(p=>p.days.map(d=>d.id));
   const plan={};Object.entries(c.data.plan||{}).forEach(([k,a])=>plan[k]=a.map(it=>it.mode==='solo'&&vis.includes(it.did)?it:{id:it.id,mode:'trainer'}));
   return ok({client:{id:c.id,name:c.data.name,trainer:(db.trainers[c.trainer_id]||{}).name||'',programs:progs,plan,nutri:c.data.nutri||null,units:c.data.units||null,habits:c.data.habits||[],forms:c.data.forms||null,pkg:(c.data.pkg&&!c.data.pkg.hide)?c.data.pkg:null,tfoods:((db.trainers[c.trainer_id]||{}).settings||{}).foods||[],reports:!!(((db.trainers[c.trainer_id]||{}).settings||{}).reports)},entries:Object.values(db.entries).filter(e=>e.client_id===c.id).sort((a,b)=>a.created_at<b.created_at?-1:1).map(e=>({...e.data,id:e.id,kind:e.kind,by:e.by,at:Date.parse(e.created_at),hasImg:!!e.img})),
   sessions:Object.values(db.sessions).filter(s=>s.client_id===c.id).map(s=>s.by==='client'?s.data:{...s.data,notes:undefined,by:'trainer'}),measures:Object.values(db.measures).filter(m=>m.client_id===c.id).map(m=>({...m.data,id:m.id,by:m.by})),nutrition:Object.values(db.nutrition).filter(x=>x.client_id===c.id).map(x=>({...x.data,day:x.day}))})}
 if(n==='client_save_session'){const ex=db.sessions[a.p_s.id];if(ex&&(ex.by!=='client'||ex.client_id!==c.id))return ok({error:'forbidden'});
   db.sessions[a.p_s.id]={id:a.p_s.id,trainer_id:c.trainer_id,client_id:c.id,by:'client',data:{...a.p_s,cid:c.id,by:'client'}};save();return ok({ok:true})}
 if(n==='client_save_measure'){db.measures[a.p_m.id]={id:a.p_m.id,trainer_id:c.trainer_id,client_id:c.id,by:'client',data:{...a.p_m,cid:c.id,by:'client'}};save();return ok({ok:true})}
 if(n==='client_delete_measure'){const ex=db.measures[a.p_id];if(ex&&ex.by==='client')delete db.measures[a.p_id];save();return ok({ok:true})}
 if(n==='client_save_entry'){const ex=db.entries[a.p_e.id];if(ex&&(ex.by!=='client'||ex.client_id!==c.id))return ok({error:'forbidden'});const d={...a.p_e,cid:c.id,by:'client'};const kind=d.kind;delete d.kind;db.entries[a.p_e.id]={id:a.p_e.id,trainer_id:c.trainer_id,client_id:c.id,kind,by:'client',data:d,img:a.p_img||(ex&&ex.img)||null,created_at:(ex&&ex.created_at)||new Date().toISOString()};save();return ok({ok:true})}
 if(n==='client_delete_entry'){const ex=db.entries[a.p_id];if(ex&&ex.by==='client'&&ex.client_id===c.id)delete db.entries[a.p_id];save();return ok({ok:true})}
 if(n==='client_entry_img'){const ex=db.entries[a.p_id];return ok(ex&&ex.client_id===c.id?ex.img:null)}
 if(n==='client_save_nutri'){const id=c.id+'_'+a.p_n.day;db.nutrition[id]={id,trainer_id:c.trainer_id,client_id:c.id,day:a.p_n.day,data:a.p_n};save();return ok({ok:true})}
 if(n==='client_delete_session'){const ex=db.sessions[a.p_id];if(ex&&ex.by==='client'&&ex.client_id===c.id)delete db.sessions[a.p_id];save();return ok({ok:true})}};
const auth={getSession:()=>ok({session:sess}),onAuthStateChange(){},
 signUp:({email,password,options})=>{const u={id:'u'+db.users.length,email,password,user_metadata:options.data};db.users.push(u);if(db.users.length===1){db.trainers[u.id]={id:u.id,name:options.data.name,active:true,admin:true}}save();sess={user:u};localStorage.setItem('__mocksess',JSON.stringify(sess));return ok({session:sess})},
 signInWithPassword:({email,password})=>{const u=db.users.find(x=>x.email===email&&x.password===password);if(!u)return Promise.resolve({data:{},error:{message:'Invalid login credentials'}});sess={user:u};localStorage.setItem('__mocksess',JSON.stringify(sess));return ok({session:sess})},
 signOut:()=>{sess=null;localStorage.removeItem('__mocksess');return ok(null)}};
const off=()=>localStorage.getItem('__offline')==='1';
const F=t=>{if(off()){const e={error:{message:'Failed to fetch'}};const p=Promise.resolve(e);return{select:()=>p,upsert:()=>p,delete:()=>({eq:()=>p}),update:()=>({eq:()=>p})}}return from(t)};
const RP=(n,a)=>off()?Promise.resolve({error:{message:'Failed to fetch'}}):rpc(n,a);
auth.resetPasswordForEmail=()=>ok({});auth.updateUser=()=>ok({});
const functions={invoke:(n,{body})=>new Promise(r=>setTimeout(()=>r({data:{foods:[{n:'Rice, White, Cooked, Enriched',src:'USDA',cal:130,p:2.7,c:28.2,f:0.3,units:[['cup',158],['oz, cooked',28.4]]},{n:'Fried Rice (Panda Express)',src:'Brand',cal:186,p:4.2,c:30.1,f:5.4,units:[['serving (1 cup)',160]]}]}}),300))};
window.supabase={createClient:()=>({from:F,rpc:RP,auth,functions})};
})();
