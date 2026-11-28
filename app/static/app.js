(() => {
"use strict";
const SHIFTS = [
  {id:"C1", name:"Ca 1", from:"06:00", to:"14:00"},
  {id:"C2", name:"Ca 2", from:"14:00", to:"22:00"},
  {id:"C3", name:"Ca 3", from:"22:00", to:"06:00"},
];
const TYPES = {PM:"Bảo trì phòng ngừa (PM)", CM:"Sửa chữa sự cố (CM)", KT:"Kiểm tra định kỳ", CT:"Cải tiến / Kaizen"};
const STATUS = {todo:"Chờ làm", doing:"Đang làm", done:"Hoàn thành", hold:"Tạm hoãn"};
const PRIO = {cao:"Cao", tb:"Trung bình", thap:"Thấp"};
const ROLES = ["Trưởng ca","Kỹ thuật viên cơ khí","Kỹ thuật viên điện","Kỹ thuật viên tự động hóa","Thợ hàn / gia công","Kho vật tư"];
const PSTATUS = {plan:"Kế hoạch", run:"Đang triển khai", done:"Hoàn tất", stop:"Tạm dừng"};
const ACCESS = {manager:"Trưởng ca / quản lý", staff:"Nhân viên"};
const DOW = ["CN","T2","T3","T4","T5","T6","T7"];
const HOURS_PER_SHIFT = 8;
const REFRESH_MS = 30000;

const state = {me:null, members:[], projects:[], tasks:[], tab:"lich", weekStart:mondayOf(new Date()), filterProj:"", filterMember:"", loaded:false};
const isManager = () => state.me && state.me.access === "manager";
const canChangeStatus = t => isManager() || (state.me && t.assignee_id === state.me.id);

/* ---------- helpers ---------- */
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  if (attrs) for (const [k,v] of Object.entries(attrs)){
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()){ if (k == null || k === false) continue; el.append(k instanceof Node ? k : document.createTextNode(String(k))); }
  return el;
}
function pad(n){return String(n).padStart(2,"0")}
function ymd(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function mondayOf(d){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());const w=(x.getDay()+6)%7;x.setDate(x.getDate()-w);return x}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x}
function fmtD(s){if(!s)return "–";const [y,m,d]=s.split("-");return d+"/"+m}
function str(v){return typeof v==="string"?v:(v==null?"":String(v))}
function num(v){const n=Number(v);return Number.isFinite(n)?n:0}
function idOrNull(v){return v===""||v==null?null:Number(v)}
function currentShift(now=new Date()){
  const hm = now.getHours()*60+now.getMinutes();
  if (hm>=360 && hm<840) return {s:SHIFTS[0], date:ymd(now)};
  if (hm>=840 && hm<1320) return {s:SHIFTS[1], date:ymd(now)};
  return {s:SHIFTS[2], date: hm<360 ? ymd(addDays(now,-1)) : ymd(now)};
}
const byId = (arr,id) => arr.find(x=>x.id===id);
const memberName = id => { const m = byId(state.members,id); return m ? str(m.name) : "Chưa giao"; };
const shiftName = id => (SHIFTS.find(s=>s.id===id)||{name:"–"}).name;
function toast(msg){const t=h("div",{class:"toast",role:"status"},msg);document.body.append(t);setTimeout(()=>t.remove(),2800)}
function armedDelete(label, fn){
  let armed=false, timer;
  const b = h("button",{type:"button",class:"danger",onclick:async()=>{
    if(!armed){armed=true;b.classList.add("armed");b.textContent="Bấm lần nữa để xóa";timer=setTimeout(()=>{armed=false;b.classList.remove("armed");b.textContent=label},3000);return}
    clearTimeout(timer); await fn();
  }},label);
  return b;
}

/* ---------- API ---------- */
async function api(method, path, body){
  const res = await fetch(path, {method, credentials:"same-origin",
    headers: body ? {"Content-Type":"application/json"} : {}, body: body ? JSON.stringify(body) : undefined});
  if (res.status === 401 && path !== "/api/login"){ state.me=null; showLogin("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại."); throw new Error("401"); }
  if (!res.ok){
    let msg = "Lỗi " + res.status;
    try{ const j = await res.json(); if (typeof j.detail === "string") msg = j.detail; else if (Array.isArray(j.detail)) msg = j.detail.map(d=>str(d.msg).replace(/^Value error, /,"")).join("; "); }catch(e){}
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}
async function loadAll(){
  try{
    const [members, projects, tasks] = await Promise.all([api("GET","/api/members"), api("GET","/api/projects"), api("GET","/api/tasks")]);
    Object.assign(state,{members,projects,tasks,loaded:true});
    setConn("on","Đã cập nhật lúc "+new Date().toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"}));
    render();
  }catch(e){ if (e.message!=="401") setConn("off","Không tải được dữ liệu: "+e.message); }
}
async function mutate(method, path, body, okMsg){
  try{ await api(method, path, body); if (okMsg) toast(okMsg); await loadAll(); return true; }
  catch(e){ if (e.message!=="401") toast(e.message); return false; }
}
function setConn(kind, txt){ document.getElementById("connDot").className="dot "+kind; document.getElementById("connTxt").textContent=txt; }

/* ---------- login ---------- */
function showLogin(msg){
  document.getElementById("appRoot").hidden=true;
  const root=document.getElementById("loginRoot"); root.hidden=false;
  const err=h("div",{class:"err",role:"alert"},msg||"");
  const f=h("form",{class:"login"},
    h("div",{class:"brand"},h("div",{class:"hazard","aria-hidden":"true"}),h("div",null,h("div",{class:"lbl"},"Bảo trì · Điều độ ca"),h("h1",null,"Đội Bảo Trì Ca"))),
    h("label",{class:"field"},h("span",{class:"lbl"},"Tên đăng nhập"),h("input",{id:"lu",name:"username",autocomplete:"username",required:true})),
    h("label",{class:"field"},h("span",{class:"lbl"},"Mật khẩu"),h("input",{id:"lp",name:"password",type:"password",autocomplete:"current-password",required:true})),
    err, h("button",{class:"primary",type:"submit"},"Đăng nhập"));
  f.onsubmit=async e=>{e.preventDefault();const fd=Object.fromEntries(new FormData(f));
    try{ state.me=await api("POST","/api/login",fd); startApp(); }catch(x){ err.textContent=x.message; }};
  root.replaceChildren(f); f.querySelector("input").focus();
}
let timer=null;
function startApp(){
  document.getElementById("loginRoot").hidden=true;
  document.getElementById("appRoot").hidden=false;
  const who=document.getElementById("who");
  who.replaceChildren(h("span",null,str(state.me.name)),h("span",{class:"pill "+(isManager()?"st-doing":"st-todo")},ACCESS[state.me.access]),
    h("button",{type:"button",class:"ghost",onclick:async()=>{try{await api("POST","/api/logout")}catch(e){} state.me=null; clearInterval(timer); showLogin("Đã đăng xuất.");}},"Đăng xuất"));
  loadAll();
  clearInterval(timer);
  timer=setInterval(()=>{ if(!document.hidden && !document.getElementById("dlg").open) loadAll(); }, REFRESH_MS);
}

/* ---------- summary ---------- */
function renderStatus(){
  const {s,date}=currentShift();
  document.getElementById("sNow").textContent=s.name;
  document.getElementById("sNowT").textContent=s.from+"–"+s.to+" · "+fmtD(date);
  const inShift = state.tasks.filter(t=>t.date===date && t.shift===s.id);
  document.getElementById("sShiftTasks").textContent=inShift.length;
  document.getElementById("sShiftDone").textContent=inShift.filter(t=>t.status==="done").length+" đã xong";
  const crew = state.members.filter(m=>m.shift===s.id);
  document.getElementById("sCrew").textContent=crew.length;
  document.getElementById("sCrewOf").textContent="trên tổng "+state.members.length+" người";
  const today=ymd(new Date());
  document.getElementById("sOver").textContent=state.tasks.filter(t=>t.date && t.date<today && t.status!=="done").length;
  const ws=ymd(state.weekStart), we=ymd(addDays(state.weekStart,6));
  document.getElementById("sDown").textContent=state.tasks.filter(t=>t.date>=ws&&t.date<=we).reduce((a,t)=>a+num(t.downtime_min),0);
}

/* ---------- views ---------- */
function emptyState(){
  return h("div",{class:"empty"},
    h("h2",null,"Chưa có công việc nào"),
    isManager()
      ? [h("ol",null,h("li",null,"Thêm nhân sự và phân ca mặc định (Ca 1, 2, 3)."),h("li",null,"Tạo dự án bảo trì (ví dụ: kế hoạch PM quý)."),h("li",null,"Giao công việc theo ngày, ca và người phụ trách.")),
         h("div",{style:"display:flex;gap:8px;flex-wrap:wrap"},h("button",{class:"primary",type:"button",onclick:()=>openMember()},"+ Thêm nhân sự"),h("button",{type:"button",onclick:()=>openTask()},"+ Giao việc"))]
      : h("p",{class:"muted",style:"margin:0"},"Trưởng ca chưa giao việc. Công việc của bạn sẽ hiện ở đây."));
}
function taskCard(t, opts={}){
  const meta=[];
  if (!opts.noAssignee) meta.push(memberName(t.assignee_id));
  if (t.equipment) meta.push(str(t.equipment));
  if (num(t.hours)) meta.push(num(t.hours)+"h");
  if (num(t.downtime_min)) meta.push("dừng "+num(t.downtime_min)+"′");
  if (opts.showDate) meta.push(fmtD(t.date)+" · "+shiftName(t.shift));
  return h("button",{type:"button",class:"tcard type-"+(TYPES[t.type]?t.type:"PM")+(t.status==="done"?" done":""),onclick:()=>openTask(t)},
    h("span",{class:"t"},str(t.title)||"(không tên)"),
    h("span",{class:"m"},...meta.map(x=>h("span",null,x)),
      t.priority==="cao"?h("span",{class:"pr-cao"},"● Ưu tiên cao"):null));
}
function filteredTasks(){
  return state.tasks.filter(t=>(!state.filterProj||t.project_id===Number(state.filterProj))&&(!state.filterMember||t.assignee_id===Number(state.filterMember)));
}
function filters(){
  const ps=h("select",{class:"inline",id:"fProj","aria-label":"Lọc theo dự án",onchange:e=>{state.filterProj=e.target.value;render()}},h("option",{value:""},"Tất cả dự án"),...state.projects.map(p=>h("option",{value:p.id,selected:String(state.filterProj)===String(p.id)},str(p.code||p.name))));
  const ms=h("select",{class:"inline",id:"fMem","aria-label":"Lọc theo nhân sự",onchange:e=>{state.filterMember=e.target.value;render()}},h("option",{value:""},"Tất cả nhân sự"),
    state.me?h("option",{value:state.me.id,selected:String(state.filterMember)===String(state.me.id)},"Việc của tôi"):null,
    ...state.members.filter(m=>!state.me||m.id!==state.me.id).map(m=>h("option",{value:m.id,selected:String(state.filterMember)===String(m.id)},str(m.name))));
  return [ps,ms];
}
function legend(){
  const c={PM:"var(--info)",CM:"var(--bad)",KT:"var(--ok)",CT:"var(--accent)"};
  return h("div",{class:"legend"},...Object.entries(TYPES).map(([k,v])=>h("span",null,h("i",{style:"background:"+c[k]}),v)));
}
const addTaskBtn = () => isManager()?h("button",{class:"primary",type:"button",onclick:()=>openTask()},"+ Giao việc"):h("span",{class:"ro-note"},"Bạn đổi được trạng thái việc được giao cho mình.");

function viewLich(){
  const ws=state.weekStart, days=[...Array(7)].map((_,i)=>addDays(ws,i)), today=ymd(new Date());
  const tasks=filteredTasks();
  const bar=h("div",{class:"toolbar"},
    h("div",{class:"grp"},
      h("button",{type:"button",onclick:()=>{state.weekStart=addDays(ws,-7);render()}},"‹ Tuần trước"),
      h("button",{type:"button",onclick:()=>{state.weekStart=mondayOf(new Date());render()}},"Tuần này"),
      h("button",{type:"button",onclick:()=>{state.weekStart=addDays(ws,7);render()}},"Tuần sau ›"),
      h("span",{class:"mono"},fmtD(ymd(days[0]))+" – "+fmtD(ymd(days[6]))+"/"+days[6].getFullYear())),
    h("div",{class:"grp"},...filters(),addTaskBtn()));
  const g=h("div",{class:"sched"});
  g.append(h("div",{class:"hd"},"Ca"));
  days.forEach(d=>g.append(h("div",{class:"hd"+(ymd(d)===today?" today":"")},DOW[d.getDay()]+" "+fmtD(ymd(d)))));
  for (const s of SHIFTS){
    const crew=state.members.filter(m=>m.shift===s.id);
    g.append(h("div",{class:"shift"},h("b",{style:"font-family:var(--f-head);font-size:15px"},s.name),h("span",{class:"mono muted",style:"font-size:11px"},s.from+"–"+s.to),h("span",{class:"muted",style:"font-size:11px"},crew.length+" người")));
    for (const d of days){
      const date=ymd(d), list=tasks.filter(t=>t.date===date&&t.shift===s.id).sort((a,b)=>(a.priority==="cao"?0:1)-(b.priority==="cao"?0:1));
      const hrs=list.reduce((a,t)=>a+num(t.hours),0), cap=crew.length*HOURS_PER_SHIFT;
      g.append(h("div",{class:"cell"},
        crew.length?h("div",{class:"crew"},...crew.map(m=>h("span",{class:"chip",title:str(m.role)},str(m.name)))):null,
        ...list.map(t=>taskCard(t)),
        h("div",{class:"foot"},h("span",{class:"mono",style:cap&&hrs>cap?"color:var(--bad)":""},hrs+"/"+cap+"h"),
          isManager()?h("button",{type:"button",class:"add ghost",onclick:()=>openTask({date,shift:s.id}),"aria-label":"Thêm việc "+s.name+" "+fmtD(date)},"+ việc"):null)));
    }
  }
  return [bar, h("div",{class:"sched-scroll"},g), legend()];
}

function viewViec(){
  const tasks=filteredTasks().slice().sort((a,b)=>str(a.date).localeCompare(str(b.date))||str(a.shift).localeCompare(str(b.shift)));
  const bar=h("div",{class:"toolbar"},h("div",{class:"grp"},...filters()),addTaskBtn());
  const board=h("div",{class:"board"});
  const order=["todo","doing","hold","done"];
  for (const st of order){
    const list=tasks.filter(t=>(STATUS[t.status]?t.status:"todo")===st);
    const col=h("div",{class:"col"},h("h3",null,h("span",{class:"st-"+st},STATUS[st]),h("span",{class:"mono muted"},list.length)));
    for (const t of list){
      col.append(h("div",{style:"display:flex;flex-direction:column;gap:4px"},taskCard(t,{showDate:true}),
        canChangeStatus(t)?h("div",{class:"row"},...order.filter(o=>o!==st).map(o=>h("button",{type:"button",onclick:()=>mutate("PATCH","/api/tasks/"+t.id+"/status",{status:o},"Đã chuyển sang "+STATUS[o])},"→ "+STATUS[o]))):null));
    }
    if(!list.length) col.append(h("span",{class:"muted",style:"font-size:12px"},"Trống"));
    board.append(col);
  }
  return [bar,board,legend()];
}

function viewNhanSu(){
  const ws=ymd(state.weekStart), we=ymd(addDays(state.weekStart,6));
  const bar=h("div",{class:"toolbar"},h("span",{class:"muted"},"Tải công việc tuần "+fmtD(ws)+" – "+fmtD(we)+" (5 ca × "+HOURS_PER_SHIFT+"h = "+(5*HOURS_PER_SHIFT)+"h/tuần)"),
    isManager()?h("button",{class:"primary",type:"button",onclick:()=>openMember()},"+ Thêm nhân sự"):null);
  const tb=h("tbody");
  const cap=5*HOURS_PER_SHIFT;
  for (const m of state.members){
    const mine=state.tasks.filter(t=>t.assignee_id===m.id&&t.date>=ws&&t.date<=we);
    const hrs=mine.reduce((a,t)=>a+num(t.hours),0), pct=Math.min(100,Math.round(hrs/cap*100));
    const open=state.tasks.filter(t=>t.assignee_id===m.id&&t.status!=="done").length;
    tb.append(h("tr",null,
      h("td",null,h("b",null,str(m.name)),m.phone?h("div",{class:"mono muted",style:"font-size:12px"},str(m.phone)):null),
      h("td",null,str(m.role)),
      h("td",null,shiftName(m.shift)),
      h("td",{class:"muted"},str(m.skill)),
      h("td",null,m.has_login?h("span",null,h("span",{class:"mono"},str(m.username))," ",h("span",{class:"pill "+(m.access==="manager"?"st-doing":"st-todo")},ACCESS[m.access])):h("span",{class:"muted"},"Không đăng nhập")),
      h("td",null,h("div",{style:"display:flex;gap:8px;align-items:center"},h("div",{class:"bar load"+(hrs>cap?" over":pct>=80?" hi":""),style:"flex:1"},h("i",{style:"width:"+pct+"%"})),h("span",{class:"mono",style:"font-size:12px"},hrs+"/"+cap+"h"))),
      h("td",{class:"num"},open),
      h("td",{class:"act"},isManager()?h("button",{type:"button",onclick:()=>openMember(m)},"Sửa"):null)));
  }
  return [bar,h("div",{class:"tbl-wrap"},h("table",null,h("thead",null,h("tr",null,...["Họ tên","Vai trò","Ca","Kỹ năng","Tài khoản","Tải tuần","Việc mở",""].map(x=>h("th",null,x)))),tb))];
}

function viewDuAn(){
  const bar=h("div",{class:"toolbar"},h("span",{class:"muted"},"Tiến độ = số việc hoàn thành / tổng số việc của dự án"),
    isManager()?h("button",{class:"primary",type:"button",onclick:()=>openProject()},"+ Tạo dự án"):null);
  const today=ymd(new Date());
  const tb=h("tbody");
  if (!state.projects.length) tb.append(h("tr",null,h("td",{colspan:7,class:"muted"},"Chưa có dự án nào.")));
  for (const p of state.projects){
    const ts=state.tasks.filter(t=>t.project_id===p.id), done=ts.filter(t=>t.status==="done").length;
    const pct=ts.length?Math.round(done/ts.length*100):0;
    const late=p.end&&p.end<today&&p.status!=="done";
    tb.append(h("tr",null,
      h("td",{class:"mono"},str(p.code)),
      h("td",null,h("b",null,str(p.name))),
      h("td",null,memberName(p.owner_id)),
      h("td",{class:"mono"},fmtD(p.start)+" → "+fmtD(p.end),late?h("div",{style:"color:var(--bad);font-size:11px;font-family:var(--f-body)"},"Quá hạn"):null),
      h("td",null,h("span",{class:"pill "+({plan:"st-todo",run:"st-doing",done:"st-done",stop:"st-hold"}[p.status]||"st-todo")},PSTATUS[p.status]||"Kế hoạch")),
      h("td",null,h("div",{style:"display:flex;gap:8px;align-items:center"},h("div",{class:"bar",style:"flex:1"},h("i",{style:"width:"+pct+"%"})),h("span",{class:"mono",style:"font-size:12px"},done+"/"+ts.length))),
      h("td",{class:"act"},h("button",{type:"button",onclick:()=>{state.filterProj=String(p.id);state.tab="viec";render()}},"Xem việc")," ",isManager()?h("button",{type:"button",onclick:()=>openProject(p)},"Sửa"):null)));
  }
  return [bar,h("div",{class:"tbl-wrap"},h("table",null,h("thead",null,h("tr",null,...["Mã","Dự án","Phụ trách","Thời gian","Trạng thái","Tiến độ",""].map(x=>h("th",null,x)))),tb))];
}

function render(){
  renderStatus();
  document.querySelectorAll("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===state.tab)));
  const v=document.getElementById("view"); v.replaceChildren();
  const box=h("div",{style:"display:flex;flex-direction:column;gap:12px"});
  if (!state.loaded) box.append(h("div",{class:"empty"},h("h2",null,"Đang tải dữ liệu đội bảo trì…")));
  else {
    if (state.tab!=="nhansu" && state.tab!=="duan" && !state.tasks.length) box.append(emptyState());
    box.append(...({lich:viewLich,viec:viewViec,nhansu:viewNhanSu,duan:viewDuAn}[state.tab])());
  }
  v.append(box);
  try{localStorage.setItem("bt-tab",state.tab)}catch(e){}
}
document.querySelectorAll("nav.tabs button").forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;render()});

/* ---------- forms ---------- */
const dlg=document.getElementById("dlg"), form=document.getElementById("dlgForm");
function field(label,input,full){return h("label",{class:"field"+(full?" full":"")},h("span",{class:"lbl"},label),input)}
function sel(id,opts,val,attrs={}){return h("select",{id,name:id,...attrs},...opts.map(([v,t])=>h("option",{value:v,selected:String(val??"")===String(v)},t)))}
function inp(id,val,attrs={}){return h("input",{id,name:id,value:val??"",...attrs})}
function openDialog(title,body,onSave,onDelete,readOnly){
  form.replaceChildren(
    h("h2",null,title),
    h("div",{class:"fgrid"},...body),
    h("div",{class:"dlg-act"},
      h("div",null,onDelete&&!readOnly?armedDelete("Xóa",async()=>{if(await onDelete())dlg.close()}):null),
      h("div",{style:"display:flex;gap:8px"},h("button",{type:"button",onclick:()=>dlg.close()},readOnly&&!onSave?"Đóng":"Hủy"),onSave?h("button",{class:"primary",type:"submit"},"Lưu"):null)));
  form.onsubmit=async e=>{e.preventDefault();if(!onSave)return;const fd=Object.fromEntries(new FormData(form));if(await onSave(fd))dlg.close()};
  dlg.showModal();
  const first=form.querySelector("input:not([disabled]),select:not([disabled]),textarea:not([disabled])"); if(first) first.focus();
}
function openMember(m){
  m=m||{};
  openDialog(m.id?"Sửa nhân sự":"Thêm nhân sự",[
    field("Họ tên",inp("name",m.name,{required:true,maxlength:80}),true),
    field("Vai trò",sel("role",ROLES.map(r=>[r,r]),m.role||ROLES[1])),
    field("Ca mặc định",sel("shift",SHIFTS.map(s=>[s.id,s.name+" ("+s.from+"–"+s.to+")"]),m.shift||"C1")),
    field("Kỹ năng / chứng chỉ",inp("skill",m.skill,{maxlength:120,placeholder:"VD: biến tần, hàn TIG, LOTO"}),true),
    field("Số nội bộ",inp("phone",m.phone,{maxlength:30}),true),
    field("Tên đăng nhập",inp("username",m.username,{maxlength:40,autocomplete:"off",placeholder:"Để trống nếu không cần đăng nhập"})),
    field(m.has_login?"Mật khẩu mới (để trống = giữ nguyên)":"Mật khẩu",inp("password","",{type:"password",minlength:6,autocomplete:"new-password"})),
    field("Quyền",sel("access",Object.entries(ACCESS),m.access||"staff"),true),
  ],fd=>mutate(m.id?"PUT":"POST", m.id?"/api/members/"+m.id:"/api/members", fd, "Đã lưu nhân sự"),
  m.id?()=>mutate("DELETE","/api/members/"+m.id,null,"Đã xóa nhân sự"):null);
}
function openProject(p){
  p=p||{}; const t=ymd(new Date());
  openDialog(p.id?"Sửa dự án":"Tạo dự án bảo trì",[
    field("Mã dự án",inp("code",p.code,{maxlength:20,placeholder:"VD: PM-Q4"})),
    field("Trạng thái",sel("status",Object.entries(PSTATUS),p.status||"plan")),
    field("Tên dự án",inp("name",p.name,{required:true,maxlength:120}),true),
    field("Người phụ trách",sel("owner_id",[["","– Chưa chọn –"],...state.members.map(m=>[m.id,str(m.name)])],p.owner_id),true),
    field("Bắt đầu",inp("start",p.start||t,{type:"date"})),
    field("Kết thúc",inp("end",p.end||ymd(addDays(new Date(),30)),{type:"date"})),
    field("Ghi chú",h("textarea",{id:"note",name:"note",rows:2,maxlength:500},str(p.note)),true),
  ],fd=>mutate(p.id?"PUT":"POST", p.id?"/api/projects/"+p.id:"/api/projects",
      {...fd, owner_id:idOrNull(fd.owner_id), start:fd.start||null, end:fd.end||null}, "Đã lưu dự án"),
  p.id?()=>mutate("DELETE","/api/projects/"+p.id,null,"Đã xóa dự án"):null);
}
function openTask(t){
  t=t||{}; const cs=currentShift();
  const ro = !isManager();
  const dis = ro ? {disabled:true} : {};
  const statusOnly = ro && t.id && canChangeStatus(t);
  openDialog(t.id?(ro?"Chi tiết công việc":"Sửa công việc"):"Giao công việc",[
    field("Nội dung công việc",inp("title",t.title,{required:true,maxlength:140,placeholder:"VD: Thay bạc đạn động cơ bơm",...dis}),true),
    field("Loại việc",sel("type",Object.entries(TYPES),t.type||"PM",dis)),
    field("Thiết bị / mã máy",inp("equipment",t.equipment,{maxlength:40,placeholder:"VD: BƠM-04",...dis})),
    field("Ngày",inp("date",t.date||cs.date,{type:"date",required:true,...dis})),
    field("Ca",sel("shift",SHIFTS.map(s=>[s.id,s.name+" ("+s.from+"–"+s.to+")"]),t.shift||cs.s.id,dis)),
    field("Người thực hiện",sel("assignee_id",[["","– Chưa giao –"],...state.members.map(m=>[m.id,str(m.name)+" · "+shiftName(m.shift)])],t.assignee_id,dis)),
    field("Dự án",sel("project_id",[["","– Không thuộc dự án –"],...state.projects.map(p=>[p.id,str(p.code||p.name)])],t.project_id,dis)),
    field("Giờ công dự kiến",inp("hours",t.hours??1,{type:"number",min:0,max:24,step:0.5,...dis})),
    field("Dừng máy dự kiến (phút)",inp("downtime_min",t.downtime_min??0,{type:"number",min:0,max:1440,step:5,...dis})),
    field("Ưu tiên",sel("priority",Object.entries(PRIO),t.priority||"tb",dis)),
    field("Trạng thái",sel("status",Object.entries(STATUS),t.status||"todo",ro&&!statusOnly?{disabled:true}:{})),
    field("Ghi chú",h("textarea",{id:"tnote",name:"note",rows:2,maxlength:500,...dis},str(t.note)),true),
  ],
  ro ? (statusOnly ? fd=>mutate("PATCH","/api/tasks/"+t.id+"/status",{status:fd.status},"Đã cập nhật trạng thái") : null)
     : fd=>{
      const body={...fd, assignee_id:idOrNull(fd.assignee_id), project_id:idOrNull(fd.project_id), hours:num(fd.hours), downtime_min:Math.round(num(fd.downtime_min))};
      const m=byId(state.members,body.assignee_id);
      if(m&&m.shift!==body.shift) toast("Lưu ý: "+str(m.name)+" thuộc "+shiftName(m.shift)+", không phải ca này.");
      return mutate(t.id?"PUT":"POST", t.id?"/api/tasks/"+t.id:"/api/tasks", body, "Đã lưu công việc");
    },
  t.id?()=>mutate("DELETE","/api/tasks/"+t.id,null,"Đã xóa công việc"):null, ro);
}

/* ---------- boot ---------- */
try{const s=localStorage.getItem("bt-tab");if(s&&["lich","viec","nhansu","duan"].includes(s))state.tab=s}catch(e){}
setInterval(()=>{ if(state.me) renderStatus(); },60000);
fetch("/api/me",{credentials:"same-origin"}).then(r=>r.ok?r.json():null).then(me=>{ if(me){state.me=me;startApp();} else showLogin(); }).catch(()=>showLogin("Không kết nối được máy chủ."));
})();
