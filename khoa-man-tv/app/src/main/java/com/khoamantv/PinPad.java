package com.khoamantv;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Bàn phím số bấm được bằng remote (mũi tên + OK) hoặc phím số. */
final class PinPad extends LinearLayout {
    interface Listener {
        /** Trả về lời nhắn hiện dưới ô PIN. */
        String onPin(String pin);
    }

    private static final String[] KEYS = {"1", "2", "3", "4", "5", "6", "7", "8", "9", "Xoá", "0", "OK"};

    private final Listener listener;
    private final TextView dots;
    private final TextView note;
    private final StringBuilder pin = new StringBuilder();
    private View first;

    PinPad(Context c, Listener listener) {
        super(c);
        this.listener = listener;
        setOrientation(VERTICAL);
        setGravity(Gravity.CENTER_HORIZONTAL);
        dots = label(c, "", 30);
        note = label(c, "", 16);
        note.setTextColor(Color.rgb(242, 184, 75));
        addView(dots);
        GridLayout grid = new GridLayout(c);
        grid.setColumnCount(3);
        for (String k : KEYS) {
            Button b = button(c, k);
            b.setOnClickListener(v -> press(k));
            GridLayout.LayoutParams p = new GridLayout.LayoutParams();
            p.width = dp(c, 84);
            p.height = dp(c, 48);
            p.setMargins(dp(c, 4), dp(c, 4), dp(c, 4), dp(c, 4));
            grid.addView(b, p);
            if (first == null) first = b;
        }
        addView(grid, new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT));
        addView(note);
        draw();
    }

    void focus() {
        first.requestFocus();
    }

    private void press(String k) {
        if (k.equals("Xoá")) {
            if (pin.length() > 0) pin.setLength(pin.length() - 1);
        } else if (k.equals("OK")) {
            String entered = pin.toString();
            pin.setLength(0);
            note.setText(listener.onPin(entered));
        } else if (pin.length() < 8) {
            pin.append(k);
            note.setText("");
        }
        draw();
    }

    private void draw() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < Math.max(4, pin.length()); i++) b.append(i < pin.length() ? "● " : "○ ");
        dots.setText(b.toString().trim());
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        String k = null;
        if (code >= KeyEvent.KEYCODE_0 && code <= KeyEvent.KEYCODE_9) k = "" + (code - KeyEvent.KEYCODE_0);
        else if (code >= KeyEvent.KEYCODE_NUMPAD_0 && code <= KeyEvent.KEYCODE_NUMPAD_9) k = "" + (code - KeyEvent.KEYCODE_NUMPAD_0);
        else if (code == KeyEvent.KEYCODE_DEL) k = "Xoá";
        if (k == null) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) press(k);
        return true;
    }

    // ---- Kiểu dáng dùng chung với các màn hình khác ----

    static int dp(Context c, int v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    static TextView label(Context c, String text, int sp) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(c, 4), 0, dp(c, 4));
        return t;
    }

    static Button button(Context c, String text) {
        Button b = new Button(c);
        b.setText(text);
        b.setTextSize(18);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setStateListAnimator(null);
        b.setPadding(dp(c, 12), 0, dp(c, 12), 0);
        StateListDrawable bg = new StateListDrawable();
        bg.addState(new int[]{android.R.attr.state_focused}, box(c, Color.rgb(38, 110, 160), Color.WHITE));
        bg.addState(new int[]{}, box(c, Color.rgb(34, 54, 70), Color.TRANSPARENT));
        b.setBackground(bg);
        return b;
    }

    private static GradientDrawable box(Context c, int fill, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(c, 8));
        d.setStroke(dp(c, 3), stroke);
        return d;
    }
}
