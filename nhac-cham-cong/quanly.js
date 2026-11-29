(function(){
"use strict";
const KEY="nhac-xe-don-quanly";
const DOW=["CN","T2","T3","T4","T5","T6","T7"];
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const hm=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const parseYmd=s=>{const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const atTime=(base,t)=>{const[h,m]=t.split(":").map(Number);const x=new Date(base);x.setHours(h,m,0,0);return x};
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const MIN=60000;

let TT=null, cred=null, mgr=null, reportRows=[], filterStatus="";
try{cred=JSON.parse(localStorage.getItem(KEY)||sessionStorage.getItem(KEY)||"null")}catch(e){}

function msg(text,ok){$("msg").hidden=!text;$("msg").className="banner"+(ok?" ok":"");$("msgText").textContent=text||""}

async function loadTT(){
  try{const r=await fetch("data/lich-xe.json?t="+Date.now(),{cache:"no-store"});TT=await r.json();try{localStorage.setItem(KEY+"-tt",JSON.stringify(TT))}catch(e){}}
  catch(e){try{TT=JSON.parse(localStorage.getItem(KEY+"-tt"))}catch(e2){}}
  if(!TT){msg("Không tải được danh sách công nhân. Kiểm tra mạng.");return false}
  if(!TT.reportUrl){msg("Chưa có máy chủ báo cáo. Tổ trưởng cần tạo Google Sheet điểm danh và dán địa chỉ vào mục \"Máy chủ báo cáo\" trong ứng dụng.");return false}
  return true;
}
async function api(params){
  const q=new URLSearchParams({...params,user:cred.user,pass:cred.pass});
  const r=await fetch(TT.reportUrl+"?"+q.toString());
  return r.json();
}

/* who should ride on a date, from the fixed list */
function scheduleFor(ds){
  const out=[];
  (TT.workers||[]).forEach(w=>{
    const team=(TT.teams||[]).find(t=>t.id===w.team);if(!team)return;
    if(mgr.teams.length&&!mgr.teams.includes(team.id))return;
    const sid=(team.overrides&&team.overrides[ds])??team.roster[parseYmd(ds).getDay()];
    const sh=TT.shifts[sid];if(!sh)return;
    const stop=(TT.stops||[]).find(s=>s.id===w.stop);
    const start=atTime(parseYmd(ds),sh.start);
    let pick=stop&&stop.times[sid]?atTime(parseYmd(ds),stop.times[sid]):new Date(start-45*MIN);
    if(pick>start)pick=new Date(pick.getTime()-86400000);
    out.push({w,team,sid,sh,stop,pick});
  });
  return out;
}
function statusOf(item,rep,now){
  if(rep){
    if(rep.status==="khong-di")return ["warn","Không đi xe","skip"];
    if(rep.status==="co-mat"||rep.status==="muon"){
      const late=Number(rep.lateMin)||0;
      return late>0?["bad","Đến muộn "+late+"′","late"]:["ok","Đúng giờ","ok"];
    }
  }
  if(item&&now<item.pick.getTime())return ["idle","Chưa đến giờ xe","wait"];
  return ["bad","Chưa điểm danh","none"];
}

function render(){
  const ds=$("fDate").value,team=$("fTeam").value,shift=$("fShift").value,now=Date.now();
  const sched=scheduleFor(ds);
  const byId={};reportRows.filter(r=>r.date===ds).forEach(r=>byId[r.workerId]=r);
  const devCount={};Object.values(byId).forEach(r=>{if(r.deviceId)devCount[r.deviceId]=(devCount[r.deviceId]||0)+1});
  let list=sched.map(it=>({it,rep:byId[it.w.id]}));
  // check-ins from people not scheduled that day
  Object.values(byId).forEach(r=>{if(!sched.some(x=>x.w.id===r.workerId)&&(!mgr.teams.length||mgr.teams.includes(r.team)))list.push({it:null,rep:r})});
  list=list.filter(x=>(!team||(x.it?x.it.team.id:x.rep.team)===team)&&(!shift||(x.it?x.it.sid:x.rep.shift)===shift));
  list.forEach(x=>x.st=statusOf(x.it,x.rep,now));
  const counts={all:list.length,ok:0,late:0,skip:0,none:0,wait:0};list.forEach(x=>counts[x.st[2]]++);
  const tiles=[["","all","Phải đi xe",""],["ok","ok","Đúng giờ","ok"],["late","late","Đến muộn","bad"],["none","none","Chưa điểm danh","bad"],["skip","skip","Không đi xe","warn"],["wait","wait","Chưa đến giờ",""]];
  $("tiles").innerHTML=tiles.map(([f,k,l,c])=>'<button class="tile '+c+'" data-f="'+f+'" aria-pressed="'+(filterStatus===f)+'"><div class="v num">'+counts[k]+'</div><div class="label">'+l+"</div></button>").join("");
  $("tiles").querySelectorAll(".tile").forEach(b=>b.onclick=()=>{filterStatus=b.dataset.f;render()});
  const shown=list.filter(x=>!filterStatus||x.st[2]===filterStatus);
  // group by shift + stop
  shown.sort((a,b)=>{const ka=(a.it?a.it.sid+a.it.pick.getTime()+(a.it.stop||{}).name:"~")+(a.it?a.it.w.id:a.rep.workerId);const kb=(b.it?b.it.sid+b.it.pick.getTime()+(b.it.stop||{}).name:"~")+(b.it?b.it.w.id:b.rep.workerId);return ka<kb?-1:1});
  const tb=$("rows");tb.innerHTML="";let lastG=null;
  shown.forEach(x=>{
    const g=x.it?(TT.shifts[x.it.sid].name+" · "+(x.it.stop?x.it.stop.name:"(chưa có điểm đón)")+" · xe "+hm(x.it.pick)):"Không có trong lịch hôm nay";
    if(g!==lastG){const tr=document.createElement("tr");tr.className="grp";tr.innerHTML='<td colspan="7">'+esc(g)+"</td>";tb.appendChild(tr);lastG=g}
    const r=x.rep,dev=r&&r.deviceId;
    const flags=[];if(dev&&devCount[dev]>1)flags.push("chung máy");if(r&&r.queued)flags.push("gửi trễ");
    const tr=document.createElement("tr");
    tr.innerHTML='<td class="mono">'+esc(x.it?x.it.w.id:r.workerId)+"</td><td>"+esc(x.it?x.it.w.name:r.name)+"</td><td>"+esc(x.it?x.it.team.name:r.team)+'</td><td class="mono">'+(x.it?hm(x.it.pick):esc(r.pick))+'</td><td class="mono">'+(r&&r.arrival?hm(new Date(r.arrival)):"–")+'</td><td><span class="tag t-'+(x.st[0]==="idle"?"warn":x.st[0])+'">'+x.st[1]+'</span></td><td class="mono muted">'+esc(dev||"–")+(flags.length?' <span class="flag">'+flags.join(", ")+"</span>":"")+"</td>";
    tb.appendChild(tr);
  });
  if(!shown.length)tb.innerHTML='<tr><td colspan="7" class="muted">Không có ai trong mục này.</td></tr>';
  window.__rows=shown;
}

async function refresh(){
  const ds=$("fDate").value;if(!ds)return;
  $("updated").textContent="Đang tải…";
  try{
    const j=await api({action:"report",date:ds});
    if(!j.ok){if(/mật khẩu/.test(j.error||"")){logout();msg("Phiên đăng nhập hết hạn. Đăng nhập lại.")}else msg(j.error);return}
    reportRows=j.rows||[];msg("");
    $("updated").textContent="Cập nhật lúc "+hm(new Date());
  }catch(e){$("updated").textContent="Không tải được báo cáo. Kiểm tra mạng.";}
  render();
}
function fillFilters(){
  const teams=(TT.teams||[]).filter(t=>!mgr.teams.length||mgr.teams.includes(t.id));
  $("fTeam").innerHTML='<option value="">Tất cả tổ</option>'+teams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+"</option>").join("");
  $("fShift").innerHTML='<option value="">Tất cả ca</option>'+Object.entries(TT.shifts).map(([k,s])=>'<option value="'+esc(k)+'">'+esc(s.name)+"</option>").join("");
}
function showDash(){
  $("loginBox").hidden=true;$("dash").hidden=false;$("btnLogout").hidden=false;
  $("mgrName").textContent=mgr.name+(mgr.teams.length?" · phụ trách "+mgr.teams.join(", "):" · tất cả tổ");
  fillFilters();if(!$("fDate").value)$("fDate").value=ymd(new Date());refresh();
}
function logout(){cred=null;mgr=null;try{localStorage.removeItem(KEY);sessionStorage.removeItem(KEY)}catch(e){}
  $("dash").hidden=true;$("loginBox").hidden=false;$("btnLogout").hidden=true;$("mgrName").textContent=""}

$("loginForm").onsubmit=async e=>{
  e.preventDefault();
  cred={user:$("user").value.trim(),pass:$("pass").value};
  $("btnLogin").disabled=true;$("btnLogin").textContent="Đang đăng nhập…";
  try{
    const j=await api({action:"login"});
    if(!j.ok){msg(j.error||"Sai tài khoản hoặc mật khẩu");cred=null}
    else{mgr=j.manager;msg("");try{($("remember").checked?localStorage:sessionStorage).setItem(KEY,JSON.stringify(cred))}catch(e){}$("pass").value="";showDash()}
  }catch(err){msg("Không kết nối được máy chủ báo cáo. Kiểm tra mạng.");cred=null}
  $("btnLogin").disabled=false;$("btnLogin").textContent="Đăng nhập";
};
$("btnLogout").onclick=logout;
$("btnRefresh").onclick=refresh;
["fTeam","fShift"].forEach(id=>$(id).onchange=render);
$("fDate").onchange=refresh;
$("btnCsv").onclick=()=>{
  const rows=window.__rows||[];
  const csv=["Ngay,Ma NV,Ho ten,To,Ca,Diem don,Gio xe,Co mat,Trang thai,Thiet bi"].concat(rows.map(x=>{const r=x.rep||{};return [$("fDate").value,x.it?x.it.w.id:r.workerId,x.it?x.it.w.name:r.name,x.it?x.it.team.name:r.team,x.it?x.it.sid:r.shift,x.it?(x.it.stop||{}).name:r.stop,x.it?hm(x.it.pick):r.pick,r.arrival?hm(new Date(r.arrival)):"",x.st[1],r.deviceId||""].map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")})).join("\n");
  navigator.clipboard.writeText(csv).then(()=>{$("csvMsg").textContent="Đã sao chép "+rows.length+" dòng."}).catch(()=>{$("csvMsg").textContent="Không sao chép được trên máy này."});
};

(async()=>{
  const ok=await loadTT();
  if(!ok){$("loginBox").hidden=false;$("btnLogin").disabled=true;return}
  if(cred){
    try{const j=await api({action:"login"});if(j.ok){mgr=j.manager;showDash()}else logout()}catch(e){$("loginBox").hidden=false;msg("Không kết nối được máy chủ báo cáo.")}
  }else $("loginBox").hidden=false;
  setInterval(()=>{if(mgr&&!document.hidden)refresh()},60000);
})();
})();
