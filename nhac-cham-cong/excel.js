/* Nhập / xuất Excel cho admin và quản lý: ca, điểm đón (theo tên chi tiết),
   phân ca từng công nhân (T2–CN), đổi ca theo ngày.
   Dùng SheetJS (tải khi cần từ cdnjs). Không đụng tới giao diện: quanly.js gọi các hàm ở đây. */
(function(){
"use strict";
const LIB="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const DAYS=[["T2",1],["T3",2],["T4",3],["T5",4],["T6",5],["T7",6],["CN",0]];
const pad=n=>String(n).padStart(2,"0");
const norm=s=>String(s??"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d").replace(/\s+/g," ").trim();
const uid=p=>p+Math.random().toString(36).slice(2,7);

let loading=null;
function loadLib(){
  if(window.XLSX)return Promise.resolve(window.XLSX);
  if(loading)return loading;
  loading=new Promise((res,rej)=>{const s=document.createElement("script");s.src=LIB;s.onload=()=>res(window.XLSX);
    s.onerror=()=>{loading=null;rej(new Error("Không tải được thư viện Excel. Cần có mạng khi nhập hoặc xuất Excel."))};document.head.appendChild(s)});
  return loading;
}

/* ---------- export ---------- */
async function exportWorkbook(tt){
  const X=await loadLib();
  const codes=Object.keys(tt.shifts);
  const stopName=id=>(tt.stops.find(s=>s.id===id)||{}).name||"";
  const off=v=>v==="OFF"||!v?"Nghỉ":v;
  const workers=tt.workers.slice().sort((a,b)=>(a.team||"").localeCompare(b.team||"","vi")||a.id.localeCompare(b.id,"vi"));
  const sheets=[
    ["HuongDan",[
      ["HƯỚNG DẪN SỬA FILE PHÂN CA VÀ ĐIỂM ĐÓN"],[""],
      ["Trang","Nội dung","Lưu ý"],
      ["Ca","Mã ca, tên ca, giờ bắt đầu, giờ kết thúc","Giờ ghi dạng 06:00. Ca qua đêm: giờ kết thúc nhỏ hơn giờ bắt đầu."],
      ["DiemDon","Tên điểm đón chi tiết và giờ xe đón cho từng ca","Mỗi cột là một mã ca. Bỏ trống nếu xe không đón ca đó. Tên điểm đón không được trùng."],
      ["PhanCa","Mỗi công nhân một dòng: tổ, điểm đón, ca từ T2 đến CN","Điểm đón ghi đúng tên như trang DiemDon. Ca ghi mã ca (S1, S2...) hoặc Nghỉ."],
      ["DoiCa","Đổi ca theo ngày cho từng công nhân","Ngày ghi dạng 2026-12-01 hoặc 01/12/2026. Cột Họ tên chỉ để dễ đọc."],
      [""],["Không đổi tên cột ở dòng đầu mỗi trang. Có thể thêm hoặc xoá dòng."],
      ["Trang nào không có trong file khi nhập thì giữ nguyên dữ liệu cũ."],
      ["Không ghi số điện thoại, CCCD, địa chỉ nhà."]
    ],[12,50,70]],
    ["Ca",[["Mã ca","Tên ca","Bắt đầu","Kết thúc"]].concat(codes.map(k=>[k,tt.shifts[k].name,tt.shifts[k].start,tt.shifts[k].end])),[10,22,10,10]],
    ["DiemDon",[["Tên điểm đón"].concat(codes)].concat(tt.stops.map(s=>[s.name].concat(codes.map(k=>s.times[k]||"")))),[44].concat(codes.map(()=>8))],
    ["PhanCa",[["Mã NV","Họ tên","Tổ","Điểm đón"].concat(DAYS.map(d=>d[0]))].concat(workers.map(w=>[w.id,w.name,w.team||"",stopName(w.stop)].concat(DAYS.map(([,i])=>off(w.roster[i]))))),[10,26,14,40].concat(DAYS.map(()=>7))],
    ["DoiCa",[["Mã NV","Họ tên","Ngày","Ca"]].concat(...workers.map(w=>Object.keys(w.overrides||{}).sort().map(ds=>[w.id,w.name,ds,off(w.overrides[ds])]))),[10,26,12,8]]
  ];
  const wb=X.utils.book_new();
  sheets.forEach(([name,aoa,widths])=>{
    const ws=X.utils.aoa_to_sheet(aoa);
    Object.keys(ws).forEach(k=>{if(k[0]!=="!"&&ws[k].t==="s"&&/^\d{1,2}:\d{2}$|^\d{4}-\d{2}-\d{2}$/.test(ws[k].v))ws[k].z="@"});
    ws["!cols"]=widths.map(w=>({wch:w}));
    X.utils.book_append_sheet(wb,ws,name);
  });
  const out=X.write(wb,{bookType:"xlsx",type:"array"});
  return new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}

/* ---------- import helpers ---------- */
function timeOf(v){
  if(v===""||v==null)return "";
  if(typeof v==="number"){const m=Math.round((v%1)*1440);return pad(Math.floor(m/60)%24)+":"+pad(m%60)}
  if(v instanceof Date)return pad(v.getHours())+":"+pad(v.getMinutes());
  const m=String(v).trim().match(/^(\d{1,2})\s*[:hg.]\s*(\d{2})?\s*$/i);
  if(!m)return null;
  const h=+m[1],mi=+(m[2]||0);if(h>23||mi>59)return null;
  return pad(h)+":"+pad(mi);
}
function dateOf(v,X){
  if(v===""||v==null)return null;
  if(typeof v==="number"){const d=X.SSF.parse_date_code(v);return d?d.y+"-"+pad(d.m)+"-"+pad(d.d):null}
  if(v instanceof Date)return v.getFullYear()+"-"+pad(v.getMonth()+1)+"-"+pad(v.getDate());
  const s=String(v).trim();let m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)))return m[1]+"-"+pad(m[2])+"-"+pad(m[3]);
  if((m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)))return m[3]+"-"+pad(m[2])+"-"+pad(m[1]);
  return null;
}
const isOff=v=>["","nghi","off","-","x"].includes(norm(v));
const cell=v=>String(v??"").trim();

function kindOf(head){
  const h=head.map(norm),has=x=>h.includes(x);
  if(has("ma nv")&&has("t2"))return "workers";
  if(has("ma nv")&&has("ngay"))return "overrides";
  if(has("ma ca")&&(has("bat dau")||has("gio bat dau")))return "shifts";
  if(has("ten diem don")||has("diem don")&&!has("ma nv"))return "stops";
  return null;
}

/* ---------- import ---------- */
async function importFile(file,base){
  const X=await loadLib();
  const buf=await file.arrayBuffer();
  const wb=/\.csv$/i.test(file.name)?X.read(new TextDecoder("utf-8").decode(buf),{type:"string",raw:true}):X.read(buf,{type:"array"});
  const errors=[],tables={};
  wb.SheetNames.forEach(n=>{
    const rows=X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:""});
    const hi=rows.findIndex(r=>kindOf(r));if(hi<0)return;
    const kind=kindOf(rows[hi]);
    if(tables[kind]){errors.push("Có hai trang cùng loại ("+tables[kind].name+", "+n+"). Chỉ giữ một trang.");return}
    tables[kind]={name:n,head:rows[hi].map(norm),raw:rows[hi],body:rows.slice(hi+1).filter(r=>r.some(c=>cell(c)!=="")),first:hi+2};
  });
  if(!Object.keys(tables).length)return {errors:["Không tìm thấy trang nào đúng mẫu. Bấm \"Xuất Excel\" để lấy file mẫu, sửa trong đó rồi nhập lại."],data:null};
  const col=(t,...names)=>{for(const n of names){const i=t.head.indexOf(n);if(i>=0)return i}return -1};
  const where=(t,i)=>"Trang "+t.name+", dòng "+(t.first+i)+": ";
  const d=JSON.parse(JSON.stringify(base));

  if(tables.shifts){const t=tables.shifts,cC=col(t,"ma ca"),cN=col(t,"ten ca","ten"),cS=col(t,"bat dau","gio bat dau"),cE=col(t,"ket thuc","gio ket thuc");
    const shifts={};
    t.body.forEach((r,i)=>{const k=cell(r[cC]).toUpperCase(),w=where(t,i);
      if(!/^[A-Z0-9]{1,4}$/.test(k)||k==="OFF"){errors.push(w+"mã ca \""+cell(r[cC])+"\" không hợp lệ (1–4 chữ/số, ví dụ S1).");return}
      if(shifts[k]){errors.push(w+"mã ca "+k+" bị trùng.");return}
      const s=timeOf(r[cS]),e=cE>=0?timeOf(r[cE]):"";
      if(!s){errors.push(w+"giờ bắt đầu của "+k+" không đọc được.");return}
      if(e===null){errors.push(w+"giờ kết thúc của "+k+" không đọc được.");return}
      shifts[k]={name:cell(r[cN])||k,start:s,end:e||s};
    });
    if(!Object.keys(shifts).length)errors.push("Trang "+t.name+": không có ca nào.");
    d.shifts=shifts;
  }
  const codes=Object.keys(d.shifts);
  const shiftOf=(v,w,label)=>{if(isOff(v))return "OFF";const k=cell(v).toUpperCase();if(d.shifts[k])return k;errors.push(w+label+" \""+cell(v)+"\" không có trong danh sách ca ("+codes.join(", ")+").");return "OFF"};

  if(tables.stops){const t=tables.stops,cN=col(t,"ten diem don","diem don");
    const byName=Object.fromEntries(base.stops.map(s=>[norm(s.name),s])),seen=new Set();d.stops=[];
    const shiftCols=t.raw.map((h,i)=>[cell(h).toUpperCase(),i]).filter(([h])=>codes.includes(h));
    t.raw.forEach((h,i)=>{const H=cell(h).toUpperCase();if(i!==cN&&H&&/^[A-Z0-9]{1,4}$/.test(H)&&!codes.includes(H))errors.push("Trang "+t.name+": cột \""+cell(h)+"\" không phải mã ca nào ("+codes.join(", ")+").")});
    t.body.forEach((r,i)=>{const name=cell(r[cN]),w=where(t,i);
      if(!name){errors.push(w+"thiếu tên điểm đón.");return}
      if(seen.has(norm(name))){errors.push(w+"điểm đón \""+name+"\" bị trùng tên.");return}seen.add(norm(name));
      const times={};
      shiftCols.forEach(([k,ci])=>{const v=timeOf(r[ci]);if(v===null)errors.push(w+"giờ xe ca "+k+" \""+cell(r[ci])+"\" không đọc được.");else if(v)times[k]=v});
      const old=byName[norm(name)];
      d.stops.push({id:old?old.id:uid("d"),name,times});
    });
  }
  const stopByName=Object.fromEntries(d.stops.map(s=>[norm(s.name),s]));

  if(tables.workers){const t=tables.workers,cI=col(t,"ma nv"),cN=col(t,"ho ten","ten"),cT=col(t,"to"),cS=col(t,"diem don","ten diem don");
    const old=Object.fromEntries(base.workers.map(w=>[w.id.toLowerCase(),w])),seen=new Set();d.workers=[];
    t.body.forEach((r,i)=>{const id=cell(r[cI]),w=where(t,i);
      if(!id){errors.push(w+"thiếu mã NV.");return}
      if(seen.has(id.toLowerCase())){errors.push(w+"mã NV "+id+" bị trùng.");return}seen.add(id.toLowerCase());
      const name=cell(r[cN]);if(!name)errors.push(w+"thiếu họ tên của "+id+".");
      const sn=cell(r[cS]),stop=stopByName[norm(sn)];
      if(!stop)errors.push(w+"điểm đón \""+sn+"\" của "+id+" không có trong danh sách điểm đón (ghi đúng tên như trang DiemDon).");
      const roster=["OFF","OFF","OFF","OFF","OFF","OFF","OFF"];
      DAYS.forEach(([lbl,dow])=>{const ci=col(t,norm(lbl));if(ci<0){errors.push("Trang "+t.name+": thiếu cột "+lbl+".");return}roster[dow]=shiftOf(r[ci],w,lbl)});
      const prev=old[id.toLowerCase()];
      d.workers.push({id,name:name||id,team:cTVal(r,cT),stop:stop?stop.id:"",roster,overrides:tables.overrides?{}:(prev?prev.overrides||{}:{})});
    });
  }else if(tables.stops){
    d.workers.forEach(w=>{const oldStop=base.stops.find(s=>s.id===w.stop);const ns=oldStop&&stopByName[norm(oldStop.name)];
      if(ns)w.stop=ns.id;else errors.push("Công nhân "+w.id+" dùng điểm đón \""+(oldStop?oldStop.name:w.stop)+"\" nhưng điểm này không còn trong file.")});
  }
  function cTVal(r,c){return c>=0?cell(r[c]):""}

  if(tables.overrides){const t=tables.overrides,cI=col(t,"ma nv"),cD=col(t,"ngay"),cS=col(t,"ca","doi sang ca","sang ca");
    d.workers.forEach(x=>x.overrides={});
    t.body.forEach((r,i)=>{const w=where(t,i),wk=d.workers.find(x=>x.id.toLowerCase()===cell(r[cI]).toLowerCase());
      if(!wk){errors.push(w+"mã NV \""+cell(r[cI])+"\" không có trong danh sách công nhân.");return}
      const ds=dateOf(r[cD],X);if(!ds){errors.push(w+"ngày \""+cell(r[cD])+"\" không đọc được (ghi 2026-12-01 hoặc 01/12/2026).");return}
      wk.overrides[ds]=shiftOf(r[cS],w,"ca");
    });
  }
  if(tables.shifts&&!tables.workers)d.workers.forEach(wk=>wk.roster.forEach(k=>{if(k!=="OFF"&&!d.shifts[k])errors.push("Công nhân "+wk.id+" đang xếp ca "+k+" nhưng ca này không còn trong trang Ca.")}));

  return {errors:[...new Set(errors)],data:d,changes:diff(base,d),sheets:Object.values(tables).map(t=>t.name)};
}

function diff(a,b){
  const out=[];
  const J=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(i=>[i,x[i]])):x);
  const cmp=(label,x,y,key,show)=>{
    const ax=Object.fromEntries(x.map(i=>[key(i),i])),by=Object.fromEntries(y.map(i=>[key(i),i]));
    const add=Object.keys(by).filter(k=>!ax[k]),del=Object.keys(ax).filter(k=>!by[k]),chg=Object.keys(by).filter(k=>ax[k]&&J(ax[k])!==J(by[k]));
    const list=(ks,m)=>ks.slice(0,6).map(k=>show(m[k])).join(", ")+(ks.length>6?"…":"");
    if(add.length||del.length||chg.length)out.push(label+": "+[add.length?"thêm "+add.length+" ("+list(add,by)+")":"",del.length?"XOÁ "+del.length+" ("+list(del,ax)+")":"",chg.length?"sửa "+chg.length+" ("+list(chg,by)+")":""].filter(Boolean).join(", "));
  };
  cmp("Ca",Object.entries(a.shifts).map(([k,v])=>({k,...v})),Object.entries(b.shifts).map(([k,v])=>({k,...v})),x=>x.k,x=>x.k);
  cmp("Điểm đón",a.stops,b.stops,x=>norm(x.name),x=>x.name);
  cmp("Công nhân và phân ca",a.workers,b.workers,x=>x.id,x=>x.id);
  return out;
}

/* Bảng đơn giản: xuất một trang, đọc dòng từ trang đầu tiên có đủ các cột cần. */
async function exportSimple(sheetName,aoa,widths){
  const X=await loadLib(),wb=X.utils.book_new(),ws=X.utils.aoa_to_sheet(aoa);
  Object.keys(ws).forEach(k=>{if(k[0]!=="!"&&ws[k].t==="s")ws[k].z="@"});
  if(widths)ws["!cols"]=widths.map(w=>({wch:w}));
  X.utils.book_append_sheet(wb,ws,sheetName);
  return new Blob([X.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
async function readRows(file,need){
  const X=await loadLib(),buf=await file.arrayBuffer();
  const wb=/\.csv$/i.test(file.name)?X.read(new TextDecoder("utf-8").decode(buf),{type:"string",raw:true}):X.read(buf,{type:"array"});
  for(const n of wb.SheetNames){
    const rows=X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:""});
    const hi=rows.findIndex(r=>need.every(h=>r.map(norm).includes(h)));
    if(hi<0)continue;
    const head=rows[hi].map(norm);
    return {sheet:n,rows:rows.slice(hi+1).filter(r=>r.some(c=>String(c).trim()!=="")).map((r,i)=>({line:hi+2+i,get:h=>String(r[head.indexOf(h)]??"").trim()}))};
  }
  return null;
}
window.XeDonExcel={exportWorkbook,importFile,diff,exportSimple,readRows};
})();
