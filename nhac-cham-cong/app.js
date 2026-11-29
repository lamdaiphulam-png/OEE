(function(){
"use strict";
const KEY="nhac-xe-don-v2";
const DOW=["CN","T2","T3","T4","T5","T6","T7"];
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const hm=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const parseYmd=s=>{const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const atTime=(base,t)=>{const[h,m]=t.split(":").map(Number);const x=new Date(base);x.setHours(h,m,0,0);return x};
const today0=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
const MIN=60000;
const uid=p=>p+Math.random().toString(36).slice(2,6);
const clone=o=>JSON.parse(JSON.stringify(o));
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d");

/* Fallback used only until data/lich-xe.json has loaded once. */
const BUILTIN={version:"tich-hop",shifts:{S1:{name:"S1",start:"06:00",end:"14:00"},S2:{name:"S2",start:"14:00",end:"22:00"},S3:{name:"S3",start:"22:00",end:"06:00"},S6:{name:"S6",start:"07:00",end:"19:00"},S7:{name:"S7",start:"19:00",end:"07:00"},HC:{name:"Hành chính",start:"08:00",end:"17:00"}},
  stops:[],teams:[],workers:[]};

/* ---------- state on this phone ---------- */
function fresh(){return {me:null,log:{},fired:{},outbox:[],device:null,early:5,lead1:30,lead2:10,evening:"20:00",company:null,localTT:null}}
let S=fresh();
try{const r=localStorage.getItem(KEY);if(r)S=Object.assign(fresh(),JSON.parse(r))}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
if(!S.device){S.device="TB-"+Math.random().toString(36).slice(2,8).toUpperCase();save()}
let editing=false;

/* ---------- company data: shifts, stops, teams, fixed worker list ---------- */
function T(){const d=S.localTT||S.company||BUILTIN;d.stops=d.stops||[];d.teams=d.teams||[];d.workers=d.workers||[];return d}
function meW(){return S.me?T().workers.find(w=>w.id===S.me)||null:null}
function teamOf(w){return w?T().teams.find(t=>t.id===w.team)||null:null}
function stopOf(w){return w?T().stops.find(s=>s.id===w.stop)||null:null}
function shiftIdFor(ds){
  const team=teamOf(meW());if(!team)return "OFF";
  return (team.overrides&&team.overrides[ds])??team.roster[parseYmd(ds).getDay()];
}
function instanceOf(ds){
  const id=shiftIdFor(ds),sh=T().shifts[id];if(!sh)return null;
  const base=parseYmd(ds),start=atTime(base,sh.start);
  const stop=stopOf(meW()),pt=stop&&stop.times[id];
  let pick=pt?atTime(base,pt):new Date(start.getTime()-45*MIN);
  if(pick>start)pick=addDays(pick,-1);
  return {date:ds,id,name:sh.name,start,pick,stopName:stop?stop.name:"(chưa có điểm đón)"};
}
function validTT(d){return d&&typeof d==="object"&&d.shifts&&Array.isArray(d.stops)&&Array.isArray(d.workers)&&Array.isArray(d.teams)}
async function loadCompany(){
  try{
    const r=await fetch("data/lich-xe.json?t="+Date.now(),{cache:"no-store"});
    if(!r.ok)throw new Error(r.status);
    const d=await r.json();if(!validTT(d))throw new Error("bad");
    const old=S.company&&S.company.version;
    S.company=d;save();
    if(old&&old!==d.version)showBanner("ok","Đã cập nhật danh sách và lịch xe mới ("+d.version+"). "+(d.updatedNote||""));
    renderEverything();
  }catch(e){
    if(!S.company)showBanner("warn","Chưa tải được danh sách công nhân và lịch xe. Kiểm tra mạng rồi mở lại ứng dụng.");
  }
}
function showBanner(kind,text,btn){
  const b=$("updBanner");b.className="banner"+(kind==="ok"?" ok":"");$("updText").textContent=text;b.hidden=false;
  $("updBtn").hidden=!btn;if(btn)$("updBtn").onclick=btn;
}

/* ---------- choose yourself from the fixed list ---------- */
function renderPick(){
  const w=meW(),list=T().workers;
  const need=!w;
  $("pickPanel").hidden=!need;
  $("meText").textContent=w?w.name+" · "+w.id+" · "+(teamOf(w)?.name||"chưa có tổ")+" · "+(stopOf(w)?.name||"chưa có điểm đón"):"Chưa chọn công nhân";
  $("btnChangeMe").textContent=w?"Đổi người":"Chọn tên";
  if(!need)return;
  if(S.me&&list.length&&!w)showBanner("warn","Mã "+S.me+" không còn trong danh sách. Chọn lại tên hoặc báo tổ trưởng.");
  const q=norm($("pickSearch").value.trim());
  const ul=$("pickList");ul.innerHTML="";
  const hits=list.filter(x=>!q||norm(x.id).includes(q)||norm(x.name).includes(q)).slice(0,50);
  if(!list.length){ul.innerHTML='<li class="note">Đang tải danh sách công nhân…</li>';return}
  if(!hits.length){ul.innerHTML='<li class="note">Không có ai khớp "'+esc($("pickSearch").value)+'".</li>';return}
  hits.forEach(x=>{
    const li=document.createElement("li"),b=document.createElement("button");
    b.innerHTML='<span class="mono">'+esc(x.id)+"</span><b>"+esc(x.name)+'</b><span class="meta">'+esc(teamOf(x)?.name||"")+" · "+esc(stopOf(x)?.name||"")+"</span>";
    b.onclick=()=>{if(S.logOwner!==x.id){S.log={};S.logOwner=x.id;S.startedAt=ymd(new Date())}S.me=x.id;S.fired={};save();$("pickSearch").value="";$("updBanner").hidden=true;renderEverything();window.scrollTo(0,0)};
    li.appendChild(b);ul.appendChild(li);
  });
}

/* ---------- logic ---------- */
function primary(now){
  if(!meW())return null;
  const today=new Date(now);today.setHours(0,0,0,0);
  for(let i=-1;i<=8;i++){
    const inst=instanceOf(ymd(addDays(today,i)));if(!inst)continue;
    const rec=S.log[inst.date]||{};
    if(rec.arr||rec.skip){if(now<inst.start.getTime())return inst;continue}
    if(now<=inst.pick.getTime()+60*MIN)return inst;
  }
  return null;
}
function nextAfter(inst){for(let i=1;i<=8;i++){const n=instanceOf(ymd(addDays(parseYmd(inst.date),i)));if(n)return n}return null}
function verdict(inst,rec,now){
  if(rec.skip)return [["warn","Không đi xe"]];
  if(rec.arr){
    const late=Math.round((rec.arr-inst.pick.getTime())/MIN);
    if(late>0)return [["bad","Đến muộn "+late+"′"]];
    if(-late<S.early)return [["warn","Sát giờ ("+(-late)+"′ trước)"]];
    return [["ok","Đúng giờ ("+(-late)+"′ trước)"]];
  }
  if(now>inst.pick.getTime())return [["bad","Lỡ xe / chưa xác nhận"]];
  return [];
}
const late0=(now,inst)=>Math.round((now-inst.pick.getTime())/MIN);
function fmtDur(ms){ms=Math.abs(ms);const t=Math.floor(ms/1000),d=Math.floor(t/86400),h=Math.floor(t%86400/3600),m=Math.floor(t%3600/60),s=t%60;
  if(d>0)return d+" ngày "+h+" giờ";return (h>0?h+":"+pad(m):pad(m))+":"+pad(s)}
function fmtMin(ms){const m=Math.round(ms/MIN);return m>=60?Math.floor(m/60)+" giờ "+(m%60)+" phút":m+" phút"}
function dayLabel(ds,now){
  const t=ymd(new Date(now)),tm=ymd(addDays(new Date(now),1));
  return ds===t?"hôm nay":ds===tm?"ngày mai":DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN",{day:"2-digit",month:"2-digit"});
}

/* ---------- status band ---------- */
function renderStatus(){
  const now=Date.now(),nd=new Date(now);
  $("clock").textContent=nd.toLocaleTimeString("vi-VN",{hour12:false})+" · "+DOW[nd.getDay()]+" "+nd.toLocaleDateString("vi-VN");
  const inst=primary(now),chip=$("chip"),cd=$("countdown");
  const set=(cls,txt,head,sub,cdl,cdv)=>{chip.className="state-chip "+cls;chip.textContent=txt;$("headline").textContent=head;$("sub").textContent=sub;$("cdLabel").textContent=cdl;cd.textContent=cdv};
  cd.classList.remove("pulse");
  const blank=()=>{$("btnArrive").disabled=true;$("btnSkip").disabled=true;["sName","sPick","sBy","sTime"].forEach(i=>$(i).textContent="–")};
  if(!meW()){set("chip-idle","Bắt đầu","Chọn tên của bạn","Tìm mã nhân viên hoặc tên trong danh sách bên dưới. Ca và điểm đón sẽ tự hiện theo tổ của bạn.","Xe đến sau","--:--");blank();return}
  if(!inst){set("chip-idle","Chưa có ca","Chưa có ca nào trong 7 ngày tới","Tổ trưởng chưa xếp ca cho tổ của bạn.","Xe đến sau","--:--");blank();return}
  const rec=S.log[inst.date]||{},p=inst.pick.getTime(),by=p-S.early*MIN,dl=dayLabel(inst.date,now);
  $("sName").textContent=inst.name+" · "+dl;$("sPick").textContent=hm(inst.pick);$("sBy").textContent=hm(new Date(by));$("sTime").textContent=hm(inst.start);
  $("btnArrive").disabled=!!rec.arr||now<p-3*60*MIN;
  $("btnSkip").disabled=!!rec.arr;
  $("btnSkip").textContent=rec.skip?"Huỷ: tôi vẫn đi xe":"Hôm nay không đi xe";
  const where=" tại "+inst.stopName;
  if(rec.skip){set("chip-idle","Không đi xe",inst.name+" "+dl+": không đi xe","Nhớ báo tổ trưởng hoặc tài xế để xe không phải chờ. Tự đến xưởng trước "+hm(inst.start)+".","Vào ca sau",fmtDur(inst.start-now));return}
  if(rec.arr){const n=nextAfter(inst);set("chip-ok","Đã có mặt","Đã ở điểm đón lúc "+hm(new Date(rec.arr)),"Ca tiếp theo: "+(n?n.name+" "+dayLabel(n.date,now)+", xe đón "+hm(n.pick):"chưa xếp")+".","Vào ca sau",fmtDur(inst.start-now));return}
  if(now<p-S.lead1*MIN)set("chip-idle","Chuyến xe tiếp theo","Xe đón "+inst.name+" "+dl+" lúc "+hm(inst.pick),"Có mặt"+where+" trước "+hm(new Date(by))+".","Xe đến sau",fmtDur(p-now));
  else if(now<p-S.lead2*MIN)set("chip-warn","Chuẩn bị đi","Còn "+fmtMin(p-now)+" là xe đến","Chuẩn bị đồ, mang thẻ nhân viên và đi ra"+where+".","Xe đến sau",fmtDur(p-now));
  else if(now<p){set("chip-bad","Ra điểm đón ngay","Xe đến trong "+fmtMin(p-now)+"!","Đi ngay ra"+where+". Xe không chờ người đến muộn.","Xe đến sau",fmtDur(p-now));cd.classList.add("pulse")}
  else{set("chip-bad","Đã qua giờ xe","Xe đã đến giờ đón "+hm(inst.pick),"Nếu đã lên xe, bấm \"có mặt\". Nếu lỡ xe, gọi tổ trưởng ngay và tự đến xưởng trước "+hm(inst.start)+".","Đã qua giờ xe",fmtDur(now-p));cd.classList.add("pulse")}
}

/* ---------- reminders while the app is open ---------- */
let soundOn=false,ctx=null;
function beep(times){
  if(!soundOn)return;
  try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();
    for(let i=0;i<times;i++){const o=ctx.createOscillator(),g=ctx.createGain();o.type="square";o.frequency.value=880;
      const t=ctx.currentTime+i*0.35;g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.25,t+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+0.25);
      o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+0.3)}}catch(e){}
  try{navigator.vibrate&&navigator.vibrate([300,150,300,150,300])}catch(e){}
}
function notify(title,body){
  try{
    if(!("Notification" in window)||Notification.permission!=="granted")return;
    if(navigator.serviceWorker&&navigator.serviceWorker.controller){
      navigator.serviceWorker.ready.then(r=>r.showNotification(title,{body,icon:"icons/icon-192.png",badge:"icons/icon-192.png",vibrate:[300,150,300],tag:"xe-don",renotify:true})).catch(()=>{});
    }else new Notification(title,{body});
  }catch(e){}
}
function alertUser(level,title,body){
  $("tTitle").textContent=title;$("tBody").textContent=body;
  $("toast").className="toast"+(level==="warn"?" warn":"");$("toast").hidden=false;
  beep(level==="warn"?2:4);notify(title,body);
}
function fire(k,at,now,lvl,t,b){if(now>=at&&now<at+10*MIN&&!S.fired[k]){S.fired[k]=1;save();alertUser(lvl,t,b)}}
function checkReminders(){
  if(!meW())return;
  const now=Date.now(),today=new Date(now);today.setHours(0,0,0,0);
  const tm=instanceOf(ymd(addDays(today,1)));
  if(tm&&!(S.log[tm.date]||{}).skip){
    const ev=atTime(today,S.evening).getTime();
    if(ev<tm.pick.getTime()-60*MIN)fire(tm.date+"#eve",ev,now,"warn","Ngày mai đi "+tm.name,"Xe đón lúc "+hm(tm.pick)+" tại "+tm.stopName+". Có mặt trước "+hm(new Date(tm.pick.getTime()-S.early*MIN))+".");
  }
  const inst=primary(now);if(!inst)return;
  const rec=S.log[inst.date]||{};if(rec.arr||rec.skip)return;
  const p=inst.pick.getTime();
  fire(inst.date+"#1",p-S.lead1*MIN,now,"warn","Còn "+S.lead1+" phút xe đón "+inst.name,"Chuẩn bị đi ra "+inst.stopName+". Xe đón lúc "+hm(inst.pick)+".");
  fire(inst.date+"#2",p-S.lead2*MIN,now,"bad","Ra điểm đón ngay!","Còn "+S.lead2+" phút xe đến "+inst.stopName+".");
  fire(inst.date+"#3",p,now,"bad","Đến giờ xe đón","Bạn chưa xác nhận có mặt. Lỡ xe thì gọi tổ trưởng ngay.");
  const cut=ymd(addDays(today,-3));Object.keys(S.fired).forEach(k=>{if(k.slice(0,10)<cut)delete S.fired[k]});
}

/* ---------- report check-ins to the manager ---------- */
function report(inst,status,arr){
  const w=meW();if(!w)return;
  S.outbox=S.outbox.filter(x=>!(x.date===inst.date&&x.workerId===w.id));
  S.outbox.push({action:"checkin",date:inst.date,workerId:w.id,name:w.name,team:w.team,shift:inst.id,stop:inst.stopName,pick:hm(inst.pick),
    arrival:arr?new Date(arr).toISOString():"",status,lateMin:arr?Math.round((arr-inst.pick.getTime())/MIN):null,deviceId:S.device,createdAt:Date.now()});
  save();flushOutbox();
}
let flushing=false;
async function flushOutbox(){
  const url=T().reportUrl;
  if(flushing||!S.outbox.length){renderSend();return}
  if(!url){renderSend();return}
  flushing=true;renderSend();
  try{
    while(S.outbox.length){
      const item=S.outbox[0];
      const body=JSON.stringify({...item,queued:Date.now()-item.createdAt>5*MIN});
      let r;
      try{r=await fetch(url,{method:"POST",redirect:"follow",headers:{"Content-Type":"text/plain;charset=utf-8"},body})}
      catch(e){throw new Error(navigator.onLine?"Máy chủ từ chối kết nối. Kiểm tra quyền truy cập của ứng dụng web là \"Bất kỳ ai\".":"Điện thoại đang mất mạng.")}
      const text=await r.text();let j;
      try{j=JSON.parse(text)}catch(e){throw new Error("Máy chủ trả về trang lạ (mã "+r.status+"). Có thể ứng dụng web chưa để quyền \"Bất kỳ ai\" hoặc cần triển khai lại.")}
      if(!j.ok)throw new Error("Máy chủ báo lỗi: "+(j.error||"không rõ"));
      S.outbox.shift();S.lastSent={date:item.date,status:item.status,at:Date.now()};S.sendError="";save();
    }
  }catch(e){S.sendError=String(e.message||e);save()}
  flushing=false;renderSend();
}
function renderSend(){
  const el=$("sendState");if(!el)return;
  if(!T().reportUrl){el.textContent="Chưa kết nối máy chủ báo cáo của quản lý. Điểm danh chỉ lưu trên máy này.";return}
  if(flushing){el.textContent="Đang gửi điểm danh cho quản lý…";return}
  if(S.outbox.length){
    el.innerHTML="⚠ Còn "+S.outbox.length+" lần điểm danh chưa gửi được."+(S.sendError?"<br><small>Lý do: "+esc(S.sendError)+"</small>":"")+'<br><button class="sbtn" id="btnResend" style="margin-top:6px">Gửi lại</button>';
    $("btnResend").onclick=flushOutbox;return}
  if(S.lastSent){const l=S.lastSent;el.textContent="✓ Quản lý đã nhận điểm danh ngày "+(pad(parseYmd(l.date).getDate())+"/"+pad(parseYmd(l.date).getMonth()+1))+" (lúc "+hm(new Date(l.at))+").";return}
  el.textContent="Bấm \"có mặt\" khi tới điểm đón. Quản lý nhận được ngay.";
}
window.addEventListener("online",flushOutbox);

/* ---------- this week's shifts (read-only, from the team) ---------- */
function renderWeek(){
  const w=$("week");w.innerHTML="";
  const team=teamOf(meW());
  $("teamLabel").textContent=team?team.name+" · do tổ trưởng xếp":"Do tổ trưởng xếp";
  const today=today0(),monday=addDays(today,-((today.getDay()+6)%7));
  for(let i=0;i<7;i++){
    const d=addDays(monday,i),ds=ymd(d),inst=instanceOf(ds),ov=team&&team.overrides&&team.overrides[ds];
    const cell=document.createElement("div");cell.className="day"+(ds===ymd(today)?" today":"");
    cell.innerHTML='<div class="d">'+DOW[d.getDay()]+'</div><div class="dt num">'+pad(d.getDate())+"/"+pad(d.getMonth()+1)+'</div><div class="shiftcode">'+(inst?esc(inst.id):"Nghỉ")+'</div><div class="dt num">'+(inst?"xe "+hm(inst.pick):"–")+(ov?'<br><span class="tag t-warn">đổi</span>':"")+"</div>";
    w.appendChild(cell);
  }
  $("legend").innerHTML=Object.entries(T().shifts).map(([k,s])=>"<b>"+esc(k)+"</b> "+esc(s.name)+" "+s.start+"–"+s.end).join(" · ");
  const ol=$("ovList");ol.innerHTML="";
  if(team&&team.overrides)Object.keys(team.overrides).sort().filter(ds=>ds>=ymd(today)).forEach(ds=>{
    const id=team.overrides[ds],inst=instanceOf(ds);
    const li=document.createElement("li");
    li.innerHTML='<span class="num">Đổi ca '+DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN")+" → <b>"+esc(T().shifts[id]?.name||"Nghỉ")+"</b>"+(inst?" · xe "+hm(inst.pick):"")+"</span>";
    ol.appendChild(li);
  });
}

/* ---------- history ---------- */
function historyRows(){
  const now=Date.now(),rows=[],today=today0();
  for(let i=0;i<14;i++){
    const ds=ymd(addDays(today,-i)),inst=instanceOf(ds),rec=S.log[ds]||{};
    if(!inst)continue;
    if(!rec.arr&&!rec.skip&&(!S.startedAt||ds<S.startedAt))continue;
    if(inst.pick.getTime()>now&&!rec.arr&&!rec.skip)continue;
    rows.push({ds,inst,rec,v:verdict(inst,rec,now)});
  }
  return rows;
}
function renderLog(){
  const rows=historyRows(),tb=$("logBody");tb.innerHTML="";
  let bad=0,ok=0;
  rows.forEach(r=>{
    if(r.v.some(x=>x[0]==="bad"))bad++;else if(r.v.some(x=>x[0]==="ok"))ok++;
    const d=parseYmd(r.ds),tr=document.createElement("tr");
    tr.innerHTML='<td class="mono">'+DOW[d.getDay()]+" "+pad(d.getDate())+"/"+pad(d.getMonth()+1)+"</td><td>"+esc(r.inst.name)+'</td><td class="mono">'+hm(r.inst.pick)+'</td><td class="mono">'+(r.rec.arr?hm(new Date(r.rec.arr)):"–")+"</td><td>"+r.v.map(([l,t])=>'<span class="tag t-'+l+'">'+t+"</span>").join("")+"</td>";
    tb.appendChild(tr);
  });
  if(!rows.length)tb.innerHTML='<tr><td colspan="5" style="color:var(--muted)">Chưa có chuyến xe nào được ghi. Bấm "Tôi đã có mặt ở điểm đón" khi tới nơi.</td></tr>';
  $("stats").innerHTML='<div class="stat"><div class="v num">'+rows.length+'</div><div class="label">Chuyến xe</div></div><div class="stat"><div class="v num">'+ok+'</div><div class="label">Đến đúng giờ</div></div><div class="stat"><div class="v num'+(bad?" bad":"")+'">'+bad+'</div><div class="label">Muộn / lỡ xe</div></div>';
  $("clearSample").hidden=true;
  const cut=ymd(addDays(today0(),-60));Object.keys(S.log).forEach(k=>{if(k<cut)delete S.log[k]});
}

/* ---------- timetable (read-only; editable for the team leader) ---------- */
function renderStops(){
  const tt=T(),ids=Object.keys(tt.shifts),mine=(stopOf(meW())||{}).id;
  $("ttSource").textContent=S.localTT?"Bản sửa trên máy này":S.company?"Lịch công ty":"Chưa tải";
  $("ttInfo").textContent=S.localTT?"Máy này đang dùng bản do bạn sửa. Xuất file và tải lên để mọi người cùng dùng.":S.company?"Phiên bản "+S.company.version+(S.company.updatedNote?". "+S.company.updatedNote:""):"Chưa tải được lịch công ty.";
  $("ttHead").innerHTML="<tr><th>Điểm đón</th>"+ids.map(k=>"<th>"+esc(tt.shifts[k].name)+'<br><span class="num" style="font-weight:400">vào '+tt.shifts[k].start+"</span></th>").join("")+(editing?"<th></th>":"")+"</tr>";
  const tb=$("ttBody");tb.innerHTML="";
  tt.stops.forEach(st=>{
    const tr=document.createElement("tr");if(st.id===mine)tr.style.fontWeight="700";
    const td0=document.createElement("td");
    if(editing)td0.appendChild(inp("stop-"+st.id,st.name,"Tên điểm đón",v=>{st.name=v||st.name;afterEdit()}));
    else td0.textContent=st.name+(st.id===mine?" (điểm của bạn)":"");
    tr.appendChild(td0);
    ids.forEach(k=>{const td=document.createElement("td");
      if(editing){const i=inp("stop-"+st.id+"-"+k,st.times[k]||"",st.name+" "+tt.shifts[k].name,v=>{st.times[k]=v;afterEdit()});i.type="time";td.appendChild(i)}
      else{td.className="mono";td.textContent=st.times[k]||"–"}
      tr.appendChild(td)});
    if(editing)tr.appendChild(delCell(()=>{
      const used=tt.workers.filter(w=>w.stop===st.id).length;
      if(used){alertUser("warn","Chưa xoá được điểm đón",used+" công nhân đang dùng điểm này. Chuyển họ sang điểm khác trước.");return}
      tt.stops.splice(tt.stops.indexOf(st),1);afterEdit()}));
    tb.appendChild(tr);
  });
  $("btnEdit").hidden=editing;$("btnExportTT").hidden=!editing&&!S.localTT;$("btnDropTT").hidden=!S.localTT;$("adminBody").hidden=!editing;
}
function inp(id,val,label,onchange){const i=document.createElement("input");i.id=id;i.value=val;i.setAttribute("aria-label",label);i.onchange=()=>onchange(i.value.trim());return i}
function sel(id,opts,val,label,onchange){const s=document.createElement("select");s.id=id;s.setAttribute("aria-label",label);
  opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;if(v===val)o.selected=true;s.appendChild(o)});s.onchange=()=>onchange(s.value);return s}
function delCell(fn){const td=document.createElement("td"),b=document.createElement("button");b.className="del";b.textContent="Xoá";b.onclick=fn;td.appendChild(b);return td}
function afterEdit(){save();renderEverything()}

function renderAdmin(){
  if(!editing)return;
  const tt=T(),shiftOpts=[...Object.entries(tt.shifts).map(([k])=>[k,k]),["OFF","Nghỉ"]];
  // report server
  if(document.activeElement!==$("reportUrl"))$("reportUrl").value=tt.reportUrl||"";
  // shifts
  const sb=$("shiftBody");sb.innerHTML="";
  Object.entries(tt.shifts).forEach(([k,sh])=>{
    const tr=document.createElement("tr");const c=x=>{const td=document.createElement("td");td.appendChild(x);tr.appendChild(td)};
    const code=document.createElement("b");code.className="mono";code.textContent=k;c(code);
    c(inp("sh-"+k+"-name",sh.name,"Tên ca "+k,v=>{sh.name=v||k;afterEdit()}));
    ["start","end"].forEach(f=>{const i=inp("sh-"+k+"-"+f,sh[f],k+(f==="start"?" bắt đầu":" kết thúc"),v=>{if(v){sh[f]=v;afterEdit()}});i.type="time";c(i)});
    tr.appendChild(delCell(()=>{
      const used=tt.teams.some(t=>t.roster.includes(k)||Object.values(t.overrides||{}).includes(k));
      if(used){alertUser("warn","Chưa xoá được ca "+k,"Còn tổ đang xếp ca này. Đổi lịch của tổ trước.");return}
      delete tt.shifts[k];tt.stops.forEach(s=>delete s.times[k]);afterEdit()}));
    sb.appendChild(tr);
  });
  // teams
  $("teamHead").innerHTML="<tr><th>Tổ</th>"+DOW.map((d,i)=>"<th>"+DOW[(i+1)%7]+"</th>").join("")+"<th></th></tr>";
  const tb=$("teamBody");tb.innerHTML="";
  tt.teams.forEach(t=>{
    const tr=document.createElement("tr"),td0=document.createElement("td");
    td0.appendChild(inp("team-"+t.id,t.name,"Tên tổ",v=>{t.name=v||t.name;afterEdit()}));tr.appendChild(td0);
    for(let i=0;i<7;i++){const dow=(i+1)%7,td=document.createElement("td");
      td.appendChild(sel("team-"+t.id+"-"+dow,shiftOpts,t.roster[dow],t.name+" "+DOW[dow],v=>{t.roster[dow]=v;afterEdit()}));tr.appendChild(td)}
    tr.appendChild(delCell(()=>{
      const used=tt.workers.filter(w=>w.team===t.id).length;
      if(used){alertUser("warn","Chưa xoá được tổ",used+" công nhân đang thuộc tổ này. Chuyển họ sang tổ khác trước.");return}
      tt.teams.splice(tt.teams.indexOf(t),1);afterEdit()}));
    tb.appendChild(tr);
  });
  // date overrides
  const teamOpts=tt.teams.map(t=>[t.id,t.name]);
  const keepTeam=$("ovTeam").value;$("ovTeam").replaceChildren(...sel("x",teamOpts,keepTeam,"","").children);
  const keepShift=$("ovShift").value||"S2";$("ovShift").replaceChildren(...sel("x",[...Object.entries(tt.shifts).map(([k,v])=>[k,v.name]),["OFF","Nghỉ"]],keepShift,"","").children);
  const ol=$("ovAdminList");ol.innerHTML="";const cut=ymd(addDays(today0(),-14));
  tt.teams.forEach(t=>{t.overrides=t.overrides||{};Object.keys(t.overrides).sort().forEach(ds=>{
    if(ds<cut){delete t.overrides[ds];return}
    const li=document.createElement("li");
    li.innerHTML="<span>"+esc(t.name)+' · <span class="num">'+DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN")+"</span> → <b>"+esc(tt.shifts[t.overrides[ds]]?.name||"Nghỉ")+"</b></span>";
    const b=document.createElement("button");b.textContent="Bỏ";b.onclick=()=>{delete t.overrides[ds];afterEdit()};li.appendChild(b);ol.appendChild(li);
  })});
  // workers
  const stopOpts=tt.stops.map(s=>[s.id,s.name]);
  const wb=$("wBody");wb.innerHTML="";
  $("wCount").textContent="("+tt.workers.length+" người)";
  tt.workers.forEach((w,idx)=>{
    const tr=document.createElement("tr");const c=x=>{const td=document.createElement("td");td.appendChild(x);tr.appendChild(td)};
    c(inp("w-id-"+idx,w.id,"Mã nhân viên",v=>{
      if(!v)return afterEdit();
      if(tt.workers.some(o=>o!==w&&o.id.toLowerCase()===v.toLowerCase())){alertUser("warn","Mã "+v+" đã có","Mỗi công nhân cần một mã nhân viên riêng.");return afterEdit()}
      if(S.me===w.id)S.me=v;w.id=v;afterEdit()}));
    c(inp("w-name-"+idx,w.name,"Họ tên",v=>{w.name=v||w.name;afterEdit()}));
    c(sel("w-team-"+idx,teamOpts,w.team,"Tổ",v=>{w.team=v;afterEdit()}));
    c(sel("w-stop-"+idx,stopOpts,w.stop,"Điểm đón",v=>{w.stop=v;afterEdit()}));
    tr.appendChild(delCell(()=>{tt.workers.splice(idx,1);afterEdit()}));
    wb.appendChild(tr);
  });
}

/* ---------- files: calendar, backup, timetable ---------- */
function saveFile(name,text,type){
  const blob=new Blob([text],{type});
  let file=null;try{file=new File([blob],name,{type})}catch(e){}
  if(window.navigator.standalone===true&&file&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
function saveBlob(name,blob){
  let file=null;try{file=new File([blob],name,{type:blob.type})}catch(e){}
  if(window.navigator.standalone===true&&file&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
function icsText(){
  const e2=s=>String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
  const f=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+"T"+pad(d.getHours())+pad(d.getMinutes())+"00";
  const now=new Date(),stamp=now.toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Nhac gio xe don//VI","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:Xe đón đi làm"];
  let n=0;const t=today0();
  for(let i=0;i<28;i++){
    const ds=ymd(addDays(t,i)),inst=instanceOf(ds);if(!inst)continue;
    if((S.log[ds]||{}).skip||inst.pick<now)continue;
    const eveMin=Math.round((inst.pick-atTime(addDays(inst.pick,-1),S.evening))/MIN);
    L.push("BEGIN:VEVENT","UID:xe-"+ds+"-"+inst.id+"@nhac-xe-don","DTSTAMP:"+stamp,"DTSTART:"+f(inst.pick),"DTEND:"+f(inst.start),
      "SUMMARY:"+e2("Xe đón "+inst.name+" lúc "+hm(inst.pick)),"LOCATION:"+e2(inst.stopName),
      "DESCRIPTION:"+e2("Có mặt tại "+inst.stopName+" trước "+hm(new Date(inst.pick.getTime()-S.early*MIN))+". Vào ca "+hm(inst.start)+". Xe không chờ người đến muộn."));
    [[S.lead1,"Còn "+S.lead1+" phút xe đón"],[S.lead2,"Ra điểm đón ngay"],[eveMin>S.lead1+60?eveMin:0,"Ngày mai đi "+inst.name+", xe đón "+hm(inst.pick)]].forEach(([m,txt])=>{
      if(m>0)L.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+e2(txt),"TRIGGER:-PT"+m+"M","END:VALARM")});
    L.push("END:VEVENT");n++;
  }
  L.push("END:VCALENDAR");
  return {text:L.join("\r\n")+"\r\n",count:n};
}

/* ---------- settings ---------- */
function renderSettings(){
  ["early","lead1","lead2"].forEach(k=>{const i=$(k);i.value=S[k];i.onchange=()=>{const v=parseInt(i.value,10);if(!isNaN(v)&&v>=0){S[k]=v;save();renderAll()}}});
  $("evening").value=S.evening;$("evening").onchange=e=>{if(e.target.value){S.evening=e.target.value;save();renderAll()}};
}
function renderAll(){renderStatus();renderWeek();renderLog();$("alarmTxt").textContent=S.lead1+" và "+S.lead2+" phút trước"}
function renderEverything(){renderPick();renderStops();renderAdmin();renderAll()}

/* ---------- events ---------- */
$("pickSearch").oninput=renderPick;
$("btnChangeMe").onclick=()=>{S.me=null;save();renderEverything();$("pickPanel").scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>$("pickSearch").focus(),300)};
$("btnArrive").onclick=()=>{
  const now=Date.now(),inst=primary(now);if(!inst)return;
  S.log[inst.date]={arr:now,who:S.me};if(!S.startedAt)S.startedAt=inst.date;save();
  report(inst,late0(now,inst)>0?"muon":"co-mat",now);
  const late=Math.round((now-inst.pick.getTime())/MIN);
  if(late>0)alertUser("bad","Đã ghi: đến muộn "+late+" phút","Nếu xe đã đi, gọi tổ trưởng ngay và tự đến xưởng trước "+hm(inst.start)+".");
  renderAll();
};
$("btnSkip").onclick=()=>{
  const inst=primary(Date.now());if(!inst)return;
  if((S.log[inst.date]||{}).skip){delete S.log[inst.date];report(inst,"huy-khong-di",null)}
  else{S.log[inst.date]={skip:true,who:S.me};report(inst,"khong-di",null)}
  save();renderAll();
};
$("btnSound").onclick=()=>{soundOn=!soundOn;$("btnSound").textContent=soundOn?"Âm thanh: BẬT":"Bật âm thanh nhắc";if(soundOn)beep(1)};
$("btnTest").onclick=()=>{soundOn=true;$("btnSound").textContent="Âm thanh: BẬT";alertUser("warn","Thử chuông nhắc","Bạn sẽ nghe tiếng này trước giờ xe đón.")};
$("btnNotify").onclick=async()=>{
  try{if(!("Notification" in window))throw 0;const p=await Notification.requestPermission();$("btnNotify").textContent=p==="granted"?"Đã bật thông báo":"Điện thoại chưa cho phép thông báo"}
  catch(e){$("btnNotify").textContent="Máy không hỗ trợ, hãy dùng Lịch"}
};
$("tClose").onclick=()=>{$("toast").hidden=true};
$("ovDate").value=ymd(addDays(new Date(),1));
$("ovAdd").onclick=()=>{
  const t=T().teams.find(x=>x.id===$("ovTeam").value),d=$("ovDate").value;if(!t||!d)return;
  t.overrides=t.overrides||{};t.overrides[d]=$("ovShift").value;afterEdit();
};
$("copyCsv").onclick=()=>{
  const rows=historyRows(),w=meW()||{};
  const csv=["Ma NV,Ho ten,Ngay,Ca,Diem don,Gio xe,Co mat,Ket qua"].concat(rows.map(r=>[w.id||"",w.name||"",r.ds,r.inst.name,r.inst.stopName,hm(r.inst.pick),r.rec.arr?hm(new Date(r.rec.arr)):"",r.v.map(x=>x[1]).join("; ")].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(","))).join("\n");
  navigator.clipboard.writeText(csv).then(()=>{$("copyMsg").textContent="Đã sao chép "+rows.length+" dòng. Dán vào Excel hoặc Zalo để gửi tổ trưởng."})
    .catch(()=>{$("copyMsg").textContent="Không sao chép được trên máy này."});
};
$("btnIcs").onclick=()=>{
  if(!meW()){alertUser("warn","Chưa chọn tên","Chọn tên của bạn trong danh sách trước khi tải lịch.");return}
  const {text,count}=icsText();
  if(!count){alertUser("warn","Chưa có chuyến xe nào","Tổ của bạn chưa được xếp ca trong 4 tuần tới.");return}
  saveFile("xe-don-"+S.me+"-"+ymd(new Date())+".ics",text,"text/calendar");
  alertUser("warn","Đã tạo lịch "+count+" chuyến xe","Mở file vừa tải và chọn Thêm vào Lịch. Báo thức sẽ kêu cả khi ứng dụng đang tắt.");
};
$("btnBackup").onclick=()=>{
  const data={app:"nhac-xe-don",v:2,exported:new Date().toISOString(),me:S.me,log:S.log,early:S.early,lead1:S.lead1,lead2:S.lead2,evening:S.evening,startedAt:S.startedAt,localTT:S.localTT};
  saveFile("sao-luu-xe-don-"+(S.me||"")+"-"+ymd(new Date())+".json",JSON.stringify(data,null,1),"application/json");
  $("backupMsg").textContent="Đã xuất file sao lưu. Giữ file này trong Zalo hoặc Google Drive.";
};
$("fileRestore").onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  f.text().then(t=>{
    const d=JSON.parse(t);if(d.app!=="nhac-xe-don"||typeof d.log!=="object")throw 0;
    ["me","log","early","lead1","lead2","evening","startedAt","localTT"].forEach(k=>{if(d[k]!==undefined)S[k]=d[k]});
    save();renderSettings();renderEverything();
    $("backupMsg").textContent="Đã khôi phục dữ liệu từ "+f.name+".";
  }).catch(()=>{$("backupMsg").textContent="File không đúng. Chọn file sao lưu do ứng dụng này xuất ra."});
  e.target.value="";
};
document.querySelector('label[for="fileRestore"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("fileRestore").click()}};
$("btnEdit").onclick=()=>{if(!S.localTT)S.localTT=clone(T());editing=true;save();renderEverything()};
$("addStop").onclick=()=>{T().stops.push({id:uid("d"),name:"Điểm đón mới",times:{}});afterEdit()};
$("addTeam").onclick=()=>{T().teams.push({id:uid("t"),name:"Tổ mới",roster:["OFF","S1","S1","S1","S1","S1","S1"],overrides:{}});afterEdit()};
$("addWorker").onclick=()=>{const tt=T();let n=tt.workers.length+1,id;do{id="NV"+String(n++).padStart(3,"0")}while(tt.workers.some(w=>w.id===id));
  tt.workers.push({id,name:"Công nhân mới",team:(tt.teams[0]||{}).id||"",stop:(tt.stops[0]||{}).id||""});afterEdit();
  setTimeout(()=>{const el=$("w-name-"+(tt.workers.length-1));el&&el.focus()},50)};
$("addShift").onclick=()=>{
  const tt=T(),k=$("newShiftCode").value.trim().toUpperCase();
  if(!/^[A-Z0-9]{1,4}$/.test(k)){alertUser("warn","Mã ca không hợp lệ","Dùng 1–4 chữ hoặc số, ví dụ S8.");return}
  if(tt.shifts[k]||k==="OFF"){alertUser("warn","Ca "+k+" đã có","Chọn mã khác.");return}
  tt.shifts[k]={name:k,start:"08:00",end:"16:00"};$("newShiftCode").value="";afterEdit();
};
$("reportUrl").onchange=e=>{const v=e.target.value.trim();if(v&&!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(v)){alertUser("warn","Địa chỉ chưa đúng","Dán URL ứng dụng web của Apps Script, dạng https://script.google.com/macros/s/.../exec");return}T().reportUrl=v;afterEdit()};
$("btnTestUrl").onclick=async()=>{
  const url=T().reportUrl;if(!url){$("urlMsg").textContent="Chưa có địa chỉ.";return}
  $("urlMsg").textContent="Đang kiểm tra…";
  try{const j=await (await fetch(url+"?action=ping")).json();$("urlMsg").textContent=j.ok?"✓ Kết nối được máy chủ báo cáo.":"Máy chủ trả lỗi: "+j.error}
  catch(e){$("urlMsg").textContent="Không kết nối được. Kiểm tra lại URL và quyền truy cập \"Bất kỳ ai\"."}
};
/* ---------- Excel import / export ---------- */
let pendingImport=null;
$("btnXlsxOut").onclick=async()=>{
  $("xlsxMsg").textContent="Đang tạo file Excel…";
  try{const blob=await window.XeDonExcel.exportWorkbook(T());
    const name="phan-ca-diem-don-"+ymd(new Date())+".xlsx";
    saveBlob(name,blob);$("xlsxMsg").textContent="Đã xuất "+name+". Sửa xong thì bấm \"Nhập từ Excel\".";}
  catch(e){$("xlsxMsg").textContent=e.message||"Không tạo được file Excel."}
};
$("fileXlsx").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  $("xlsxMsg").textContent="Đang đọc "+f.name+"…";$("xImport").hidden=true;pendingImport=null;
  try{
    const r=await window.XeDonExcel.importFile(f,clone(T()));
    const ul=$("xList");ul.innerHTML="";
    if(r.errors.length){
      $("xImport").className="ximport bad";$("xTitle").textContent="Chưa nhập được: có "+r.errors.length+" lỗi cần sửa trong file";
      r.errors.slice(0,40).forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.appendChild(li)});
      if(r.errors.length>40){const li=document.createElement("li");li.textContent="… và "+(r.errors.length-40)+" lỗi khác.";ul.appendChild(li)}
      $("xApply").hidden=true;
    }else{
      pendingImport=r.data;
      $("xImport").className="ximport ok";$("xTitle").textContent="Đọc được các trang: "+r.sheets.join(", ")+". Kiểm tra thay đổi rồi bấm Áp dụng.";
      (r.changes.length?r.changes:["Không có gì thay đổi so với dữ liệu hiện tại."]).forEach(t=>{const li=document.createElement("li");li.textContent=t;ul.appendChild(li)});
      $("xApply").hidden=!r.changes.length;
    }
    $("xImport").hidden=false;$("xlsxMsg").textContent="";
  }catch(err){$("xlsxMsg").textContent=(err&&err.message)||"Không đọc được file. Chọn file .xlsx hoặc .csv."}
};
document.querySelector('label[for="fileXlsx"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("fileXlsx").click()}};
$("xCancel").onclick=()=>{pendingImport=null;$("xImport").hidden=true};
$("xApply").onclick=()=>{
  if(!pendingImport)return;
  const keep=T();pendingImport.reportUrl=keep.reportUrl||pendingImport.reportUrl||"";
  S.localTT=pendingImport;pendingImport=null;editing=true;save();renderEverything();
  $("xImport").hidden=true;
  $("xlsxMsg").textContent="Đã áp dụng trên máy này. Bấm \"Xuất file lịch xe\" rồi tải lich-xe.json lên GitHub để mọi điện thoại nhận được.";
};

$("btnDropTT").onclick=()=>{S.localTT=null;editing=false;save();renderEverything()};
$("btnExportTT").onclick=()=>{
  const d=clone(T()),now=new Date();
  const bad=d.workers.filter(w=>!w.id||!d.teams.some(t=>t.id===w.team)||!d.stops.some(s=>s.id===w.stop));
  if(bad.length){alertUser("warn","Danh sách chưa đủ thông tin","Kiểm tra mã, tổ và điểm đón của: "+bad.map(w=>w.name).join(", ")+".");return}
  d.version=ymd(now)+"."+pad(now.getHours())+pad(now.getMinutes());
  saveFile("lich-xe.json",JSON.stringify(d,null,2),"application/json");
};

/* ---------- install + offline ---------- */
let deferredPrompt=null;
const isStandalone=()=>window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
if(isStandalone()){$("installed").hidden=false;$("installHint").textContent="Ứng dụng đã được cài trên máy này. Mở từ biểu tượng Xe đón trên màn hình chính."}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;$("btnInstall").hidden=false});
$("btnInstall").onclick=async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice.catch(()=>{});deferredPrompt=null;$("btnInstall").hidden=true};
window.addEventListener("appinstalled",()=>{$("installed").hidden=false;$("btnInstall").hidden=true});
if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
  navigator.serviceWorker.register("sw.js").then(reg=>{
    const offer=w=>{w.postMessage("skipWaiting")};
    setInterval(()=>reg.update().catch(()=>{}),30*60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)reg.update().catch(()=>{})});
    if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.addEventListener("updatefound",()=>{const w=reg.installing;w&&w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)offer(w)})});
  }).catch(()=>{});
  let reloaded=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!reloaded){reloaded=true;location.reload()}});
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){renderAll();checkReminders();loadCompany().then(flushOutbox)}});

renderSettings();renderEverything();loadCompany().then(flushOutbox);
setInterval(()=>{renderStatus();checkReminders()},1000);
setInterval(renderLog,60000);
try{navigator.wakeLock&&navigator.wakeLock.request("screen").catch(()=>{})}catch(e){}
})();
