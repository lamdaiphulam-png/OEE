// Kiểm thử công cụ Nhân Sự Bảo Trì: chạy `node hr/tests/e2e.js` (cần Playwright + Chromium).
const { chromium } = require("playwright");
const path = require("path");
const assert = require("assert");
const URL = "file://" + path.resolve(__dirname, "..", "index.html");
const shots = process.env.SHOTS; // thư mục lưu ảnh chụp (tùy chọn)

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(URL);

  // ---- 1. Hàm tính KPI (thuần) ----
  const r = await page.evaluate(() => {
    const { kpi, rank, certState } = window.NhanSuBaoTri;
    const T = [
      { assigneeId: "a", due: "2026-11-05", status: "done", doneDate: "2026-11-05", estHours: 2, actHours: 3, estDowntime: 30, actDowntime: 45 },
      { assigneeId: "a", due: "2026-11-10", status: "done", doneDate: "2026-11-12", estHours: 2, actHours: 2, estDowntime: 0, actDowntime: 0, rework: true },
      { assigneeId: "a", due: "2026-11-20", status: "todo" },              // quá hạn (today = 25/11)
      { assigneeId: "a", due: "2026-11-28", status: "todo" },              // chưa đến hạn, không tính
      { assigneeId: "b", due: "2026-11-05", status: "done", doneDate: "2026-11-01", estHours: 1, actHours: 1 },
    ];
    return { k: kpi(T, "a", "2026-11", "2026-11-25"), empty: kpi(T, "z", "2026-11", "2026-11-25"),
      ranks: [4.6, 3.5, 2.5, 2.4, null].map(v => rank(v)[0]),
      cert: [certState({ expires: "2026-11-20" }, "2026-11-25")[1], certState({ expires: "2026-12-10" }, "2026-11-25")[1], certState({ expires: "2027-06-01" }, "2026-11-25")[1], certState({}, "2026-11-25")[1]] };
  });
  assert.deepStrictEqual([r.k.assigned, r.k.evaluable, r.k.onTime], [4, 3, 1]);
  assert.strictEqual(Math.round(r.k.onTimeRate * 1000), 333);
  assert.strictEqual(r.k.hoursRatio, 5 / 4);
  assert.deepStrictEqual([r.k.dtEst, r.k.dtAct, r.k.rework, r.k.reworkRate], [30, 45, 1, 0.5]);
  assert.strictEqual(r.empty.onTimeRate, null);
  assert.deepStrictEqual(r.ranks, ["Xuất sắc", "Tốt", "Đạt", "Cần cải thiện", "–"]);
  assert.deepStrictEqual(r.cert, ["b", "w", "g", "n"]);
  console.log("✓ KPI, xếp loại, hạn chứng chỉ");

  // ---- 2. Luồng sử dụng ----
  const dlgSave = () => page.click("dialog button[type=submit]");
  await page.click("text=+ Thêm nhân sự đầu tiên");
  await page.fill("#f_name", "Nguyễn Văn Test"); await page.fill("#f_code", "BT01"); await dlgSave();
  await page.click("text=+ Thêm nhân sự");
  await page.fill("#f_name", "Trần Thị Mentor"); await page.selectOption("#f_role", "Trưởng ca"); await dlgSave();
  assert.strictEqual(await page.locator("tbody tr").count(), 2);

  // Giao việc rồi đóng việc trễ hạn
  await page.click("[data-tab=viec]"); await page.click("text=+ Giao việc");
  await page.fill("#f_title", "Thay bạc đạn bơm");
  await page.selectOption("#f_assigneeId", { label: "Nguyễn Văn Test" });
  await page.fill("#f_due", "2026-01-05"); await page.fill("#f_estHours", "2"); await page.fill("#f_estDowntime", "30");
  await dlgSave();
  assert.ok(await page.isVisible("text=Quá hạn"));
  await page.click("text=Đóng việc");
  await page.fill("#f_doneDate", "2026-01-07"); await page.fill("#f_actHours", "3"); await page.fill("#f_actDowntime", "50");
  await dlgSave();
  await page.selectOption("#fTaskStatus", "all");
  assert.ok(await page.isVisible("text=Xong trễ"));
  await page.click("text=Đánh dấu làm lại"); await dlgSave();
  assert.ok(await page.isVisible("tbody >> text=Làm lại"));

  // Hiệu suất tháng 01/2026
  await page.click("[data-tab=hieusuat]"); await page.fill("#fPerfMonth", "2026-01"); await page.dispatchEvent("#fPerfMonth", "change");
  const row = await page.locator("tbody tr", { hasText: "Nguyễn Văn Test" }).innerText();
  assert.ok(row.includes("0%") && row.includes("150%") && row.includes("50′") && row.includes("100%"), row);
  console.log("✓ Giao việc → đóng việc → KPI tháng");

  // Đánh giá tháng 01/2026 + mục tiêu
  await page.click("[data-tab=danhgia]"); await page.fill("#fEvalMonth", "2026-01"); await page.dispatchEvent("#fEvalMonth", "change");
  await page.locator("tbody tr", { hasText: "Nguyễn Văn Test" }).locator("text=Chấm điểm").click();
  await dlgSave();                                                     // thiếu điểm → không lưu
  assert.ok(await page.isVisible("dialog[open]"));
  const groups = page.locator("dialog .scale");
  for (let i = 0; i < await groups.count(); i++) await groups.nth(i).locator("label").nth(i % 2 ? 3 : 4).click(); // 5,4,5,4,5,4 → 4.5
  await page.fill("#f_newGoals", "Tự cài đặt được biến tần\nĐạt chứng chỉ an toàn điện");
  await dlgSave();
  const ev = await page.locator("tbody tr", { hasText: "Nguyễn Văn Test" }).innerText();
  assert.ok(ev.includes("4.50") && ev.includes("Xuất sắc"), ev);
  await page.click("[data-tab=muctieu]");
  assert.strictEqual(await page.locator(".card", { hasText: "từ đánh giá T1/2026" }).count(), 2);
  console.log("✓ Đánh giá tháng + tạo mục tiêu");

  // Kỹ năng + đào tạo nâng mức
  await page.click("[data-tab=kynang]");
  const firstSkill = page.locator("tbody tr", { hasText: "Trần Thị Mentor" }).locator("select").first();
  await firstSkill.selectOption("4");
  assert.ok(await page.isVisible("text=Thiếu người làm độc lập"));
  await page.click("[data-tab=daotao]"); await page.click("text=+ Thêm đào tạo");
  await page.selectOption("#f_memberId", { label: "Nguyễn Văn Test" });
  await page.fill("#f_title", "Kèm cặp bảo trì bơm");
  await page.selectOption("#f_mentorId", { label: "Trần Thị Mentor" });
  await page.selectOption("#f_skillId", { index: 1 });
  await page.selectOption("#f_status", "done"); await dlgSave();
  await page.click("[data-tab=kynang]");
  const lv = await page.locator("tbody tr", { hasText: "Nguyễn Văn Test" }).locator("select").first().inputValue();
  assert.strictEqual(lv, "3");
  console.log("✓ Ma trận kỹ năng + đào tạo nâng mức");

  // Chứng chỉ sắp hết hạn → thanh tóm tắt
  await page.click("[data-tab=daotao]"); await page.click("text=+ Thêm chứng chỉ");
  await page.fill("#f_name", "An toàn điện");
  const soon = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await page.fill("#f_expires", soon); await dlgSave();
  assert.strictEqual(await page.textContent("#sCert"), "1");
  console.log("✓ Cảnh báo chứng chỉ");

  if (shots) {
    for (const t of ["hieusuat", "danhgia", "kynang"]) { await page.click(`[data-tab=${t}]`); await page.screenshot({ path: `${shots}/hr-${t}.png` }); }
  }

  // Dữ liệu còn sau khi tải lại trang
  await page.reload();
  await page.click("[data-tab=nhansu]");
  assert.strictEqual(await page.locator("tbody tr").count(), 2);
  console.log("✓ Dữ liệu được lưu lại sau khi tải lại trang");

  assert.deepStrictEqual(errors, []);
  await browser.close();
  console.log("Tất cả kiểm thử đều đạt.");
})().catch(e => { console.error(e); process.exit(1); });
