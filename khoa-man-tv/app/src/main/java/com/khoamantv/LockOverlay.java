package com.khoamantv;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;

/** Màn hình khoá phủ lên mọi ứng dụng. Chỉ gọi trên luồng chính. */
final class LockOverlay {
    private final Controller controller;
    private WindowManager wm;
    private Context owner;
    private LinearLayout view;
    private TextView message;

    LockOverlay(Controller controller) {
        this.controller = controller;
    }

    /** accessibility: cửa sổ của dịch vụ trợ năng, trang cài đặt hệ thống không giấu được. */
    @SuppressWarnings("deprecation")
    void show(Context c, boolean accessibility, String text) {
        if (view != null && owner != c) hide();
        if (view == null) {
            build(c);
            int type = accessibility ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                    : Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_SYSTEM_ERROR;
            WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                            | WindowManager.LayoutParams.FLAG_FULLSCREEN,
                    PixelFormat.OPAQUE);
            p.setTitle("Khoá Màn TV");
            WindowManager manager = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
            try {
                manager.addView(view, p);
            } catch (RuntimeException e) {
                // Quyền vừa bị thu hồi; vòng lặp sau sẽ thử lại
                Log.w("KhoaManTV", "Không che được màn hình", e);
                view = null;
                return;
            }
            wm = manager;
            owner = c;
        }
        String shown = text.isEmpty() ? "Hết giờ xem TV rồi" : text;
        if (!shown.contentEquals(message.getText())) message.setText(shown);
    }

    void hide() {
        if (view == null) return;
        try {
            wm.removeViewImmediate(view);
        } catch (RuntimeException e) {
            Log.w("KhoaManTV", "Màn hình khoá đã được hệ thống gỡ", e);
        }
        view = null;
        owner = null;
    }

    private void build(Context c) {
        view = new LinearLayout(c) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent e) {
                return e.getKeyCode() == KeyEvent.KEYCODE_BACK || super.dispatchKeyEvent(e);
            }
        };
        view.setGravity(Gravity.CENTER);
        view.setBackgroundColor(Color.rgb(18, 32, 43));
        int pad = PinPad.dp(c, 40);
        view.setPadding(pad, pad, pad, pad);

        LinearLayout left = new LinearLayout(c);
        left.setOrientation(LinearLayout.VERTICAL);
        left.setGravity(Gravity.CENTER);
        TextClock clock = new TextClock(c);
        clock.setFormat12Hour("HH:mm");
        clock.setFormat24Hour("HH:mm");
        clock.setTextSize(72);
        clock.setTextColor(Color.rgb(242, 184, 75));
        left.addView(clock);
        message = PinPad.label(c, "", 30);
        left.addView(message);
        left.addView(PinPad.label(c, "TV đang khoá. Phụ huynh nhập PIN để mở.", 16));
        view.addView(left, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

        PinPad pinPad = new PinPad(c, pin -> {
            try {
                if (!controller.guard.check(pin, controller.uptime())) return "Sai mã PIN";
            } catch (PinGuard.Blocked e) {
                return e.getMessage();
            }
            controller.engine.unlock(controller.now(), 0);
            controller.changed();
            return "";
        });
        view.addView(pinPad, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        pinPad.focus();
    }
}
