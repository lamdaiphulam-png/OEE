/* Nhập / xuất Excel cho tổ trưởng: ca, điểm đón, phân ca tổ, đổi ca, công nhân.
   Dùng SheetJS (tải khi cần từ cdnjs). Không đụng tới giao diện: app.js gọi các hàm ở đây. */
(function(){
"use strict";
const LIB="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const DAYS=[["T2",1],["T3",2],["T4",3],["T5",4],["T6",5],["T7",6],["CN",0]];
const pad=n=>String(n).padStart(2,"0");
const norm=s=>String(s??"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/đ/g,"d").replace(/\s+/g," ").trim();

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
  const sheets=[
    ["HuongDan",[
      ["HƯỚNG DẪN SỬA FILE PHÂN CA VÀ ĐIỂM ĐÓN"],[""],
      ["Trang","Nội dung","Lưu ý"],
      ["Ca","Mã ca, tên ca, giờ bắt đầu, giờ kết thúc","Giờ ghi dạng 06:00. Ca qua đêm: giờ kết thúc nhỏ hơn giờ bắt đầu."],
      ["DiemDon","Mỗi điểm đón một dòng, giờ xe đón cho từng ca","Mỗi cột là một mã ca. Bỏ trống nếu xe không đón ca đó."],
      ["PhanCa","Ca của từng tổ theo thứ trong tuần","Ghi mã ca (S1, S2...) hoặc Nghỉ."],
      ["DoiCa","Đổi ca theo ngày cho cả tổ","Ngày ghi dạng 2026-12-01 hoặc 01/12/2026."],
      ["CongNhan","Danh sách công nhân cố định","Mã tổ và mã điểm đón phải có trong trang PhanCa và DiemDon."],
      [""],["Không đổi tên cột ở dòng đầu mỗi trang. Có thể thêm hoặc xoá dòng."],
      ["Trang nào không có trong file khi nhập thì giữ nguyên dữ liệu cũ."],
      ["Không ghi số điện thoại, CCCD, địa chỉ nhà: file lịch xe được đăng công khai."]
    ],[14,46,70]],
    ["Ca",[["Mã ca","Tên ca","Bắt đầu","Kết thúc"]].concat(codes.map(k=>[k,tt.shifts[k].name,tt.shifts[k].start,tt.shifts[k].end])),[10,22,10,10]],
    ["DiemDon",[["Mã điểm","Tên điểm đón"].concat(codes)].concat(tt.stops.map(s=>[s.id,s.name].concat(codes.map(k=>s.times[k]||"")))),[10,36].concat(codes.map(()=>8))],
    ["PhanCa",[["Mã tổ","Tên tổ"].concat(DAYS.map(d=>d[0]))].concat(tt.teams.map(t=>[t.id,t.name].concat(DAYS.map(([,i])=>t.roster[i]==="OFF"?"Nghỉ":t.roster[i])))),[10,24].concat(DAYS.map(()=>7))],
    ["DoiCa",[["Mã tổ","Ngày","Ca"]].concat(...tt.teams.map(t=>Object.keys(t.overrides||{}).sort().map(ds=>[t.id,ds,t.overrides[ds]==="OFF"?"Nghỉ":t.overrides[ds]]))),[10,12,8]],
    ["CongNhan",[["Mã NV","Họ tên","Mã tổ","Mã điểm đón"]].concat(tt.workers.map(w=>[w.id,w.name,w.team,w.stop])),[12,28,10,12]]
  ];
  const wb=X.utils.book_new();
  sheets.forEach(([name,aoa,widths])=>{
    const ws=X.utils.aoa_to_sheet(aoa);
    // giữ giờ và ngày ở dạng chữ để Excel không tự đổi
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
  const m=String(v).trim().match(/^(\d{1,2})\s*[:hg.]\s*(\d{2})?/i);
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

/* find which table a sheet holds by its header row */
function kindOf(head){
  const h=head.map(norm);
  const has=x=>h.includes(x);
  if(has("ma nv"))return "workers";
  if(has("ma ca")&&(has("bat dau")||has("gio bat dau")))return "shifts";
  if(has("ma diem")||has("ma diem don"))return "stops";
  if(has("ma to")&&has("t2"))return "teams";
  if(has("ma to")&&has("ngay"))return "overrides";
  return null;
}

/* ---------- import ---------- */
async function importFile(file,base){
  const X=await loadLib();
  const buf=await file.arrayBuffer();
  const wb=/\.csv$/i.test(file.name)?X.read(new TextDecoder("utf-8").decode(buf),{type:"string",raw:true}):X.read(buf,{type:"array"});
  const errors=[],found={};
  const tables={};
  wb.SheetNames.forEach(n=>{
    const rows=X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:""});
    const hi=rows.findIndex(r=>kindOf(r));if(hi<0)return;
    const kind=kindOf(rows[hi]);
    if(tables[kind]){errors.push("Có hai trang cùng loại \""+kind+"\" ("+tables[kind].name+", "+n+"). Chỉ giữ một trang.");return}
    const head=rows[hi].map(norm);
    const body=rows.slice(hi+1).filter(r=>r.some(c=>cell(c)!==""));
    tables[kind]={name:n,head,raw:rows[hi],body,first:hi+2};
  });
  if(!Object.keys(tables).length)return {errors:["Không tìm thấy trang nào đúng mẫu. Hãy bấm \"Xuất Excel\" để lấy file mẫu, sửa trong đó rồi nhập lại."],data:null};
  const col=(t,...names)=>{for(const n of names){const i=t.head.indexOf(n);if(i>=0)return i}return -1};
  const where=(t,i)=>"Trang "+t.name+", dòng "+(t.first+i)+": ";
  const d=JSON.parse(JSON.stringify(base));

  // Ca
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
    d.shifts=shifts;found.shifts=Object.keys(shifts).length;
  }
  const codes=Object.keys(d.shifts);
  const shiftOf=(v,w,label)=>{if(isOff(v))return "OFF";const k=cell(v).toUpperCase();if(d.shifts[k])return k;errors.push(w+label+" \""+cell(v)+"\" không có trong danh sách ca ("+codes.join(", ")+").");return "OFF"};

  // Điểm đón
  if(tables.stops){const t=tables.stops,cI=col(t,"ma diem","ma diem don"),cN=col(t,"ten diem don","ten diem","ten");
    const ids=new Set();d.stops=[];
    const shiftCols=t.raw.map((h,i)=>[cell(h).toUpperCase(),i]).filter(([h])=>codes.includes(h));
    t.raw.forEach((h,i)=>{const H=cell(h).toUpperCase();if(i!==cI&&i!==cN&&H&&/^[A-Z0-9]{1,4}$/.test(H)&&!codes.includes(H))errors.push("Trang "+t.name+": cột \""+cell(h)+"\" không phải mã ca nào ("+codes.join(", ")+").")});
    t.body.forEach((r,i)=>{const id=cell(r[cI]),w=where(t,i);
      if(!id){errors.push(w+"thiếu mã điểm.");return}
      if(ids.has(id.toLowerCase())){errors.push(w+"mã điểm "+id+" bị trùng.");return}ids.add(id.toLowerCase());
      const times={};
      shiftCols.forEach(([k,ci])=>{const v=timeOf(r[ci]);if(v===null)errors.push(w+"giờ xe ca "+k+" \""+cell(r[ci])+"\" không đọc được.");else if(v)times[k]=v});
      d.stops.push({id,name:cell(r[cN])||id,times});
    });
    found.stops=d.stops.length;
  }

  // Tổ và phân ca
  if(tables.teams){const t=tables.teams,cI=col(t,"ma to"),cN=col(t,"ten to","ten");
    const ids=new Set(),old=Object.fromEntries((base.teams||[]).map(x=>[x.id,x]));d.teams=[];
    t.body.forEach((r,i)=>{const id=cell(r[cI]),w=where(t,i);
      if(!id){errors.push(w+"thiếu mã tổ.");return}
      if(ids.has(id.toLowerCase())){errors.push(w+"mã tổ "+id+" bị trùng.");return}ids.add(id.toLowerCase());
      const roster=["OFF","OFF","OFF","OFF","OFF","OFF","OFF"];
      DAYS.forEach(([lbl,dow])=>{const ci=col(t,norm(lbl));if(ci<0){errors.push("Trang "+t.name+": thiếu cột "+lbl+".");return}roster[dow]=shiftOf(r[ci],w,lbl)});
      d.teams.push({id,name:cell(r[cN])||id,roster,overrides:tables.overrides?{}:((old[id]||{}).overrides||{})});
    });
    found.teams=d.teams.length;
  }

  // Đổi ca theo ngày
  if(tables.overrides){const t=tables.overrides,cI=col(t,"ma to"),cD=col(t,"ngay"),cS=col(t,"ca","doi sang ca","sang ca");
    d.teams.forEach(x=>x.overrides={});let n=0;
    t.body.forEach((r,i)=>{const w=where(t,i),team=d.teams.find(x=>x.id.toLowerCase()===cell(r[cI]).toLowerCase());
      if(!team){errors.push(w+"mã tổ \""+cell(r[cI])+"\" không có trong danh sách tổ.");return}
      const ds=dateOf(r[cD],X);if(!ds){errors.push(w+"ngày \""+cell(r[cD])+"\" không đọc được (ghi 2026-12-01 hoặc 01/12/2026).");return}
      team.overrides[ds]=shiftOf(r[cS],w,"ca");n++;
    });
    found.overrides=n;
  }

  // Công nhân
  if(tables.workers){const t=tables.workers,cI=col(t,"ma nv"),cN=col(t,"ho ten","ten"),cT=col(t,"ma to","to"),cS=col(t,"ma diem don","ma diem","diem don");
    const ids=new Set();d.workers=[];
    t.body.forEach((r,i)=>{const id=cell(r[cI]),w=where(t,i);
      if(!id){errors.push(w+"thiếu mã NV.");return}
      if(ids.has(id.toLowerCase())){errors.push(w+"mã NV "+id+" bị trùng.");return}ids.add(id.toLowerCase());
      const name=cell(r[cN]);if(!name)errors.push(w+"thiếu họ tên của "+id+".");
      const team=d.teams.find(x=>x.id.toLowerCase()===cell(r[cT]).toLowerCase());
      if(!team)errors.push(w+"mã tổ \""+cell(r[cT])+"\" của "+id+" không có trong danh sách tổ.");
      const stop=d.stops.find(x=>x.id.toLowerCase()===cell(r[cS]).toLowerCase());
      if(!stop)errors.push(w+"mã điểm đón \""+cell(r[cS])+"\" của "+id+" không có trong danh sách điểm đón.");
      d.workers.push({id,name:name||id,team:team?team.id:cell(r[cT]),stop:stop?stop.id:cell(r[cS])});
    });
    found.workers=d.workers.length;
  }else{
    // không nhập danh sách công nhân: vẫn kiểm tra danh sách cũ còn khớp tổ và điểm đón mới
    d.workers.forEach(w=>{
      if(!d.teams.some(t=>t.id===w.team))errors.push("Công nhân "+w.id+" thuộc tổ \""+w.team+"\" nhưng tổ này không còn trong file.");
      if(!d.stops.some(s=>s.id===w.stop))errors.push("Công nhân "+w.id+" dùng điểm đón \""+w.stop+"\" nhưng điểm này không còn trong file.");
    });
  }
  // tổ cũ vẫn dùng ca đã bị xoá
  if(tables.shifts&&!tables.teams)d.teams.forEach(t=>t.roster.forEach((k,i)=>{if(k!=="OFF"&&!d.shifts[k])errors.push("Tổ "+t.id+" đang xếp ca "+k+" nhưng ca này không còn trong trang Ca.")}));

  return {errors:[...new Set(errors)],data:d,found,changes:diff(base,d),sheets:Object.values(tables).map(t=>t.name)};
}

function diff(a,b){
  const out=[];
  const cmp=(label,x,y,key,same)=>{
    const ax=Object.fromEntries(x.map(i=>[key(i),i])),by=Object.fromEntries(y.map(i=>[key(i),i]));
    const add=Object.keys(by).filter(k=>!ax[k]),del=Object.keys(ax).filter(k=>!by[k]),chg=Object.keys(by).filter(k=>ax[k]&&!same(ax[k],by[k]));
    if(add.length||del.length||chg.length)out.push(label+": "+[add.length?"thêm "+add.length+" ("+add.slice(0,6).join(", ")+(add.length>6?"…":"")+")":"",del.length?"xoá "+del.length+" ("+del.slice(0,6).join(", ")+(del.length>6?"…":"")+")":"",chg.length?"sửa "+chg.length+" ("+chg.slice(0,6).join(", ")+(chg.length>6?"…":"")+")":""].filter(Boolean).join(", "));
  };
  const J=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(i=>[i,x[i]])):x);
  cmp("Ca",Object.entries(a.shifts).map(([k,v])=>({k,...v})),Object.entries(b.shifts).map(([k,v])=>({k,...v})),x=>x.k,(p,q)=>J(p)===J(q));
  cmp("Điểm đón",a.stops,b.stops,x=>x.id,(p,q)=>J(p)===J(q));
  cmp("Tổ / phân ca",a.teams,b.teams,x=>x.id,(p,q)=>J(p)===J(q));
  cmp("Công nhân",a.workers,b.workers,x=>x.id,(p,q)=>J(p)===J(q));
  return out;
}

window.XeDonExcel={exportWorkbook,importFile};
})();
