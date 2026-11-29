(function(){
"use strict";
const {DOW,WEEK,MIN,pad,ymd,hm,parseYmd,addDays,today0,clone,esc,norm,uid,migrate,teamsOf,stopById,instance,api,ROLES}=XD;
const KEY="nhac-xe-don-quanly";
const DRAFT="nhac-xe-don-banthao";
const NEED_SERVER="2026-11-30.2"; // phiên bản Code.gs mà trang này cần
const $=id=>document.getElementById(id);

let TT=null, cred=null, mgr=null, reportRows=[], filterStatus="";
let draft=null, dirty=false, accounts=null, CFG=null, wacc=null, waChanges={};
try{cred=JSON.parse(localStorage.getItem(KEY)||sessionStorage.getItem(KEY)||"null")}catch(e){}
const full=()=>mgr&&(mgr.role==="admin"||mgr.role==="quanly");

function msg(text,ok){$("msg").hidden=!text;$("msg").className="banner"+(ok?" ok":"");$("msgText").textContent=text||""}
function call(payload){return api(CFG.reportUrl,{...payload,user:cred.user,pass:cred.pass})}

async function loadCfg(){
  try{CFG=await XD.loadConfig()}catch(e){}
  if(!CFG){msg("Không tải được cấu hình. Kiểm tra mạng.");return false}
  if(!CFG.reportUrl){msg("Chưa có máy chủ. Cần tạo Google Sheet điểm danh theo hướng dẫn trong may-chu/README.md và điền địa chỉ vào data/lich-xe.json.");return false}
  return true;
}
/* Danh sách công nhân chỉ tải sau khi đăng nhập (tổ trưởng chỉ nhận tổ mình). */
async function loadTT(){
  const r=await XD.loadSchedule(cred);
  if(r.error)throw new Error(r.error);
  TT=r.data;return TT;
}

/* ================= Điểm danh ================= */
function inScope(team){return full()||!mgr.teams.length||mgr.teams.some(t=>norm(t)===norm(team))}
function scheduleFor(ds){
  return TT.workers.filter(w=>inScope(w.team)).map(w=>{const it=instance(TT,w,ds);return it?{w,it}:null}).filter(Boolean);
}
function statusOf(item,rep,now){
  if(rep){
    if(rep.status==="khong-di")return ["warn","Không đi xe","skip"];
    if(rep.status==="co-mat"||rep.status==="muon"){const late=Number(rep.lateMin)||0;return late>0?["bad","Đến muộn "+late+"′","late"]:["ok","Đúng giờ","ok"]}
  }
  if(item&&now<item.it.pick.getTime())return ["idle","Chưa đến giờ xe","wait"];
  return ["bad","Chưa điểm danh","none"];
}
function renderReport(){
  const ds=$("fDate").value,team=$("fTeam").value,shift=$("fShift").value,now=Date.now();
  const sched=scheduleFor(ds);
  const byId={};reportRows.filter(r=>r.date===ds).forEach(r=>byId[r.workerId]=r);
  const devCount={};Object.values(byId).forEach(r=>{if(r.deviceId)devCount[r.deviceId]=(devCount[r.deviceId]||0)+1});
  let list=sched.map(x=>({...x,rep:byId[x.w.id]}));
  Object.values(byId).forEach(r=>{if(!sched.some(x=>x.w.id===r.workerId)&&inScope(r.team))list.push({w:null,it:null,rep:r})});
  list=list.filter(x=>(!team||norm(x.w?x.w.team:x.rep.team)===norm(team))&&(!shift||(x.it?x.it.id:x.rep.shift)===shift));
  list.forEach(x=>x.st=statusOf(x.it?x:null,x.rep,now));
  const counts={all:list.length,ok:0,late:0,skip:0,none:0,wait:0};list.forEach(x=>counts[x.st[2]]++);
  const tiles=[["","all","Phải đi xe",""],["ok","ok","Đúng giờ","ok"],["late","late","Đến muộn","bad"],["none","none","Chưa điểm danh","bad"],["skip","skip","Không đi xe","warn"],["wait","wait","Chưa đến giờ",""]];
  $("tiles").innerHTML=tiles.map(([f,k,l,c])=>'<button class="tile '+c+'" data-f="'+f+'" aria-pressed="'+(filterStatus===f)+'"><div class="v num">'+counts[k]+'</div><div class="label">'+l+"</div></button>").join("");
  $("tiles").querySelectorAll(".tile").forEach(b=>b.onclick=()=>{filterStatus=b.dataset.f;renderReport()});
  const shown=list.filter(x=>!filterStatus||x.st[2]===filterStatus);
  const key=x=>x.it?x.it.id+"|"+x.it.pick.getTime()+"|"+x.it.stopName+"|"+x.w.id:"~|"+x.rep.workerId;
  shown.sort((a,b)=>key(a)<key(b)?-1:1);
  const tb=$("rows");tb.innerHTML="";let lastG=null;
  shown.forEach(x=>{
    const g=x.it?(TT.shifts[x.it.id].name+" · "+x.it.stopName+" · xe "+hm(x.it.pick)):"Không có trong lịch ngày này";
    if(g!==lastG){const tr=document.createElement("tr");tr.className="grp";tr.innerHTML='<td colspan="7">'+esc(g)+"</td>";tb.appendChild(tr);lastG=g}
    const r=x.rep,dev=r&&r.deviceId,flags=[];
    if(dev&&devCount[dev]>1)flags.push("chung máy");if(r&&r.queued)flags.push("gửi trễ");
    const tr=document.createElement("tr");
    tr.innerHTML='<td class="mono">'+esc(x.w?x.w.id:r.workerId)+"</td><td>"+esc(x.w?x.w.name:r.name)+"</td><td>"+esc(x.w?x.w.team:r.team)+'</td><td class="mono">'+(x.it?hm(x.it.pick):esc(r.pick))+'</td><td class="mono">'+(r&&r.arrival?hm(new Date(r.arrival)):"–")+'</td><td><span class="tag t-'+(x.st[0]==="idle"?"warn":x.st[0])+'">'+x.st[1]+'</span></td><td class="mono muted">'+esc(dev||"–")+(flags.length?' <span class="flag">'+flags.join(", ")+"</span>":"")+"</td>";
    tb.appendChild(tr);
  });
  if(!shown.length)tb.innerHTML='<tr><td colspan="7" class="muted">Không có ai trong mục này.</td></tr>';
  window.__rows=shown;
}
async function refresh(){
  const ds=$("fDate").value;if(!ds)return;
  $("updated").textContent="Đang tải…";
  try{
    const j=await call({action:"report",date:ds});
    if(!j.ok){if(j.auth===false){logout();msg("Phiên đăng nhập hết hạn. Đăng nhập lại.")}else msg(j.error);return}
    reportRows=j.rows||[];msg("");serverCheck(mgr.serverVersion);$("updated").textContent="Cập nhật lúc "+hm(new Date());
  }catch(e){$("updated").textContent=e.message}
  renderReport();
}
function fillReportFilters(){
  const teams=teamsOf(TT).filter(inScope);
  $("fTeam").innerHTML=(teams.length>1||full()?'<option value="">Tất cả tổ</option>':"")+teams.map(t=>'<option value="'+esc(t)+'">'+esc(t)+"</option>").join("");
  $("fShift").innerHTML='<option value="">Tất cả ca</option>'+Object.entries(TT.shifts).map(([k,s])=>'<option value="'+esc(k)+'">'+esc(s.name)+"</option>").join("");
}

/* ================= Phân ca (admin, quản lý) ================= */
function setDirty(v){dirty=v;try{v?localStorage.setItem(DRAFT,JSON.stringify({base:TT.version,data:draft})):localStorage.removeItem(DRAFT)}catch(e){}renderSaveBar()}
function renderSaveBar(){
  $("saveBar").classList.toggle("dirty",dirty);
  $("btnSave").disabled=!dirty;$("btnDiscard").disabled=!dirty;
  $("saveState").textContent=dirty?"Có thay đổi chưa lưu. Công nhân chỉ nhận được sau khi bấm \"Lưu cho mọi người\".":"Đang dùng lịch phiên bản "+(TT.version||"?")+(TT.updatedBy?" · lưu bởi "+TT.updatedBy:"")+(TT.source==="file"?" (chưa có bản trên máy chủ, đang dùng file mẫu)":"")+".";
}
function edited(){setDirty(true);renderPlan()}
const shiftOpts=(withOff=true)=>Object.keys(draft.shifts).map(k=>[k,k]).concat(withOff?[["OFF","Nghỉ"]]:[]);
function sel(opts,val,label,onchange,cls){const s=document.createElement("select");if(cls)s.className=cls;s.setAttribute("aria-label",label);
  opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;if(v===val)o.selected=true;s.appendChild(o)});s.onchange=()=>onchange(s.value);return s}
function inp(val,label,onchange,type){const i=document.createElement("input");if(type)i.type=type;i.value=val??"";i.setAttribute("aria-label",label);i.onchange=()=>onchange(i.value.trim());return i}
function delBtn(fn){const b=document.createElement("button");b.className="del";b.textContent="Xoá";b.onclick=fn;return b}
function td(tr,el,cls){const c=document.createElement("td");if(cls)c.className=cls;if(el)c.appendChild(el);tr.appendChild(c);return c}

function renderPlan(){
  if(!draft)return;
  const teams=teamsOf(draft);
  $("teamList").innerHTML=teams.map(t=>'<option value="'+esc(t)+'">').join("");
  // workers
  const q=norm($("wSearch").value),tf=$("wTeam").value;
  $("wTeam").innerHTML='<option value="">Tất cả tổ</option>'+teams.map(t=>'<option value="'+esc(t)+'"'+(t===tf?" selected":"")+">"+esc(t)+"</option>").join("");
  $("wHead").innerHTML="<tr><th>Mã NV</th><th>Họ tên</th><th>Tổ</th><th>Điểm đón</th>"+WEEK.map(i=>"<th>"+DOW[i]+"</th>").join("")+"<th></th></tr>";
  const stopOpts=[["","(chọn điểm đón)"]].concat(draft.stops.map(s=>[s.id,s.name]));
  const wb=$("wBody");wb.innerHTML="";
  const shown=draft.workers.filter(w=>(!q||norm(w.id).includes(q)||norm(w.name).includes(q))&&(!tf||w.team===tf));
  $("wCount").textContent=shown.length+" / "+draft.workers.length+" người";
  shown.slice(0,300).forEach(w=>{
    const tr=document.createElement("tr");
    td(tr,inp(w.id,"Mã NV",v=>{if(!v)return renderPlan();if(draft.workers.some(o=>o!==w&&norm(o.id)===norm(v))){msg("Mã NV "+v+" đã có.");return renderPlan()}w.id=v;edited()}),"c-id");
    td(tr,inp(w.name,"Họ tên",v=>{w.name=v||w.name;edited()}),"c-name");
    const ti=inp(w.team,"Tổ",v=>{w.team=v;edited()});ti.setAttribute("list","teamList");td(tr,ti,"c-team");
    td(tr,sel(stopOpts,w.stop,"Điểm đón",v=>{w.stop=v;edited()}),"c-stop");
    WEEK.forEach(i=>td(tr,sel(shiftOpts(),w.roster[i]||"OFF",w.name+" "+DOW[i],v=>{w.roster[i]=v;edited()},"day")));
    td(tr,delBtn(()=>{draft.workers.splice(draft.workers.indexOf(w),1);edited()}));
    wb.appendChild(tr);
  });
  if(shown.length>300){const tr=document.createElement("tr");tr.innerHTML='<td colspan="12" class="muted">Đang hiện 300 người đầu. Dùng ô Tìm hoặc lọc theo tổ để xem người khác.</td>';wb.appendChild(tr)}
  // quick fill
  const bt=$("bTeam").value;$("bTeam").innerHTML=teams.map(t=>'<option'+(t===bt?" selected":"")+">"+esc(t)+"</option>").join("");
  const bs=$("bShift").value;$("bShift").replaceChildren(...sel(shiftOpts(),bs||Object.keys(draft.shifts)[0],"","").children);
  // overrides
  const ow=$("ovWho").value;
  $("ovWho").innerHTML='<optgroup label="Cả tổ">'+teams.map(t=>'<option value="team:'+esc(t)+'">Cả tổ '+esc(t)+"</option>").join("")+'</optgroup><optgroup label="Từng người">'+draft.workers.map(w=>'<option value="w:'+esc(w.id)+'">'+esc(w.id+" · "+w.name)+"</option>").join("")+"</optgroup>";
  if(ow)$("ovWho").value=ow;
  const os=$("ovShift").value;$("ovShift").replaceChildren(...sel(shiftOpts(),os||Object.keys(draft.shifts)[0],"","").children);
  const ol=$("ovList");ol.innerHTML="";const cut=ymd(addDays(today0(),-14));const items=[];
  draft.workers.forEach(w=>Object.keys(w.overrides||{}).forEach(ds=>{if(ds<cut)delete w.overrides[ds];else items.push([ds,w])}));
  items.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1].id.localeCompare(b[1].id));
  items.slice(0,200).forEach(([ds,w])=>{
    const li=document.createElement("li");
    li.innerHTML='<span><span class="num">'+DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN")+"</span> · "+esc(w.id+" "+w.name)+" → <b>"+esc(draft.shifts[w.overrides[ds]]?.name||"Nghỉ")+"</b></span>";
    li.appendChild(delBtn(()=>{delete w.overrides[ds];edited()}));ol.appendChild(li);
  });
  if(!items.length)ol.innerHTML='<li class="muted">Chưa có đổi ca nào.</li>';
  // stops
  const codes=Object.keys(draft.shifts);
  $("stHead").innerHTML="<tr><th>Tên điểm đón (ghi chi tiết)</th>"+codes.map(k=>"<th>"+esc(k)+"</th>").join("")+"<th></th></tr>";
  const sb=$("stBody");sb.innerHTML="";
  draft.stops.forEach(s=>{
    const tr=document.createElement("tr");
    td(tr,inp(s.name,"Tên điểm đón",v=>{if(!v)return renderPlan();if(draft.stops.some(o=>o!==s&&norm(o.name)===norm(v))){msg("Đã có điểm đón tên \""+v+"\".");return renderPlan()}s.name=v;edited()}),"c-sname");
    codes.forEach(k=>td(tr,inp(s.times[k]||"",s.name+" "+k,v=>{if(v)s.times[k]=v;else delete s.times[k];edited()},"time")));
    td(tr,delBtn(()=>{const n=draft.workers.filter(w=>w.stop===s.id).length;if(n){msg(n+" công nhân đang dùng điểm \""+s.name+"\". Chuyển họ sang điểm khác trước khi xoá.");return}draft.stops.splice(draft.stops.indexOf(s),1);edited()}));
    sb.appendChild(tr);
  });
  // shifts
  const hb=$("shBody");hb.innerHTML="";
  Object.entries(draft.shifts).forEach(([k,s])=>{
    const tr=document.createElement("tr");const b=document.createElement("b");b.className="mono";b.textContent=k;td(tr,b);
    td(tr,inp(s.name,"Tên ca "+k,v=>{s.name=v||k;edited()}),"c-shname");
    td(tr,inp(s.start,k+" bắt đầu",v=>{if(v){s.start=v;edited()}},"time"));
    td(tr,inp(s.end,k+" kết thúc",v=>{if(v){s.end=v;edited()}},"time"));
    td(tr,delBtn(()=>{const used=draft.workers.some(w=>w.roster.includes(k)||Object.values(w.overrides||{}).includes(k));
      if(used){msg("Còn công nhân đang xếp ca "+k+". Đổi lịch của họ trước khi xoá ca.");return}
      delete draft.shifts[k];draft.stops.forEach(s=>delete s.times[k]);edited()}));
    hb.appendChild(tr);
  });
}
async function saveDraft(){
  const bad=draft.workers.filter(w=>!w.id||!stopById(draft,w.stop));
  if(bad.length){msg("Chưa lưu được: "+bad.length+" công nhân chưa có điểm đón ("+bad.slice(0,5).map(w=>w.id).join(", ")+(bad.length>5?"…":"")+").");return}
  $("btnSave").disabled=true;$("saveState").textContent="Đang lưu…";
  try{
    const data=clone(draft);delete data.source;delete data.reportUrl;
    const j=await call({action:"saveData",data});
    if(!j.ok){msg(j.error||"Không lưu được");renderSaveBar();return}
    TT=migrate({...data,version:j.version,updatedBy:mgr.name||mgr.user});TT.reportUrl=draft.reportUrl;TT.source="server";
    wacc=null;draft=clone(TT);setDirty(false);msg("Đã lưu phiên bản "+j.version+". Điện thoại công nhân nhận lịch mới ở lần mở ứng dụng tiếp theo.",true);
    fillReportFilters();renderPlan();
  }catch(e){msg(e.message);renderSaveBar()}
}

/* Excel */
let pendingImport=null;
function saveBlob(name,blob){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}

/* ================= Tài khoản (admin) ================= */
async function loadAccounts(){
  $("accMsg").textContent="Đang tải…";
  try{const j=await call({action:"accounts"});if(!j.ok){$("accMsg").textContent=j.error;return}
    accounts=j.accounts.map(a=>({...a,pass:""}));renderAccounts();$("accMsg").textContent="Tổ trưởng: ghi tên tổ đúng như cột Tổ của công nhân, nhiều tổ cách nhau dấu phẩy. Mật khẩu ít nhất 6 ký tự; để trống là giữ mật khẩu cũ."}
  catch(e){$("accMsg").textContent=e.message}
}
function renderAccounts(){
  const tb=$("accBody");tb.innerHTML="";
  accounts.forEach(a=>{
    const tr=document.createElement("tr");
    td(tr,inp(a.user,"Tài khoản",v=>{a.user=v}));
    td(tr,inp(a.name,"Họ tên",v=>{a.name=v}));
    td(tr,sel(Object.entries(ROLES),a.role,"Vai trò",v=>{a.role=v;renderAccounts()}));
    const t=inp(a.teams.join(", "),"Tổ phụ trách",v=>{a.teams=v.split(",").map(s=>s.trim()).filter(Boolean)});t.setAttribute("list","teamList");t.disabled=a.role!=="totruong";t.placeholder=a.role==="totruong"?"Tên tổ":"Tất cả";td(tr,t);
    const p=inp("","Mật khẩu mới",v=>{a.pass=v},"password");p.placeholder=a.isNew?"Bắt buộc":"Giữ nguyên";p.autocomplete="new-password";td(tr,p);
    td(tr,delBtn(()=>{accounts.splice(accounts.indexOf(a),1);renderAccounts()}));
    tb.appendChild(tr);
  });
}

/* ================= Tài khoản công nhân (admin, quản lý): chỉ cấp mã xác minh, không đụng mật khẩu ================= */
let bulkRows=null;
async function loadWacc(){
  $("waMsg").textContent="Đang tải…";
  try{const j=await call({action:"workerAccounts"});if(!j.ok){$("waMsg").textContent=j.error;return}
    wacc=j.accounts;renderWacc();$("waMsg").textContent=""}
  catch(e){$("waMsg").textContent=e.message}
}
const fmtDate=iso=>iso?new Date(iso).toLocaleDateString("vi-VN"):"";
function waStatus(a){if(a.locked)return ["bad","Đang bị khoá"];if(a.active)return ["ok","Đã tạo tài khoản"];if(a.code)return ["warn","Chờ công nhân dùng mã"];return ["bad","Chưa có mã"]}
function renderWacc(){
  if(!wacc)return;
  const q=norm($("waSearch").value),f=$("waFilter").value;
  const list=wacc.filter(a=>(!q||norm(a.id).includes(q)||norm(a.name).includes(q))&&(!f||(f==="none"&&!a.active)||(f==="code"&&a.code)||(f==="active"&&a.active)||(f==="locked"&&a.locked)||(f==="nosched"&&!a.inSchedule)));
  $("waCount").textContent=wacc.filter(a=>a.active).length+" / "+wacc.length+" người đã tạo tài khoản";
  const tb=$("waBody");tb.innerHTML="";
  list.slice(0,300).forEach(a=>{
    const tr=document.createElement("tr"),st=waStatus(a);
    tr.innerHTML='<td class="mono">'+esc(a.id)+"</td><td>"+esc(a.name)+(a.inSchedule?"":' <span class="tag t-warn">chưa có trong lịch</span>')+"</td><td>"+esc(a.team)+'</td><td><span class="tag t-'+st[0]+'">'+st[1]+"</span>"+(a.last?'<br><small class="muted">dùng lần cuối '+new Date(a.last).toLocaleString("vi-VN")+"</small>":"")+'</td><td class="mono">'+(a.code?esc(a.code)+'<br><small class="muted">hết hạn '+fmtDate(a.codeExp)+"</small>":"–")+"</td>";
    const b=document.createElement("td");
    const g=document.createElement("button");g.className="sbtn";g.textContent=a.code?"Cấp mã khác":a.active?"Cấp mã (quên mật khẩu)":"Cấp mã";g.onclick=()=>issue(a.id,"");b.appendChild(g);
    if(a.locked){const u=document.createElement("button");u.className="del";u.style.color="var(--ok)";u.textContent=" Mở khoá";u.onclick=async()=>{try{const j=await call({action:"saveWorkerAccounts",changes:[{id:a.id,unlock:true}]});$("waMsg").textContent=j.ok?"Đã mở khoá "+a.id+".":j.error;loadWacc()}catch(e){$("waMsg").textContent=e.message}};b.appendChild(u)}
    tr.appendChild(b);tb.appendChild(tr);
  });
  if(list.length>300){const tr=document.createElement("tr");tr.innerHTML='<td colspan="6" class="muted">Đang hiện 300 người đầu. Dùng ô Tìm để xem người khác.</td>';tb.appendChild(tr)}
  if(!list.length)tb.innerHTML='<tr><td colspan="6" class="muted">Không có ai trong mục này.</td></tr>';
}
async function issue(id,name){
  id=String(id||"").trim();if(!id)return;
  $("qBtn").disabled=true;$("waMsg").textContent="Đang tạo mã cho "+id+"…";
  try{
    const j=await call({action:"issueCode",id,name});
    if(!j.ok){$("waMsg").textContent=j.error;return}
    const x=j.issued;
    $("qWho").textContent="Mã xác minh của "+x.id+(x.name?" · "+x.name:"")+(x.active?" (đặt lại mật khẩu)":" (tạo tài khoản lần đầu)");
    $("qCode").textContent=x.code;$("qExp").textContent="Dùng một lần, hết hạn "+new Date(x.exp).toLocaleString("vi-VN")+"."+(j.inSchedule?"":" Mã NV này chưa có trong lịch phân ca: nhớ xếp ca và điểm đón.");
    $("qCard").hidden=false;$("qCard").scrollIntoView({behavior:"smooth",block:"nearest"});
    $("qId").value="";$("qName").value="";
    await loadWacc();
  }catch(e){$("waMsg").textContent=e.message}
  finally{$("qBtn").disabled=false}
}

/* ================= khung chung ================= */
function showTab(name){
  ["report","plan","acc"].forEach(t=>{$("pane-"+t).hidden=t!==name;$("tab-"+t).setAttribute("aria-selected",String(t===name))});
  if(name==="acc"){if(!wacc)loadWacc();if(!accounts&&mgr.role==="admin")loadAccounts()}
  try{sessionStorage.setItem(KEY+"-tab",name)}catch(e){}
}
function serverCheck(v){
  if(mgr&&(!v||v<NEED_SERVER))msg("Máy chủ Google đang chạy mã cũ"+(v?" ("+v+")":"")+", cần bản "+NEED_SERVER+". Dán Code.gs mới vào Apps Script, chạy caiDat, rồi Triển khai → Quản lý các bản triển khai → Sửa → Phiên bản mới → Triển khai.");
}
function showDash(){
  $("loginBox").hidden=true;$("tabs").hidden=false;$("btnLogout").hidden=false;
  $("mgrName").innerHTML=esc(mgr.name||mgr.user)+'<span class="role">'+esc(ROLES[mgr.role]||mgr.role)+"</span>"+(mgr.role==="totruong"?' <span class="muted" style="color:var(--band-muted)">· '+esc(mgr.teams.join(", ")||"chưa gán tổ")+"</span>":"");
  $("tab-plan").hidden=!full();$("tab-acc").hidden=!full();$("mgrAccBox").hidden=mgr.role!=="admin";
  fillReportFilters();if(!$("fDate").value)$("fDate").value=ymd(new Date());refresh();
  serverCheck(mgr.serverVersion);
  if(full()){
    draft=clone(TT);
    try{const saved=JSON.parse(localStorage.getItem(DRAFT)||"null");if(saved&&saved.data){draft=migrate(saved.data);draft.reportUrl=TT.reportUrl;dirty=true;msg("Đã mở lại bản đang sửa chưa lưu từ lần trước.",true)}}catch(e){}
    $("ovDate").value=ymd(addDays(new Date(),1));
    $("bkTo").value=ymd(new Date());$("bkFrom").value=ymd(addDays(new Date(),-30));
    renderSaveBar();renderPlan();
  }
  let tab="report";try{tab=sessionStorage.getItem(KEY+"-tab")||"report"}catch(e){}
  if((tab==="plan"||tab==="acc")&&!full())tab="report";
  showTab(tab);
}
function logout(){cred=null;mgr=null;accounts=null;wacc=null;waChanges={};TT=null;try{localStorage.removeItem(KEY);sessionStorage.removeItem(KEY)}catch(e){}
  ["pane-report","pane-plan","pane-acc"].forEach(i=>$(i).hidden=true);$("tabs").hidden=true;$("loginBox").hidden=false;$("btnLogout").hidden=true;$("mgrName").textContent=""}

/* ================= sự kiện ================= */
$("loginForm").onsubmit=async e=>{
  e.preventDefault();
  cred={user:$("user").value.trim(),pass:$("pass").value};
  $("btnLogin").disabled=true;$("btnLogin").textContent="Đang đăng nhập…";
  try{
    const j=await call({action:"login"});
    if(!j.ok){msg(j.error||"Sai tài khoản hoặc mật khẩu");cred=null}
    else{mgr=j.manager;msg("");mgr.serverVersion=j.version;try{($("remember").checked?localStorage:sessionStorage).setItem(KEY,JSON.stringify(cred))}catch(e){}$("pass").value="";await loadTT();showDash()}
  }catch(err){msg(err.message);cred=null}
  $("btnLogin").disabled=false;$("btnLogin").textContent="Đăng nhập";
};
$("btnLogout").onclick=()=>{if(dirty&&!$("btnLogout").dataset.sure){$("btnLogout").dataset.sure="1";$("btnLogout").textContent="Còn thay đổi chưa lưu. Bấm lần nữa để đăng xuất";setTimeout(()=>{delete $("btnLogout").dataset.sure;$("btnLogout").textContent="Đăng xuất"},5000);return}logout()};
$("tabs").onclick=e=>{const b=e.target.closest("button[data-tab]");if(b)showTab(b.dataset.tab)};
$("btnRefresh").onclick=refresh;
["fTeam","fShift"].forEach(id=>$(id).onchange=renderReport);
$("fDate").onchange=refresh;
$("btnCsv").onclick=()=>{
  const rows=window.__rows||[];
  const csv=["Ngay,Ma NV,Ho ten,To,Ca,Diem don,Gio xe,Co mat,Trang thai,Thiet bi"].concat(rows.map(x=>{const r=x.rep||{};return [$("fDate").value,x.w?x.w.id:r.workerId,x.w?x.w.name:r.name,x.w?x.w.team:r.team,x.it?x.it.id:r.shift,x.it?x.it.stopName:r.stop,x.it?hm(x.it.pick):r.pick,r.arrival?hm(new Date(r.arrival)):"",x.st[1],r.deviceId||""].map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")})).join("\n");
  navigator.clipboard.writeText(csv).then(()=>{$("csvMsg").textContent="Đã sao chép "+rows.length+" dòng."}).catch(()=>{$("csvMsg").textContent="Không sao chép được trên máy này."});
};
// phân ca
$("btnSave").onclick=saveDraft;
$("btnDiscard").onclick=()=>{draft=clone(TT);setDirty(false);msg("");renderPlan()};
$("wSearch").oninput=renderPlan;$("wTeam").onchange=renderPlan;
$("addWorker").onclick=()=>{let n=draft.workers.length+1,id;do{id="NV"+String(n++).padStart(3,"0")}while(draft.workers.some(w=>w.id===id));
  draft.workers.unshift({id,name:"Công nhân mới",team:$("wTeam").value||"",stop:(draft.stops[0]||{}).id||"",roster:["OFF","OFF","OFF","OFF","OFF","OFF","OFF"],overrides:{}});
  $("wSearch").value="";edited()};
$("bApply").onclick=()=>{const t=$("bTeam").value,day=$("bDay").value,s=$("bShift").value;if(!t)return;
  const ws=draft.workers.filter(w=>w.team===t);ws.forEach(w=>{(day==="all"?[1,2,3,4,5,6]:[+day]).forEach(i=>w.roster[i]=s)});
  msg("Đã xếp "+(s==="OFF"?"Nghỉ":s)+" cho "+ws.length+" người tổ "+t+". Nhớ bấm Lưu cho mọi người.",true);edited()};
$("ovAdd").onclick=()=>{const who=$("ovWho").value,d=$("ovDate").value,s=$("ovShift").value;if(!who||!d)return;
  const ws=who.startsWith("team:")?draft.workers.filter(w=>w.team===who.slice(5)):draft.workers.filter(w=>w.id===who.slice(2));
  ws.forEach(w=>{w.overrides=w.overrides||{};w.overrides[d]=s});edited()};
$("addStop").onclick=()=>{let n=draft.stops.length+1;while(draft.stops.some(s=>s.name==="Điểm đón mới "+n))n++;draft.stops.push({id:uid("d"),name:"Điểm đón mới "+n,times:{}});edited()};
$("addShift").onclick=()=>{const k=$("newShift").value.trim().toUpperCase();
  if(!/^[A-Z0-9]{1,4}$/.test(k)||k==="OFF"){msg("Mã ca dùng 1–4 chữ hoặc số, ví dụ S8.");return}
  if(draft.shifts[k]){msg("Ca "+k+" đã có.");return}
  draft.shifts[k]={name:k,start:"08:00",end:"16:00"};$("newShift").value="";edited()};
$("btnXlsxOut").onclick=async()=>{$("xlsxMsg").textContent="Đang tạo file Excel…";
  try{const blob=await window.XeDonExcel.exportWorkbook(draft);const name="phan-ca-diem-don-"+ymd(new Date())+".xlsx";saveBlob(name,blob);$("xlsxMsg").textContent="Đã xuất "+name+"."}
  catch(e){$("xlsxMsg").textContent=e.message||"Không tạo được file Excel."}};
$("fileXlsx").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  $("xlsxMsg").textContent="Đang đọc "+f.name+"…";$("xImport").hidden=true;pendingImport=null;
  try{
    const r=await window.XeDonExcel.importFile(f,clone(draft));const ul=$("xList");ul.innerHTML="";
    if(r.errors.length){
      $("xImport").className="ximport bad";$("xTitle").textContent="Chưa nhập được: có "+r.errors.length+" lỗi cần sửa trong file";
      r.errors.slice(0,40).forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.appendChild(li)});
      if(r.errors.length>40){const li=document.createElement("li");li.textContent="… và "+(r.errors.length-40)+" lỗi khác.";ul.appendChild(li)}
      $("xApply").hidden=true;
    }else{
      pendingImport=r.data;$("xImport").className="ximport ok";$("xTitle").textContent="Đọc được các trang: "+r.sheets.join(", ")+". Kiểm tra thay đổi rồi bấm Áp dụng.";
      (r.changes.length?r.changes:["Không có gì thay đổi so với bản đang sửa."]).forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.appendChild(li)});
      $("xApply").hidden=!r.changes.length;
    }
    $("xImport").hidden=false;$("xlsxMsg").textContent="";
  }catch(err){$("xlsxMsg").textContent=(err&&err.message)||"Không đọc được file. Chọn file .xlsx hoặc .csv."}
};
document.querySelector('label[for="fileXlsx"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("fileXlsx").click()}};
$("xCancel").onclick=()=>{pendingImport=null;$("xImport").hidden=true};
$("xApply").onclick=()=>{if(!pendingImport)return;pendingImport.reportUrl=draft.reportUrl;draft=pendingImport;pendingImport=null;$("xImport").hidden=true;
  $("xlsxMsg").textContent="Đã áp dụng vào bản đang sửa. Kiểm tra rồi bấm \"Lưu cho mọi người\".";edited()};
// sao lưu và khôi phục (chỉ admin, quản lý)
let pendingRestore=null;
$("btnBackup").onclick=async()=>{
  if(!full())return;
  const out={app:"nhac-xe-don-saoluu",v:3,exported:new Date().toISOString(),by:mgr.name||mgr.user,data:clone(draft)};
  delete out.data.source;delete out.data.reportUrl;
  if($("bkAtt").checked){
    const from=$("bkFrom").value,to=$("bkTo").value;
    if(!from||!to||from>to){$("bkMsg").textContent="Chọn khoảng ngày hợp lệ cho điểm danh.";return}
    $("bkMsg").textContent="Đang lấy điểm danh từ máy chủ…";
    try{const j=await call({action:"report",from,to});if(!j.ok){$("bkMsg").textContent=j.error;return}out.attendance={from,to,rows:j.rows}}
    catch(e){$("bkMsg").textContent=e.message;return}
  }
  saveBlob("sao-luu-xe-don-"+ymd(new Date())+".json",new Blob([JSON.stringify(out,null,1)],{type:"application/json"}));
  $("bkMsg").textContent="Đã xuất file sao lưu ("+out.data.workers.length+" công nhân"+(out.attendance?", "+out.attendance.rows.length+" lượt điểm danh":"")+"). Cất file trong Google Drive hoặc máy tính.";
};
$("fileRestore").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f||!full())return;
  $("bkImport").hidden=true;pendingRestore=null;
  try{
    const j=JSON.parse(await f.text());
    if(j.app==="nhac-xe-don")throw new Error("Đây là file sao lưu cá nhân của công nhân (bản cũ), không chứa lịch phân ca.");
    if(j.app!=="nhac-xe-don-saoluu"||!j.data)throw new Error("File không đúng. Chọn file sao lưu do trang quản lý xuất ra.");
    const d=migrate(j.data);
    if(!d.shifts||!Object.keys(d.shifts).length||!Array.isArray(d.workers))throw new Error("File sao lưu thiếu dữ liệu ca hoặc công nhân.");
    d.reportUrl=draft.reportUrl;pendingRestore=d;
    const ch=window.XeDonExcel.diff(draft,d);
    $("bkTitle").textContent="File sao lưu ngày "+(j.exported?new Date(j.exported).toLocaleString("vi-VN"):"?")+(j.by?" của "+j.by:"")+": "+d.workers.length+" công nhân, "+d.stops.length+" điểm đón.";
    $("bkList").innerHTML="";(ch.length?ch:["Giống hệt bản đang sửa."]).forEach(t=>{const li=document.createElement("li");li.textContent=t;$("bkList").appendChild(li)});
    $("bkApply").hidden=!ch.length;$("bkImport").className="ximport ok";$("bkImport").hidden=false;$("bkMsg").textContent="";
  }catch(err){$("bkMsg").textContent=err instanceof SyntaxError?"File không đọc được.":err.message}
};
document.querySelector('label[for="fileRestore"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("fileRestore").click()}};
$("bkCancel").onclick=()=>{pendingRestore=null;$("bkImport").hidden=true};
$("bkApply").onclick=()=>{if(!pendingRestore)return;draft=pendingRestore;pendingRestore=null;$("bkImport").hidden=true;
  $("bkMsg").textContent="Đã khôi phục vào bản đang sửa. Kiểm tra rồi bấm \"Lưu cho mọi người\".";edited()};
// tài khoản
$("addAcc").onclick=()=>{accounts.push({user:"",name:"",role:"totruong",teams:[],pass:"",isNew:true});renderAccounts()};
$("saveAcc").onclick=async()=>{
  $("accMsg").textContent="Đang lưu…";
  try{const j=await call({action:"saveAccounts",accounts:accounts.map(a=>({user:a.user,name:a.name,role:a.role,teams:a.role==="totruong"?a.teams:[],pass:a.pass}))});
    if(!j.ok){$("accMsg").textContent="Chưa lưu: "+j.error;return}
    const me=accounts.find(a=>norm(a.user)===norm(cred.user));if(me&&me.pass){cred.pass=me.pass;try{if(localStorage.getItem(KEY))localStorage.setItem(KEY,JSON.stringify(cred));else sessionStorage.setItem(KEY,JSON.stringify(cred))}catch(e){}}
    accounts=null;await loadAccounts();$("accMsg").textContent="Đã lưu tài khoản.";
  }catch(e){$("accMsg").textContent=e.message}
};
// tài khoản công nhân
$("waSearch").oninput=renderWacc;$("waFilter").onchange=renderWacc;$("waReload").onclick=loadWacc;
$("qForm").onsubmit=e=>{e.preventDefault();issue($("qId").value,$("qName").value.trim())};
$("qCopy").onclick=()=>{const t=$("qWho").textContent+": "+$("qCode").textContent;navigator.clipboard.writeText(t).then(()=>{$("qCopy").textContent="Đã chép"},()=>{const r=document.createRange();r.selectNodeContents($("qCode"));getSelection().removeAllRanges();getSelection().addRange(r)});setTimeout(()=>$("qCopy").textContent="Sao chép",2000)};
$("waOut").onclick=async()=>{if(!wacc)return;const rows=wacc.filter(a=>a.code);
  if(!rows.length){$("waMsg").textContent="Không có mã nào đang chờ dùng.";return}
  try{const blob=await window.XeDonExcel.exportSimple("MaXacMinh",[["Mã NV","Họ tên","Tổ","Mã xác minh","Hết hạn","Dùng để"]].concat(rows.map(a=>[a.id,a.name,a.team,a.code,fmtDate(a.codeExp),a.active?"Đặt lại mật khẩu":"Tạo tài khoản lần đầu"])),[10,26,14,14,12,22]);
    saveBlob("ma-xac-minh-"+ymd(new Date())+".xlsx",blob);$("waMsg").textContent="Đã xuất "+rows.length+" mã. File này là thông tin bí mật: chỉ phát cho đúng người."}
  catch(e){$("waMsg").textContent=e.message}};
$("bkTpl").onclick=async()=>{try{const blob=await window.XeDonExcel.exportSimple("TaiKhoan",[["Mã NV","Họ tên","Mã xác minh"],["NV001","Nguyễn Văn A",""],["NV002","Trần Thị B","15051990"]],[10,26,16]);saveBlob("mau-tai-khoan-cong-nhan.xlsx",blob)}catch(e){$("waMsg").textContent=e.message}};
$("waFile").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;
  $("bulkBox").hidden=true;bulkRows=null;
  try{
    if(!wacc)await loadWacc();
    const t=await window.XeDonExcel.readRows(f,["ma nv"]);
    if(!t){$("waMsg").textContent="Không thấy trang nào có cột \"Mã NV\". Bấm \"Tải file mẫu\" để xem cách điền.";return}
    const known=Object.fromEntries((wacc||[]).map(a=>[norm(a.id),a])),seen=new Set(),rows=[],errs=[];let skip=0;
    t.rows.forEach(r=>{const id=r.get("ma nv"),name=r.get("ho ten"),code=r.get("ma xac minh");
      if(!id)return;
      if(!/^[\w.\-\/]{1,30}$/.test(id)){errs.push("Dòng "+r.line+": mã NV \""+id+"\" có ký tự lạ (khoảng trắng, dấu…)");return}
      if(seen.has(norm(id))){errs.push("Dòng "+r.line+": mã NV "+id+" bị trùng");return}seen.add(norm(id));
      if(code&&code.length<4){errs.push("Dòng "+r.line+": mã xác minh của "+id+" cần ít nhất 4 ký tự");return}
      const k=known[norm(id)];
      if(k&&(k.active||k.code)&&!code&&!$("bkAgain").checked){skip++;return}
      rows.push({id:k?k.id:id,name:name||undefined,code:code||undefined,gen:!code,isNew:!k,again:!!(k&&k.active)});
    });
    const ul=$("bulkList");ul.innerHTML="";
    const add=t=>{const li=document.createElement("li");li.textContent=t;ul.appendChild(li)};
    if(errs.length){$("bulkBox").className="ximport bad";$("bulkTitle").textContent="Có "+errs.length+" lỗi trong file, sửa rồi chọn lại";errs.slice(0,30).forEach(add);$("bulkGo").hidden=true}
    else{
      bulkRows=rows;$("bulkBox").className="ximport ok";$("bulkTitle").textContent="Trang "+t.sheet+": sẽ cấp mã cho "+rows.length+" người";
      add(rows.filter(r=>r.isNew).length+" mã NV mới (chưa có trong danh sách tài khoản)");
      add(rows.filter(r=>r.code).length+" người dùng mã ghi trong file, "+rows.filter(r=>r.gen).length+" người được tạo mã 6 số tự động");
      if(rows.some(r=>r.again))add(rows.filter(r=>r.again).length+" người đã có tài khoản sẽ được cấp mã để đặt lại mật khẩu");
      if(skip)add(skip+" người đã có tài khoản hoặc đang có mã chờ dùng được bỏ qua");
      $("bulkGo").hidden=!rows.length;
    }
    $("bulkBox").hidden=false;
  }catch(err){$("waMsg").textContent=err.message||"Không đọc được file."}};
document.querySelector('label[for="waFile"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("waFile").click()}};
$("bulkCancel").onclick=()=>{bulkRows=null;$("bulkBox").hidden=true};
$("bulkGo").onclick=async()=>{if(!bulkRows)return;$("bulkGo").disabled=true;$("bulkTitle").textContent="Đang cấp mã…";
  try{const j=await call({action:"saveWorkerAccounts",changes:bulkRows.map(r=>({id:r.id,name:r.name,code:r.code,gen:r.gen})),days:30});
    if(!j.ok){$("bulkTitle").textContent=j.error;return}
    $("bulkBox").hidden=true;bulkRows=null;
    if(j.issued.length){const blob=await window.XeDonExcel.exportSimple("MaXacMinh",[["Mã NV","Họ tên","Mã xác minh","Hết hạn"]].concat(j.issued.map(x=>[x.id,x.name,x.code,fmtDate(x.exp)])),[10,26,14,12]);saveBlob("ma-xac-minh-moi-cap-"+ymd(new Date())+".xlsx",blob)}
    await loadWacc();
    $("waMsg").textContent="Đã cấp "+j.issued.length+" mã và tải về file danh sách mã vừa cấp."+(j.errors.length?" Lỗi: "+j.errors.slice(0,5).join("; "):"");
  }catch(e){$("bulkTitle").textContent=e.message}
  finally{$("bulkGo").disabled=false}};

window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});

(async()=>{
  const ok=await loadCfg();
  if(!ok){$("loginBox").hidden=false;$("btnLogin").disabled=true;return}
  if(cred){
    try{const j=await call({action:"login"});if(j.ok){mgr=j.manager;mgr.serverVersion=j.version;await loadTT();showDash()}else logout()}catch(e){$("loginBox").hidden=false;msg(e.message)}
  }else $("loginBox").hidden=false;
  setInterval(()=>{if(mgr&&!document.hidden&&!$("pane-report").hidden)refresh()},60000);
})();
})();
