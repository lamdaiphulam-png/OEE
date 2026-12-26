package com.khoamantv;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Calendar;

public class LockEngineTest {
    private final LockEngine e = new LockEngine();

    /** Ngày 4/1/2027 là Thứ Hai. */
    private static long t(int day, int hour, int minute) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(2027, Calendar.JANUARY, day, hour, minute);
        return c.getTimeInMillis();
    }

    private boolean locked(long now) {
        return e.snapshot(now).locked;
    }

    @Test
    public void lockAndUnlock() {
        assertFalse(locked(t(4, 10, 0)));
        e.lock();
        assertTrue(locked(t(4, 10, 0)));
        e.unlock(t(4, 10, 1), 0);
        assertFalse(locked(t(9, 10, 0)));
    }

    @Test
    public void timerLocksAndStaysLocked() {
        e.timer(t(4, 10, 0), 30);
        assertFalse(locked(t(4, 10, 29)));
        assertEquals(t(4, 10, 30), e.snapshot(t(4, 10, 29)).nextLock);
        assertTrue(locked(t(4, 10, 30)));
        assertTrue(locked(t(5, 10, 0)));
    }

    @Test
    public void overnightWindowBelongsToStartDay() {
        e.schedule(true, 21 * 60, 6 * 60, 1); // chỉ Thứ Hai
        assertFalse(locked(t(4, 5, 0)));      // sáng Thứ Hai thuộc đêm Chủ Nhật
        assertFalse(locked(t(4, 20, 59)));
        assertTrue(locked(t(4, 21, 0)));
        assertTrue(locked(t(5, 5, 59)));
        assertFalse(locked(t(5, 6, 0)));
        assertFalse(locked(t(5, 22, 0)));
        assertEquals(t(11, 21, 0), e.snapshot(t(5, 6, 0)).nextLock);
    }

    @Test
    public void daytimeWindow() {
        e.schedule(true, 8 * 60, 11 * 60, 127);
        assertTrue(locked(t(4, 8, 0)));
        assertFalse(locked(t(4, 11, 0)));
    }

    @Test
    public void unlockInsideWindowLastsUntilWindowEnds() {
        e.schedule(true, 21 * 60, 6 * 60, 127);
        e.unlock(t(4, 22, 0), 0);
        assertFalse(locked(t(5, 3, 0)));
        assertTrue(locked(t(5, 21, 0)));
    }

    @Test
    public void extraMinutesInsideWindow() {
        e.schedule(true, 21 * 60, 6 * 60, 127);
        e.unlock(t(4, 22, 0), 15);
        assertFalse(locked(t(4, 22, 14)));
        assertTrue(locked(t(4, 22, 15)));
    }

    @Test
    public void survivesRestart() {
        e.message("Đi ngủ & đánh răng = ngoan");
        e.schedule(true, 1260, 360, 31);
        e.lock();
        LockEngine f = new LockEngine();
        f.load(e.save());
        assertEquals(e.save(), f.save());
        assertTrue(f.snapshot(t(4, 10, 0)).locked);
    }

    @Test
    public void rejectsBadInput() {
        assertThrows(IllegalArgumentException.class, () -> e.timer(0, -1));
        assertThrows(IllegalArgumentException.class, () -> e.unlock(0, 1441));
        assertThrows(IllegalArgumentException.class, () -> e.schedule(true, 60, 60, 127));
        assertThrows(IllegalArgumentException.class, () -> e.schedule(true, 60, 90, 0));
    }
}
