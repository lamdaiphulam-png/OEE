/* Dùng chung cho trang công nhân (app.js) và trang quản lý (quanly.js):
   mô hình dữ liệu phân ca theo từng công nhân, tính giờ xe, gọi máy chủ. */
(function(){
"use strict";
const DOW=["CN","T2","T3","T4","T5","T6","T7"];
const WEEK=[1,2,3,4,5,6,0]; // thứ tự hiển thị T2 → CN
const MIN=60000;
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const hm=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const parseYmd=s=>{const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const atTime=(base,t)=>{const[h,m]=t.split(":").map(Number);const x=new Date(base);x.setHours(h,m,0,0);return x};
const today0=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const norm=s=>String(s??"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d").replace(/\s+/g," ").trim();
const uid=p=>p+Math.random().toString(36).slice(2,7);

/* Chuẩn hoá dữ liệu về dạng hiện tại:
   { version, updatedNote, reportUrl, shifts:{S1:{name,start,end}}, stops:[{id,name,times}],
     workers:[{id,name,team,stop,roster:[7 mã ca, chỉ số 0 = CN],overrides:{ngày:mã ca}}] }
   Dữ liệu cũ (phân ca theo tổ, team là mã tổ) được chuyển sang phân ca theo từng người. */
function migrate(src){
  if(!src||typeof src!=="object")return null;
  const d=clone(src);
  d.shifts=d.shifts||{};d.stops=Array.isArray(d.stops)?d.stops:[];d.workers=Array.isArray(d.workers)?d.workers:[];
  const teams=Array.isArray(d.teams)?d.teams:[];
  d.workers=d.workers.map(w=>{
    const t=teams.find(x=>x.id===w.team);
    const roster=Array.isArray(w.roster)&&w.roster.length===7?w.roster:(t&&t.roster?t.roster.slice():["OFF","OFF","OFF","OFF","OFF","OFF","OFF"]);
    const overrides=w.overrides&&typeof w.overrides==="object"?w.overrides:(t&&t.overrides?clone(t.overrides):{});
    const o={id:String(w.id),name:String(w.name||w.id),team:t?t.name:String(w.team||""),stop:String(w.stop||""),roster,overrides};
    if(w.unscheduled)o.unscheduled=true;
    return o;
  });
  delete d.teams;
  d.stops.forEach(s=>{s.times=s.times||{};s.id=String(s.id||uid("d"))});
  d.schema=3;
  return d;
}
function teamsOf(d){return [...new Set(d.workers.map(w=>w.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"))}
function stopById(d,id){return d.stops.find(s=>s.id===id)||null}
function shiftFor(w,ds){return (w.overrides&&w.overrides[ds])??w.roster[parseYmd(ds).getDay()]}
function instance(d,w,ds){
  if(!w)return null;
  const id=shiftFor(w,ds),sh=d.shifts[id];if(!sh)return null;
  const base=parseYmd(ds),start=atTime(base,sh.start);
  const stop=stopById(d,w.stop),pt=stop&&stop.times[id];
  let pick=pt?atTime(base,pt):new Date(start.getTime()-45*MIN);
  if(pick>start)pick=addDays(pick,-1);
  return {date:ds,id,name:sh.name,start,pick,stopName:stop?stop.name:"(chưa có điểm đón)"};
}
/* Gọi máy chủ Apps Script. POST dạng text/plain để trình duyệt không phải hỏi trước (CORS). */
async function api(url,payload){
  let r;
  try{r=await fetch(url,{method:"POST",redirect:"follow",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(payload)})}
  catch(e){throw new Error(navigator.onLine?"Máy chủ từ chối kết nối. Kiểm tra quyền truy cập của ứng dụng web là \"Bất kỳ ai\".":"Điện thoại đang mất mạng.")}
  const text=await r.text();
  try{return JSON.parse(text)}catch(e){throw new Error("Máy chủ trả về trang lạ (mã "+r.status+"). Có thể ứng dụng web chưa để quyền \"Bất kỳ ai\" hoặc cần triển khai lại.")}
}
async function getJSON(url){
  const r=await fetch(url,{cache:"no-store",redirect:"follow"});const t=await r.text();
  try{return JSON.parse(t)}catch(e){throw new Error("Máy chủ trả về trang lạ (mã "+r.status+").")}
}
/* Đọc cấu hình chung: địa chỉ máy chủ (và bản lịch mẫu, không có danh sách công nhân). */
async function loadConfig(){
  const r=await fetch("data/lich-xe.json?t="+Date.now(),{cache:"no-store"});
  if(!r.ok)throw new Error("Không tải được lich-xe.json ("+r.status+")");
  return migrate(await r.json());
}
/* Tải lịch từ máy chủ. auth = {token} (công nhân: chỉ lịch của mình) hoặc {user,pass} (quản lý).
   Trả về {data} hoặc {error, auth:false} khi phiên hết hạn. */
async function loadSchedule(auth){
  const cfg=await loadConfig();
  if(!cfg.reportUrl)return {data:Object.assign(cfg,{source:"file"})};
  const j=await api(cfg.reportUrl,auth.token?{action:"me",token:auth.token}:{action:"data",user:auth.user,pass:auth.pass});
  if(!j.ok)return {error:j.error,auth:j.auth};
  if(!j.data){cfg.workers=cfg.workers||[];return {data:Object.assign(cfg,{source:"file"})}}
  const d=migrate(j.data);d.reportUrl=cfg.reportUrl;d.source="server";
  return {data:d,token:j.token};
}
const ROLES={admin:"Admin",quanly:"Quản lý",totruong:"Tổ trưởng"};

window.XD={DOW,WEEK,MIN,pad,ymd,hm,parseYmd,addDays,atTime,today0,clone,esc,norm,uid,migrate,teamsOf,stopById,shiftFor,instance,api,getJSON,loadConfig,loadSchedule,ROLES};
})();
