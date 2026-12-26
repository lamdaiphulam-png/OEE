package com.khoamantv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;

/** Màn hình cài đặt trên TV. Đã có PIN thì phải nhập đúng mới vào được. */
public class MainActivity extends Activity {
    private Controller controller;
    private boolean authorised;
    private boolean leftForSettings;
    private String firstPin;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        controller = Controller.get(this);
        TvService.start(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        leftForSettings = false;
        render();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // Rời ứng dụng thì lần sau phải nhập lại PIN, trừ khi đang đi cấp quyền
        if (!leftForSettings) authorised = false;
        firstPin = null;
    }

    private void render() {
        if (!controller.guard.hasPin()) askNewPin();
        else if (!authorised) askPin();
        else showPanel();
    }

    private void askPin() {
        showPad("Nhập mã PIN", "Để vào cài đặt Khoá Màn TV", pin -> {
            try {
                if (!controller.guard.check(pin, controller.uptime())) return "Sai mã PIN";
            } catch (PinGuard.Blocked e) {
                return e.getMessage();
            }
            authorised = true;
            showPanel();
            return "";
        });
    }

    private void askNewPin() {
        boolean again = firstPin != null;
        showPad(again ? "Nhập lại mã PIN" : "Tạo mã PIN",
                again ? "Nhập lại lần nữa để chắc chắn" : "4 đến 8 chữ số, dùng để mở khoá TV và đăng nhập trên điện thoại", pin -> {
            if (!PinGuard.valid(pin)) return "PIN phải gồm 4 đến 8 chữ số";
            if (firstPin == null) {
                firstPin = pin;
                askNewPin();
                return "";
            }
            boolean same = firstPin.equals(pin);
            firstPin = null;
            if (!same) {
                toast("Hai lần nhập không giống nhau");
                askNewPin();
                return "";
            }
            controller.guard.setPin(pin);
            authorised = true;
            showPanel();
            return "";
        });
    }

    private void showPad(String title, String hint, PinPad.Listener listener) {
        LinearLayout root = column();
        root.setGravity(Gravity.CENTER);
        root.addView(PinPad.label(this, title, 28));
        root.addView(PinPad.label(this, hint, 16));
        PinPad pad = new PinPad(this, listener);
        root.addView(pad);
        setContentView(root);
        pad.focus();
    }

    private void showPanel() {
        LinearLayout root = new LinearLayout(this);
        root.setBackgroundColor(Color.rgb(18, 32, 43));
        root.setGravity(Gravity.CENTER);
        int pad = PinPad.dp(this, 32);
        root.setPadding(pad, pad, pad, pad);

        LinearLayout left = column();
        left.setPadding(0, 0, 0, 0);
        left.setGravity(Gravity.CENTER);
        String url = Controller.address();
        left.addView(PinPad.label(this, "Mở trên điện thoại (cùng Wi-Fi)", 18));
        if (url == null) {
            left.addView(PinPad.label(this, "TV chưa kết nối mạng", 24));
        } else {
            ImageView qr = new ImageView(this);
            qr.setImageBitmap(qr(url));
            int size = PinPad.dp(this, 200);
            left.addView(qr, new LinearLayout.LayoutParams(size, size));
            left.addView(PinPad.label(this, url, 24));
        }
        root.addView(left, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

        LinearLayout right = column();
        right.setPadding(0, 0, 0, 0);
        boolean keys = controller.canNavigate();
        boolean cover = Settings.canDrawOverlays(this);
        right.addView(PinPad.label(this, "Quyền trên TV", 22));
        Button first = add(right, (keys ? "✓ " : "✗ ") + "Trợ năng: khoá chắc, điều khiển phím",
                v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        add(right, (cover ? "✓ " : "✗ ") + "Hiển thị trên ứng dụng khác (dự phòng)",
                v -> open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))));
        add(right, "Khoá thử ngay", v -> {
            if (!controller.canCover()) {
                toast("Hãy cấp ít nhất một quyền ở trên trước");
                return;
            }
            controller.engine.lock();
            controller.changed();
        });
        add(right, "Đổi mã PIN", v -> {
            firstPin = null;
            askNewPin();
        });
        TextView note = PinPad.label(this, keys || cover ? "Sẵn sàng khoá"
                : "Chưa khoá được: hãy cấp ít nhất một quyền", 16);
        note.setTextColor(Color.rgb(242, 184, 75));
        right.addView(note);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(right);
        root.addView(scroll, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        setContentView(root);
        first.requestFocus();
    }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(Color.rgb(18, 32, 43));
        return l;
    }

    private Button add(LinearLayout to, String text, View.OnClickListener click) {
        Button b = PinPad.button(this, text);
        b.setOnClickListener(click);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, PinPad.dp(this, 52));
        p.setMargins(0, PinPad.dp(this, 5), 0, PinPad.dp(this, 5));
        to.addView(b, p);
        return b;
    }

    private void open(Intent i) {
        leftForSettings = true;
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            leftForSettings = false;
            toast("TV không có trang này. Xem cách cấp quyền bằng ADB trong hướng dẫn.");
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }

    private static Bitmap qr(String text) {
        try {
            BitMatrix m = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 400, 400);
            Bitmap b = Bitmap.createBitmap(400, 400, Bitmap.Config.RGB_565);
            for (int y = 0; y < 400; y++) {
                for (int x = 0; x < 400; x++) b.setPixel(x, y, m.get(x, y) ? Color.BLACK : Color.WHITE);
            }
            return b;
        } catch (WriterException e) {
            throw new IllegalStateException(e);
        }
    }
}
