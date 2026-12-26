package com.khoamantv;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

/** Dịch vụ trợ năng: chặn phím remote lúc khoá, và bấm phím thay điện thoại. */
public class KeyService extends AccessibilityService {
    @Override
    protected void onServiceConnected() {
        Controller c = Controller.get(this);
        c.setKeys(this);
        c.start();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        Controller.get(this).setKeys(null);
        return super.onUnbind(intent);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Không theo dõi nội dung màn hình
    }

    @Override
    public void onInterrupt() {
    }

    /** Lúc khoá chỉ cho qua các phím cần để nhập PIN và nút nguồn; Home, YouTube, Netflix... bị chặn. */
    @Override
    protected boolean onKeyEvent(KeyEvent e) {
        return Controller.get(this).isLocked() && !allowedWhenLocked(e.getKeyCode());
    }

    private static boolean allowedWhenLocked(int code) {
        if (code >= KeyEvent.KEYCODE_0 && code <= KeyEvent.KEYCODE_9) return true;
        if (code >= KeyEvent.KEYCODE_NUMPAD_0 && code <= KeyEvent.KEYCODE_NUMPAD_9) return true;
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_DEL:
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_POWER:
            case KeyEvent.KEYCODE_SLEEP:
            case KeyEvent.KEYCODE_WAKEUP:
                return true;
            default:
                return false;
        }
    }

    void press(String name) {
        switch (name) {
            case "home":
                global(GLOBAL_ACTION_HOME);
                return;
            case "back":
                global(GLOBAL_ACTION_BACK);
                return;
            case "sleep":
                if (Build.VERSION.SDK_INT < 28) throw new IllegalStateException("TV cần Android 9 trở lên để tắt màn hình");
                global(GLOBAL_ACTION_LOCK_SCREEN);
                return;
            case "up":
                move(View.FOCUS_UP, 16);
                return;
            case "down":
                move(View.FOCUS_DOWN, 17);
                return;
            case "left":
                move(View.FOCUS_LEFT, 18);
                return;
            case "right":
                move(View.FOCUS_RIGHT, 19);
                return;
            case "ok":
                if (Build.VERSION.SDK_INT >= 33) global(20);
                else act(focused(), AccessibilityNodeInfo.ACTION_CLICK);
                return;
            default:
                throw new IllegalArgumentException("Không có phím này");
        }
    }

    /** Android 13 trở lên bấm phím mũi tên thật; bản cũ chuyển tiêu điểm trong cây giao diện. */
    private void move(int direction, int globalAction) {
        if (Build.VERSION.SDK_INT >= 33) {
            global(globalAction);
            return;
        }
        act(focused().focusSearch(direction), AccessibilityNodeInfo.ACTION_FOCUS);
    }

    void type(String text) {
        AccessibilityNodeInfo n = focused();
        if (!n.isEditable()) throw new IllegalStateException("Hãy chọn một ô nhập chữ trên TV trước");
        Bundle b = new Bundle();
        b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        if (!n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)) refuse();
    }

    private AccessibilityNodeInfo focused() {
        AccessibilityNodeInfo n = findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (n == null) refuse();
        return n;
    }

    private void act(AccessibilityNodeInfo n, int action) {
        if (n == null || !n.performAction(action)) refuse();
    }

    private void global(int action) {
        if (!performGlobalAction(action)) refuse();
    }

    private static void refuse() {
        throw new IllegalStateException("Ứng dụng đang mở trên TV không nhận phím này");
    }
}
