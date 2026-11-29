(function(){
"use strict";
const {DOW,WEEK,MIN,pad,ymd,hm,parseYmd,addDays,atTime,today0,clone,esc,norm}=XD;
const KEY="nhac-xe-don-v2";
const $=id=>document.getElementById(id);
const EMPTY={shifts:{},stops:[],workers:[]};

/* ---------- state on this phone ---------- */
function fresh(){return {me:null,token:null,log:{},fired:{},outbox:[],device:null,early:5,lead1:30,lead2:10,evening:"20:00",tone:"bip",vol:70,vibrate:true,company:null}}
let S=fresh();
try{const r=localStorage.getItem(KEY);if(r)S=Object.assign(fresh(),JSON.parse(r))}catch(e){}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
if(!S.device){S.device="TB-"+Math.random().toString(36).slice(2,8).toUpperCase();save()}
delete S.localTT;
if(S.company)S.company=XD.migrate(S.company);

/* ---------- schedule from the manager (read-only here) ---------- */
function T(){return S.company||EMPTY}
function meW(){return S.me?T().workers.find(w=>w.id===S.me)||null:null}
function stopOf(w){return w?XD.stopById(T(),w.stop):null}
function instanceOf(ds){return XD.instance(T(),meW(),ds)}
let cfg=null;
async function getCfg(){if(!cfg)cfg=await XD.loadConfig();return cfg}
async function loadCompany(){
  if(!S.token){renderEverything();return}
  try{
    const r=await XD.loadSchedule({token:S.token});
    if(r.error){if(r.auth===false){logout("Phiên đăng nhập hết hạn hoặc mật khẩu đã được đặt lại. Đăng nhập lại.");return}showBanner("warn",r.error);return}
    const d=r.data,old=S.company&&S.company.version;
    if(r.token)S.token=r.token; // gia hạn phiên mỗi lần có mạng
    S.company=d;save();
    if(old&&old!==d.version)showBanner("ok","Lịch đã được cập nhật"+(d.updatedBy?" bởi "+d.updatedBy:"")+" ("+d.version+").");
    renderEverything();
  }catch(e){
    if(!S.company)showBanner("warn","Chưa tải được lịch của bạn. Kiểm tra mạng rồi mở lại ứng dụng.");
  }
}
function showBanner(kind,text,btn){
  const b=$("updBanner");b.className="banner"+(kind==="ok"?" ok":"");$("updText").textContent=text;b.hidden=false;
  $("updBtn").hidden=!btn;if(btn)$("updBtn").onclick=btn;
}

/* ---------- account: everyone must sign in with employee ID ---------- */
function renderAuth(){
  const w=meW(),locked=!S.token;
  document.body.classList.toggle("locked",locked);
  document.body.classList.toggle("no-me",locked);
  $("authPanel").hidden=!locked;
  $("meText").textContent=locked?"Chưa đăng nhập":w?w.name+" · "+w.id+(w.team?" · "+w.team:"")+" · "+(stopOf(w)?.name||"chưa có điểm đón"):S.me+" · đang tải lịch…";
  $("btnChangeMe").textContent="Đăng xuất";
}
function authTab(reg){$("tabLogin").setAttribute("aria-selected",String(!reg));$("tabReg").setAttribute("aria-selected",String(reg));$("formLogin").hidden=reg;$("formReg").hidden=!reg;authMsg("")}
function authMsg(t,ok){$("authMsg").textContent=t||"";$("authMsg").className="authmsg"+(ok?" ok":"")}
function signedIn(j){
  if(S.logOwner!==j.id){S.log={};S.logOwner=j.id;S.startedAt=ymd(new Date());S.outbox=[];S.lastSent=null}
  S.me=j.id;S.token=j.token;S.fired={};S.company=null;save();
  ["lPass","rPass","rPass2","rCode"].forEach(i=>$(i).value="");
  $("updBanner").hidden=true;renderEverything();loadCompany().then(flushOutbox);window.scrollTo(0,0);
}
function logout(why){
  S.token=null;S.company=null;save();renderEverything();
  authTab(false);$("lId").value=S.me||"";if(why)authMsg(why);
}
async function authCall(btn,payload){
  const c=await getCfg();
  if(!c.reportUrl){authMsg("Ứng dụng chưa kết nối máy chủ. Báo quản lý.");return null}
  const label=btn.textContent;btn.disabled=true;btn.textContent="Đang kiểm tra…";
  try{const j=await XD.api(c.reportUrl,payload);if(!j.ok){authMsg(j.error||"Không thành công");return null}return j}
  catch(e){authMsg(e.message);return null}
  finally{btn.disabled=false;btn.textContent=label}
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
  if(!inst){const un=meW()&&meW().unscheduled;set("chip-idle","Chưa có ca",un?"Bạn chưa có trong lịch phân ca":"Chưa có ca nào trong 7 ngày tới",un?"Tài khoản đã tạo xong. Quản lý sẽ xếp ca và điểm đón cho mã nhân viên của bạn.":"Quản lý chưa xếp ca cho bạn trong 7 ngày tới.","Xe đến sau","--:--");blank();return}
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
function beep(times,force){
  if(!soundOn&&!force)return;
  const vol=(S.vol||70)/100*0.35;
  try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();
    for(let i=0;i<times;i++){
      const t=ctx.currentTime+i*(S.tone==="chuong"?0.9:S.tone==="coi"?0.6:0.35);
      const tones=S.tone==="chuong"?[[1318,"sine",0.8],[1760,"sine",0.8]]:S.tone==="coi"?[[700,"sawtooth",0.5]]:[[880,"square",0.25]];
      tones.forEach(([f,type,len])=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=f;
        if(S.tone==="coi")o.frequency.linearRampToValueAtTime(1100,t+len);
        g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+len);
        o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+len+0.05)});
    }}catch(e){}
  try{if(S.vibrate!==false&&navigator.vibrate)navigator.vibrate([300,150,300,150,300])}catch(e){}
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
  S.outbox.push({action:"checkin",date:inst.date,workerId:w.id,name:w.name,team:w.team||"",shift:inst.id,stop:inst.stopName,pick:hm(inst.pick),
    arrival:arr?new Date(arr).toISOString():"",status,lateMin:arr?Math.round((arr-inst.pick.getTime())/MIN):null,deviceId:S.device,createdAt:Date.now()});
  save();flushOutbox();
}
let flushing=false;
async function flushOutbox(){
  const url=T().reportUrl||(cfg&&cfg.reportUrl);
  if(flushing||!S.outbox.length){renderSend();return}
  if(!url){renderSend();return}
  flushing=true;renderSend();
  try{
    while(S.outbox.length){
      const item=S.outbox[0];
      if(!S.token)throw new Error("Cần đăng nhập lại để gửi.");
      const j=await XD.api(url,{...item,token:S.token,queued:Date.now()-item.createdAt>5*MIN});
      if(!j.ok){if(j.auth===false){flushing=false;logout("Phiên đăng nhập hết hạn. Đăng nhập lại để gửi điểm danh còn lại.");return}throw new Error("Máy chủ báo lỗi: "+(j.error||"không rõ"))}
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

/* ---------- this week's shifts (read-only, set per worker by the manager) ---------- */
function renderWeek(){
  const w=$("week");w.innerHTML="";const me=meW();
  $("teamLabel").textContent="Do quản lý xếp";
  const today=today0(),monday=addDays(today,-((today.getDay()+6)%7));
  for(let i=0;i<7;i++){
    const d=addDays(monday,i),ds=ymd(d),inst=instanceOf(ds),ov=me&&me.overrides&&me.overrides[ds]!==undefined;
    const cell=document.createElement("div");cell.className="day"+(ds===ymd(today)?" today":"");
    cell.innerHTML='<div class="d">'+DOW[d.getDay()]+'</div><div class="dt num">'+pad(d.getDate())+"/"+pad(d.getMonth()+1)+'</div><div class="shiftcode">'+(inst?esc(inst.id):"Nghỉ")+'</div><div class="dt num">'+(inst?"xe "+hm(inst.pick):"–")+(ov?'<br><span class="tag t-warn">đổi</span>':"")+"</div>";
    w.appendChild(cell);
  }
  $("legend").innerHTML=Object.entries(T().shifts).map(([k,s])=>"<b>"+esc(k)+"</b> "+esc(s.name)+" "+s.start+"–"+s.end).join(" · ");
  const ol=$("ovList");ol.innerHTML="";
  if(me&&me.overrides)Object.keys(me.overrides).sort().filter(ds=>ds>=ymd(today)).forEach(ds=>{
    const id=me.overrides[ds],inst=instanceOf(ds);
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

/* ---------- timetable (read-only) ---------- */
function renderStops(){
  const tt=T(),ids=Object.keys(tt.shifts),mine=(stopOf(meW())||{}).id;
  $("ttInfo").textContent=tt.version?"Phiên bản "+tt.version+(tt.updatedBy?" · cập nhật bởi "+tt.updatedBy:""):"Chưa tải được lịch.";
  $("ttHead").innerHTML="<tr><th>Điểm đón</th>"+ids.map(k=>"<th>"+esc(tt.shifts[k].name)+'<br><span class="num" style="font-weight:400">vào '+tt.shifts[k].start+"</span></th>").join("")+"</tr>";
  const tb=$("ttBody");tb.innerHTML="";
  tt.stops.forEach(st=>{
    const tr=document.createElement("tr");if(st.id===mine)tr.style.fontWeight="700";
    tr.innerHTML="<td>"+esc(st.name)+(st.id===mine?" (điểm của bạn)":"")+"</td>"+ids.map(k=>'<td class="mono">'+(st.times[k]||"–")+"</td>").join("");
    tb.appendChild(tr);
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

/* ---------- settings: only reminders and ringtone are editable by workers ---------- */
function renderSettings(){
  ["early","lead1","lead2"].forEach(k=>{const i=$(k);i.value=S[k];i.onchange=()=>{const v=parseInt(i.value,10);if(!isNaN(v)&&v>=0){S[k]=v;save();renderAll()}}});
  $("evening").value=S.evening;$("evening").onchange=e=>{if(e.target.value){S.evening=e.target.value;save();renderAll()}};
  $("tone").value=S.tone||"bip";$("tone").onchange=e=>{S.tone=e.target.value;save();beep(1,true)};
  $("vol").value=S.vol||70;$("vol").onchange=e=>{S.vol=+e.target.value;save();beep(1,true)};
  $("vibrate").value=S.vibrate===false?"0":"1";$("vibrate").onchange=e=>{S.vibrate=e.target.value==="1";save()};
}
function renderAll(){renderStatus();renderWeek();renderLog();$("alarmTxt").textContent=S.lead1+" và "+S.lead2+" phút trước"}
function renderEverything(){renderAuth();renderStops();renderAll()}

/* ---------- events ---------- */
$("tabLogin").onclick=()=>authTab(false);$("tabReg").onclick=()=>authTab(true);
$("formLogin").onsubmit=async e=>{e.preventDefault();
  const j=await authCall($("btnLogin"),{action:"workerLogin",id:$("lId").value.trim(),pass:$("lPass").value});if(j)signedIn(j)};
$("formReg").onsubmit=async e=>{e.preventDefault();
  if($("rPass").value!==$("rPass2").value){authMsg("Hai lần nhập mật khẩu không giống nhau.");return}
  const j=await authCall($("btnReg"),{action:"workerRegister",id:$("rId").value.trim(),code:$("rCode").value.trim(),pass:$("rPass").value});
  if(j){signedIn(j);showBanner("ok",(j.reset?"Đã đặt mật khẩu mới.":"Đã tạo tài khoản.")+" Lần sau đăng nhập bằng mã nhân viên và mật khẩu vừa đặt.")}};
$("btnChangeMe").onclick=()=>{
  const b=$("btnChangeMe");
  if(S.outbox.length&&!b.dataset.sure){b.dataset.sure="1";b.textContent="Còn điểm danh chưa gửi. Bấm lần nữa để đăng xuất";setTimeout(()=>{delete b.dataset.sure;b.textContent="Đăng xuất"},5000);return}
  delete b.dataset.sure;logout("Đã đăng xuất.")};
$("formPass").onsubmit=async e=>{e.preventDefault();
  const c=await getCfg();$("cpMsg").textContent="Đang đổi…";
  try{const j=await XD.api(c.reportUrl,{action:"workerChangePass",token:S.token,old:$("cpOld").value,pass:$("cpNew").value});
    if(!j.ok){$("cpMsg").textContent=j.error;if(j.auth===false)logout("Phiên đăng nhập hết hạn. Đăng nhập lại.");return}
    S.token=j.token;save();$("cpOld").value="";$("cpNew").value="";$("cpMsg").textContent="Đã đổi mật khẩu. Các máy khác đang đăng nhập sẽ phải đăng nhập lại."}
  catch(err){$("cpMsg").textContent=err.message}};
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
$("btnTest").onclick=()=>{soundOn=true;$("btnSound").textContent="Âm thanh: BẬT";alertUser("warn","Thử chuông nhắc","Bạn sẽ nghe tiếng này trước giờ xe đón.");beep(2,true)};
$("btnNotify").onclick=async()=>{
  try{if(!("Notification" in window))throw 0;const p=await Notification.requestPermission();$("btnNotify").textContent=p==="granted"?"Đã bật thông báo":"Điện thoại chưa cho phép thông báo"}
  catch(e){$("btnNotify").textContent="Máy không hỗ trợ, hãy dùng Lịch"}
};
$("tClose").onclick=()=>{$("toast").hidden=true};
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
