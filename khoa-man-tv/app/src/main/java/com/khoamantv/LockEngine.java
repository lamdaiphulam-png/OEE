package com.khoamantv;

import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Quyết định lúc nào TV bị khoá. Không phụ thuộc Android để kiểm thử được trên máy tính.
 * Ba nguồn khoá: bấm khoá tay, hẹn giờ (hết giờ thì thành khoá tay), và khung giờ cấm hằng ngày.
 */
final class LockEngine {
    static final int MAX_MINUTES = 24 * 60;
    static final int MAX_MESSAGE = 120;

    private boolean manual;
    private long lockAt;          // 0 = không hẹn giờ
    private long overrideUntil;   // được mở tạm trong khung giờ cấm tới thời điểm này
    private boolean scheduleOn;
    private int start = 21 * 60;  // phút trong ngày
    private int end = 6 * 60;     // nhỏ hơn hoặc bằng start nghĩa là sang ngày hôm sau
    private int days = 127;       // bit 0 = Thứ Hai ... bit 6 = Chủ Nhật, tính theo ngày bắt đầu
    private String message = "";

    static final class Snapshot {
        boolean locked, manual, scheduleOn;
        long lockAt, nextLock;
        int start, end, days;
        String message;
    }

    synchronized void lock() {
        manual = true;
        lockAt = 0;
        overrideUntil = 0;
    }

    /** Mở khoá. minutes > 0: chỉ cho xem chừng ấy phút rồi khoá lại. */
    synchronized void unlock(long now, int minutes) {
        checkMinutes(minutes);
        manual = false;
        overrideUntil = activeWindowEnd(now);
        lockAt = minutes > 0 ? now + minutes * 60_000L : 0;
    }

    /** Đặt giờ khoá sau minutes phút; 0 để huỷ. Không mở khoá TV đang khoá. */
    synchronized void timer(long now, int minutes) {
        checkMinutes(minutes);
        lockAt = minutes > 0 ? now + minutes * 60_000L : 0;
    }

    synchronized void schedule(boolean on, int start, int end, int days) {
        if (start < 0 || start >= 1440 || end < 0 || end >= 1440 || start == end) {
            throw new IllegalArgumentException("Giờ bắt đầu và kết thúc không hợp lệ");
        }
        if (days < 0 || days > 127 || (on && days == 0)) {
            throw new IllegalArgumentException("Hãy chọn ít nhất một ngày");
        }
        this.scheduleOn = on;
        this.start = start;
        this.end = end;
        this.days = days;
        this.overrideUntil = 0;
    }

    synchronized void message(String text) {
        String t = text == null ? "" : text.trim();
        message = t.length() > MAX_MESSAGE ? t.substring(0, MAX_MESSAGE) : t;
    }

    synchronized Snapshot snapshot(long now) {
        if (lockAt > 0 && now >= lockAt) {
            manual = true;
            lockAt = 0;
        }
        Snapshot s = new Snapshot();
        s.manual = manual;
        s.locked = manual || (activeWindowEnd(now) > 0 && now >= overrideUntil);
        s.lockAt = lockAt;
        s.nextLock = s.locked ? 0 : nextLock(now);
        s.scheduleOn = scheduleOn;
        s.start = start;
        s.end = end;
        s.days = days;
        s.message = message;
        return s;
    }

    synchronized String save() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("manual", manual ? "1" : "0");
        m.put("lockAt", String.valueOf(lockAt));
        m.put("override", String.valueOf(overrideUntil));
        m.put("on", scheduleOn ? "1" : "0");
        m.put("start", String.valueOf(start));
        m.put("end", String.valueOf(end));
        m.put("days", String.valueOf(days));
        m.put("message", message);
        return Form.write(m);
    }

    synchronized void load(String saved) {
        Map<String, String> m = Form.parse(saved);
        if (m.isEmpty()) return;
        manual = "1".equals(m.get("manual"));
        lockAt = Form.num(m, "lockAt", 0);
        overrideUntil = Form.num(m, "override", 0);
        scheduleOn = "1".equals(m.get("on"));
        start = (int) Form.num(m, "start", start);
        end = (int) Form.num(m, "end", end);
        days = (int) Form.num(m, "days", days);
        message(m.get("message"));
    }

    private static void checkMinutes(int minutes) {
        if (minutes < 0 || minutes > MAX_MINUTES) {
            throw new IllegalArgumentException("Số phút phải từ 0 đến " + MAX_MINUTES);
        }
    }

    /** Thời điểm kết thúc khung giờ cấm đang diễn ra; 0 nếu không ở trong khung nào. */
    private long activeWindowEnd(long now) {
        if (!scheduleOn) return 0;
        for (int offset = -1; offset <= 0; offset++) {
            if (!dayEnabled(now, offset)) continue;
            long to = at(now, end > start ? offset : offset + 1, end);
            if (now >= at(now, offset, start) && now < to) return to;
        }
        return 0;
    }

    private long nextLock(long now) {
        long next = lockAt;
        for (int offset = 0; scheduleOn && offset <= 7; offset++) {
            long from = at(now, offset, start);
            if (from <= now || !dayEnabled(now, offset)) continue;
            if (next == 0 || from < next) next = from;
            break;
        }
        return next;
    }

    private boolean dayEnabled(long now, int offset) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(now);
        c.add(Calendar.DAY_OF_MONTH, offset);
        int mondayFirst = (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
        return (days >> mondayFirst & 1) == 1;
    }

    private static long at(long now, int dayOffset, int minuteOfDay) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(now);
        c.add(Calendar.DAY_OF_MONTH, dayOffset);
        c.set(Calendar.HOUR_OF_DAY, minuteOfDay / 60);
        c.set(Calendar.MINUTE, minuteOfDay % 60);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }
}
