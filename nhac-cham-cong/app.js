(function(){
"use strict";
const KEY="nhac-xe-don-v1";
const DOW=["CN","T2","T3","T4","T5","T6","T7"];
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const hm=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const parseYmd=s=>{const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const atTime=(base,t)=>{const[h,m]=t.split(":").map(Number);const x=new Date(base);x.setHours(h,m,0,0);return x};
const MIN=60000;
const uid=()=>"s"+Math.random().toString(36).slice(2,8);
const clone=o=>JSON.parse(JSON.stringify(o));
const $=id=>document.getElementById(id);

/* Built-in timetable, used only until data/lich-xe.json has loaded once. */
const BUILTIN={version:"tich-hop",shifts:{C1:{name:"Ca 1",start:"06:00",end:"14:00"},C2:{name:"Ca 2",start:"14:00",end:"22:00"},C3:{name:"Ca 3",start:"22:00",end:"06:00"},HC:{name:"Hành chính",start:"08:00",end:"17:00"}},
  stops:[{id:"a",name:"Điểm 1 – Chợ phường (mẫu)",times:{C1:"05:10",C2:"13:10",C3:"21:10",HC:"07:10"}},{id:"b",name:"Điểm 2 – Ngã ba trạm y tế (mẫu)",times:{C1:"05:20",C2:"13:20",C3:"21:20",HC:"07:20"}},{id:"c",name:"Điểm 3 – Cổng trường THCS (mẫu)",times:{C1:"05:30",C2:"13:30",C3:"21:30",HC:"07:30"}}]};

/* ---------- state ---------- */
function fresh(){
  return {worker:"",myStop:"",roster:["OFF","C1","C1","C1","C2","C2","C2"],overrides:{},log:{},fired:{},
    early:5,lead1:30,lead2:10,evening:"20:00",company:null,localTT:null,since:null,seeded:false};
}
let S=fresh();
try{const r=localStorage.getItem(KEY);if(r)S=Object.assign(fresh(),JSON.parse(r))}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
let editing=false;
function T(){return S.localTT||S.company||BUILTIN}
function stopOf(){const st=T().stops;return st.find(s=>s.id===S.myStop)||st[0]||null}
function shiftIdFor(ds){return S.overrides[ds]??S.roster[parseYmd(ds).getDay()]}
function instanceOf(ds){
  const id=shiftIdFor(ds), sh=T().shifts[id]; if(!sh)return null;
  const base=parseYmd(ds), start=atTime(base,sh.start);
  const stop=stopOf(), pt=stop&&stop.times[id];
  let pick=pt?atTime(base,pt):new Date(start.getTime()-45*MIN);
  if(pick>start)pick=addDays(pick,-1);
  return {date:ds,id,name:sh.name,start,pick,stopName:stop?stop.name:"(chưa chọn điểm đón)"};
}
// first run: a few clearly marked example days so the history is not empty
if(!S.seeded){
  const t=new Date();t.setHours(0,0,0,0);
  [[1,-6],[2,-2],[3,4],[4,"skip"],[5,-8],[6,"miss"]].forEach(([back,off])=>{
    const ds=ymd(addDays(t,-back)),inst=instanceOf(ds);if(!inst)return;
    S.log[ds]=off==="skip"?{skip:true,sample:true}:off==="miss"?{sample:true}:{arr:inst.pick.getTime()+off*MIN,sample:true};
  });
  S.since=ymd(addDays(t,-6));S.seeded=true;save();
}

/* ---------- company timetable (shared, updated by the team leader) ---------- */
function validTT(d){return d&&typeof d==="object"&&d.shifts&&Array.isArray(d.stops)&&d.stops.every(s=>s.id&&s.name&&s.times)}
async function loadCompany(){
  try{
    const r=await fetch("data/lich-xe.json?t="+Date.now(),{cache:"no-store"});
    if(!r.ok)throw new Error(r.status);
    const d=await r.json(); if(!validTT(d))throw new Error("bad");
    const old=S.company&&S.company.version;
    S.company=d;save();
    if(old&&old!==d.version)showBanner("ok","Đã cập nhật lịch xe mới ("+d.version+"). "+(d.updatedNote||""));
    renderStops();renderAll();
  }catch(e){
    if(!S.company)showBanner("warn","Chưa tải được lịch xe của công ty. Đang dùng lịch mẫu có sẵn. Kiểm tra mạng rồi mở lại ứng dụng.");
  }
}
function showBanner(kind,text,btn){
  const b=$("updBanner");b.className="banner"+(kind==="ok"?" ok":"");$("updText").textContent=text;b.hidden=false;
  $("updBtn").hidden=!btn;if(btn)$("updBtn").onclick=btn;
}

/* ---------- logic ---------- */
function primary(now){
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
function fmtDur(ms){ms=Math.abs(ms);const t=Math.floor(ms/1000),d=Math.floor(t/86400),h=Math.floor(t%86400/3600),m=Math.floor(t%3600/60),s=t%60;
  if(d>0)return d+" ngày "+h+" giờ";return (h>0?h+":"+pad(m):pad(m))+":"+pad(s)}
function fmtMin(ms){const m=Math.round(ms/MIN);return m>=60?Math.floor(m/60)+" giờ "+(m%60)+" phút":m+" phút"}
function dayLabel(ds,now){
  const t=ymd(new Date(now)),tm=ymd(addDays(new Date(now),1));
  return ds===t?"hôm nay":ds===tm?"ngày mai":DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN",{day:"2-digit",month:"2-digit"});
}

/* ---------- status ---------- */
function renderStatus(){
  const now=Date.now(),nd=new Date(now);
  $("clock").textContent=nd.toLocaleTimeString("vi-VN",{hour12:false})+" · "+DOW[nd.getDay()]+" "+nd.toLocaleDateString("vi-VN");
  const inst=primary(now),chip=$("chip"),cd=$("countdown");
  const set=(cls,txt,head,sub,cdl,cdv)=>{chip.className="state-chip "+cls;chip.textContent=txt;$("headline").textContent=head;$("sub").textContent=sub;$("cdLabel").textContent=cdl;cd.textContent=cdv};
  cd.classList.remove("pulse");
  if(!inst){set("chip-idle","Chưa có ca","Chưa có ca nào trong 7 ngày tới","Xếp ca ở mục Phân ca tuần bên dưới.","Xe đến sau","--:--");
    $("btnArrive").disabled=true;$("btnSkip").disabled=true;["sName","sPick","sBy","sTime"].forEach(i=>$(i).textContent="–");return}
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
    if(navigator.serviceWorker&&navigator.serviceWorker.ready){
      navigator.serviceWorker.ready.then(r=>r.showNotification(title,{body,icon:"icons/icon-192.png",badge:"icons/icon-192.png",vibrate:[300,150,300],tag:"xe-don",renotify:true})).catch(()=>new Notification(title,{body}));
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
  // keep the "fired" list small
  const cut=ymd(addDays(today,-3));Object.keys(S.fired).forEach(k=>{if(k.slice(0,10)<cut)delete S.fired[k]});
}

/* ---------- roster ---------- */
function shiftOptions(sel,val,short){
  sel.innerHTML="";
  [...Object.entries(T().shifts).map(([k,v])=>[k,short?k:v.name]),["OFF","Nghỉ"]].forEach(([k,n])=>{const o=document.createElement("option");o.value=k;o.textContent=n;if(k===val)o.selected=true;sel.appendChild(o)});
}
function renderWeek(){
  const w=$("week");w.innerHTML="";
  const today=new Date();today.setHours(0,0,0,0);
  const monday=addDays(today,-((today.getDay()+6)%7));
  for(let i=0;i<7;i++){
    const d=addDays(monday,i),dow=d.getDay(),ds=ymd(d),inst=instanceOf(ds);
    const cell=document.createElement("div");cell.className="day"+(ds===ymd(today)?" today":"");
    cell.innerHTML='<div class="d">'+DOW[dow]+'</div><div class="dt num">'+pad(d.getDate())+"/"+pad(d.getMonth()+1)+"</div>";
    const sel=document.createElement("select");sel.id="roster-"+dow;sel.setAttribute("aria-label","Ca thường lệ "+DOW[dow]);
    shiftOptions(sel,S.roster[dow],true);sel.onchange=()=>{S.roster[dow]=sel.value;save();renderAll()};
    cell.appendChild(sel);
    const pk=document.createElement("div");pk.className="dt num";pk.style.marginTop="4px";
    pk.textContent=inst?"xe "+hm(inst.pick)+(S.overrides[ds]?" · đổi":""):"–";
    cell.appendChild(pk);w.appendChild(cell);
  }
  $("legend").innerHTML=Object.entries(T().shifts).map(([k,s])=>"<b>"+k+"</b> "+esc(s.name)+" "+s.start+"–"+s.end).join(" · ");
  shiftOptions($("ovShift"),$("ovShift").value||"C2");
  const ol=$("ovList");ol.innerHTML="";
  const cut=ymd(addDays(today,-14));
  Object.keys(S.overrides).sort().forEach(ds=>{
    if(ds<cut){delete S.overrides[ds];return}
    const li=document.createElement("li"),id=S.overrides[ds],inst=instanceOf(ds);
    li.innerHTML='<span class="num">'+DOW[parseYmd(ds).getDay()]+" "+parseYmd(ds).toLocaleDateString("vi-VN")+" → <b>"+esc(T().shifts[id]?.name||"Nghỉ")+"</b>"+(inst?" · xe "+hm(inst.pick):"")+"</span>";
    const b=document.createElement("button");b.textContent="Bỏ";b.onclick=()=>{delete S.overrides[ds];save();renderAll()};
    li.appendChild(b);ol.appendChild(li);
  });
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}

/* ---------- history ---------- */
function historyRows(){
  const now=Date.now(),rows=[];const today=new Date();today.setHours(0,0,0,0);
  for(let i=0;i<14;i++){
    const ds=ymd(addDays(today,-i)),inst=instanceOf(ds),rec=S.log[ds]||{};
    if(!inst||(S.since&&ds<S.since))continue;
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
    tr.innerHTML='<td class="mono">'+DOW[d.getDay()]+" "+pad(d.getDate())+"/"+pad(d.getMonth()+1)+(r.rec.sample?'<span class="sample">mẫu</span>':"")+"</td><td>"+esc(r.inst.name)+'</td><td class="mono">'+hm(r.inst.pick)+'</td><td class="mono">'+(r.rec.arr?hm(new Date(r.rec.arr)):"–")+"</td><td>"+r.v.map(([l,t])=>'<span class="tag t-'+l+'">'+t+"</span>").join("")+"</td>";
    tb.appendChild(tr);
  });
  if(!rows.length)tb.innerHTML='<tr><td colspan="5" style="color:var(--muted)">Chưa có chuyến xe nào được ghi. Bấm "Tôi đã có mặt ở điểm đón" khi tới nơi.</td></tr>';
  $("stats").innerHTML='<div class="stat"><div class="v num">'+rows.length+'</div><div class="label">Chuyến xe</div></div><div class="stat"><div class="v num">'+ok+'</div><div class="label">Đến đúng giờ</div></div><div class="stat"><div class="v num'+(bad?" bad":"")+'">'+bad+'</div><div class="label">Muộn / lỡ xe</div></div>';
  $("clearSample").hidden=!Object.values(S.log).some(r=>r.sample);
  // trim log older than 60 days
  const cut=ymd(addDays(today0(),-60));Object.keys(S.log).forEach(k=>{if(k<cut)delete S.log[k]});
}
function today0(){const t=new Date();t.setHours(0,0,0,0);return t}

/* ---------- timetable ---------- */
function renderStops(){
  const tt=T(),ids=Object.keys(tt.shifts);
  $("ttSource").textContent=S.localTT?"Bản sửa trên máy này":S.company?"Lịch công ty":"Lịch mẫu có sẵn";
  $("ttInfo").textContent=S.localTT?"Máy này đang dùng lịch xe do bạn sửa. Xuất file và gửi lên để mọi người cùng dùng.":S.company?"Phiên bản "+S.company.version+(S.company.updatedNote?". "+S.company.updatedNote:""):"Chưa tải được lịch công ty.";
  $("ttHead").innerHTML="<tr><th>Điểm đón</th>"+ids.map(k=>"<th>"+esc(tt.shifts[k].name)+"<br><span class=\"num\" style=\"font-weight:400\">vào "+tt.shifts[k].start+"</span></th>").join("")+(editing?"<th></th>":"")+"</tr>";
  const tb=$("ttBody");tb.innerHTML="";
  tt.stops.forEach(st=>{
    const tr=document.createElement("tr");
    if(st.id===(stopOf()||{}).id)tr.style.fontWeight="700";
    const td0=document.createElement("td");
    if(editing){const nm=document.createElement("input");nm.id="stop-"+st.id;nm.value=st.name;nm.setAttribute("aria-label","Tên điểm đón");
      nm.onchange=()=>{st.name=nm.value.trim()||st.name;save();renderStops();renderAll()};td0.appendChild(nm)}
    else td0.textContent=st.name;
    tr.appendChild(td0);
    ids.forEach(k=>{const td=document.createElement("td");
      if(editing){const i=document.createElement("input");i.type="time";i.id="stop-"+st.id+"-"+k;i.value=st.times[k]||"";
        i.setAttribute("aria-label",st.name+" "+tt.shifts[k].name);i.onchange=()=>{st.times[k]=i.value;save();renderAll()};td.appendChild(i)}
      else{td.className="mono";td.textContent=st.times[k]||"–"}
      tr.appendChild(td)});
    if(editing){const td=document.createElement("td"),b=document.createElement("button");b.className="del";b.textContent="Xoá";
      b.onclick=()=>{if(tt.stops.length<2)return;tt.stops.splice(tt.stops.indexOf(st),1);save();renderStops();renderAll()};
      td.appendChild(b);tr.appendChild(td)}
    tb.appendChild(tr);
  });
  const sel=$("myStop");sel.innerHTML="";
  tt.stops.forEach(st=>{const o=document.createElement("option");o.value=st.id;o.textContent=st.name;if(st.id===(stopOf()||{}).id)o.selected=true;sel.appendChild(o)});
  $("btnEdit").hidden=editing;$("addStop").hidden=!editing;$("btnExportTT").hidden=!editing&&!S.localTT;$("btnDropTT").hidden=!S.localTT;
}

/* ---------- files: calendar, backup, timetable ---------- */
function saveFile(name,text,type){
  const blob=new Blob([text],{type});
  const file=(()=>{try{return new File([blob],name,{type})}catch(e){return null}})();
  // iPhone app mode cannot download files: hand them to the share sheet instead
  const standaloneIOS=window.navigator.standalone===true;
  if(standaloneIOS&&file&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
function icsText(){
  const esc2=s=>String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");
  const f=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+"T"+pad(d.getHours())+pad(d.getMinutes())+"00";
  const now=new Date(),stamp=now.toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Nhac gio xe don//VI","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:Xe đón đi làm"];
  let n=0;const t=today0();
  for(let i=0;i<28;i++){
    const ds=ymd(addDays(t,i)),inst=instanceOf(ds);if(!inst)continue;
    if((S.log[ds]||{}).skip)continue;
    if(inst.pick<now)continue;
    const ev=atTime(addDays(inst.pick,-1),S.evening);
    const eveMin=Math.round((inst.pick-ev)/MIN);
    L.push("BEGIN:VEVENT","UID:xe-"+ds+"-"+inst.id+"@nhac-xe-don","DTSTAMP:"+stamp,"DTSTART:"+f(inst.pick),"DTEND:"+f(inst.start),
      "SUMMARY:"+esc2("Xe đón "+inst.name+" lúc "+hm(inst.pick)),"LOCATION:"+esc2(inst.stopName),
      "DESCRIPTION:"+esc2("Có mặt tại "+inst.stopName+" trước "+hm(new Date(inst.pick.getTime()-S.early*MIN))+". Vào ca "+hm(inst.start)+". Xe không chờ người đến muộn."));
    [[S.lead1,"Còn "+S.lead1+" phút xe đón"],[S.lead2,"Ra điểm đón ngay"],[eveMin>S.lead1+60?eveMin:0,"Ngày mai đi "+inst.name+", xe đón "+hm(inst.pick)]].forEach(([m,txt])=>{
      if(m>0)L.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+esc2(txt),"TRIGGER:-PT"+m+"M","END:VALARM")});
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

/* ---------- events ---------- */
$("worker").value=S.worker;
$("worker").oninput=e=>{S.worker=e.target.value;save()};
$("myStop").onchange=e=>{S.myStop=e.target.value;save();renderStops();renderAll()};
$("btnArrive").onclick=()=>{
  const now=Date.now(),inst=primary(now);if(!inst)return;
  S.log[inst.date]={arr:now,stop:(stopOf()||{}).id};save();
  const late=Math.round((now-inst.pick.getTime())/MIN);
  if(late>0)alertUser("bad","Đã ghi: đến muộn "+late+" phút","Nếu xe đã đi, gọi tổ trưởng ngay và tự đến xưởng trước "+hm(inst.start)+".");
  renderAll();
};
$("btnSkip").onclick=()=>{
  const inst=primary(Date.now());if(!inst)return;
  if((S.log[inst.date]||{}).skip)delete S.log[inst.date];else S.log[inst.date]={skip:true};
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
$("ovAdd").onclick=()=>{const d=$("ovDate").value;if(!d)return;S.overrides[d]=$("ovShift").value;save();renderAll()};
$("clearSample").onclick=()=>{Object.keys(S.log).forEach(k=>{if(S.log[k].sample)delete S.log[k]});S.since=ymd(new Date());save();renderAll()};
$("copyCsv").onclick=()=>{
  const rows=historyRows();
  const csv=["Cong nhan,Ngay,Ca,Diem don,Gio xe,Co mat,Ket qua"].concat(rows.map(r=>[S.worker||"",r.ds,r.inst.name,r.inst.stopName,hm(r.inst.pick),r.rec.arr?hm(new Date(r.rec.arr)):"",r.v.map(x=>x[1]).join("; ")].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(","))).join("\n");
  navigator.clipboard.writeText(csv).then(()=>{$("copyMsg").textContent="Đã sao chép "+rows.length+" dòng. Dán vào Excel hoặc Zalo để gửi tổ trưởng."})
    .catch(()=>{$("copyMsg").textContent="Không sao chép được trên máy này."});
};
$("btnIcs").onclick=()=>{
  const {text,count}=icsText();
  if(!count){alertUser("warn","Chưa có chuyến xe nào","Xếp ca ở mục Phân ca tuần trước khi tải lịch.");return}
  saveFile("xe-don-"+ymd(new Date())+".ics",text,"text/calendar");
  alertUser("warn","Đã tạo lịch "+count+" chuyến xe","Mở file vừa tải và chọn Thêm vào Lịch. Báo thức sẽ kêu cả khi ứng dụng đang tắt.");
};
$("btnBackup").onclick=()=>{
  const data={app:"nhac-xe-don",exported:new Date().toISOString(),worker:S.worker,myStop:S.myStop,roster:S.roster,overrides:S.overrides,log:S.log,early:S.early,lead1:S.lead1,lead2:S.lead2,evening:S.evening,since:S.since,localTT:S.localTT};
  saveFile("sao-luu-xe-don-"+ymd(new Date())+".json",JSON.stringify(data,null,1),"application/json");
  $("backupMsg").textContent="Đã xuất file sao lưu. Giữ file này trong Zalo hoặc Google Drive.";
};
$("fileRestore").onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  f.text().then(t=>{
    const d=JSON.parse(t);if(d.app!=="nhac-xe-don"||!Array.isArray(d.roster))throw 0;
    ["worker","myStop","roster","overrides","log","early","lead1","lead2","evening","since","localTT"].forEach(k=>{if(d[k]!==undefined)S[k]=d[k]});
    save();$("worker").value=S.worker;renderSettings();renderStops();renderAll();
    $("backupMsg").textContent="Đã khôi phục dữ liệu từ "+f.name+".";
  }).catch(()=>{$("backupMsg").textContent="File không đúng. Chọn file sao lưu do ứng dụng này xuất ra."});
  e.target.value="";
};
document.querySelector('label[for="fileRestore"]').onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("fileRestore").click()}};
$("btnEdit").onclick=()=>{if(!S.localTT)S.localTT=clone(T());editing=true;save();renderStops()};
$("addStop").onclick=()=>{S.localTT.stops.push({id:uid(),name:"Điểm đón mới",times:{}});save();renderStops()};
$("btnDropTT").onclick=()=>{S.localTT=null;editing=false;save();renderStops();renderAll()};
$("btnExportTT").onclick=()=>{
  const d=clone(T());const now=new Date();
  d.version=ymd(now)+"."+pad(now.getHours())+pad(now.getMinutes());
  d.updatedNote=d.updatedNote||"";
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
    const offer=w=>showBanner("ok","Có phiên bản ứng dụng mới.",()=>{w.postMessage("skipWaiting")});
    if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.addEventListener("updatefound",()=>{const w=reg.installing;w&&w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)offer(w)})});
  }).catch(()=>{});
  let reloaded=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!reloaded){reloaded=true;location.reload()}});
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){renderAll();checkReminders();loadCompany()}});

renderSettings();renderStops();renderAll();loadCompany();
setInterval(()=>{renderStatus();checkReminders()},1000);
setInterval(renderLog,60000);
try{navigator.wakeLock&&navigator.wakeLock.request("screen").catch(()=>{})}catch(e){}
})();
