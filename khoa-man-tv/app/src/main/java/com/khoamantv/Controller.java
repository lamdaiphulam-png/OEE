package com.khoamantv;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.KeyEvent;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Nối bộ quyết định khoá với Android: máy chủ, màn hình khoá, âm thanh, ứng dụng. Dùng chung một bản. */
final class Controller implements Api.Tv {
    static final int PORT = 8765;
    private static final String TAG = "KhoaManTV";
    private static Controller instance;

    private final Context app;
    private final SharedPreferences prefs;
    private final AudioManager audio;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LockOverlay overlay;
    final LockEngine engine = new LockEngine();
    final PinGuard guard;

    private HttpServer server;
    private volatile KeyService keys;
    private boolean running;
    private long lastLeft;
    private long lastServerTry;

    static synchronized Controller get(Context c) {
        if (instance == null) instance = new Controller(c.getApplicationContext());
        return instance;
    }

    private Controller(Context app) {
        this.app = app;
        prefs = app.getSharedPreferences("tv", Context.MODE_PRIVATE);
        audio = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
        guard = new PinGuard(new PinGuard.Store() {
            @Override
            public String get(String key) {
                return prefs.getString(key, "");
            }

            @Override
            public void put(String key, String value) {
                prefs.edit().putString(key, value).commit();
            }
        });
        engine.load(prefs.getString("engine", ""));
        overlay = new LockOverlay(this);
    }

    /** Gọi trên luồng chính, gọi lại nhiều lần cũng được. */
    void start() {
        if (running) return;
        running = true;
        tick();
    }

    void setKeys(KeyService service) {
        keys = service;
        if (running) apply();
    }

    boolean serverUp() {
        return server != null;
    }

    private void tick() {
        // Mở lại máy chủ nếu trước đó cổng bị bận
        if (server == null && (lastServerTry == 0 || uptime() - lastServerTry > 10_000)) {
            lastServerTry = uptime();
            try {
                server = new HttpServer(PORT, new Api(engine, guard, this));
            } catch (IOException e) {
                Log.w(TAG, "Không mở được cổng " + PORT, e);
            }
        }
        apply();
        main.postDelayed(this::tick, 1000);
    }

    private void apply() {
        LockEngine.Snapshot s = engine.snapshot(now());
        save();
        // Chưa có PIN thì không khoá, nếu không sẽ không ai mở được
        if (s.locked && guard.hasPin()) {
            silence();
            KeyService k = keys;
            if (k != null || Settings.canDrawOverlays(app)) overlay.show(k != null ? k : app, k != null, s.message);
            else overlay.hide();
        } else {
            overlay.hide();
            restoreSound();
            warn(s.nextLock);
        }
    }

    boolean isLocked() {
        return engine.snapshot(now()).locked && guard.hasPin();
    }

    private void save() {
        String state = engine.save();
        if (!state.equals(prefs.getString("engine", ""))) prefs.edit().putString("engine", state).commit();
    }

    private void silence() {
        if (!prefs.getBoolean("silenced", false)) {
            prefs.edit().putBoolean("silenced", true).putBoolean("wasMuted", muted()).apply();
            audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        if (audio.isMusicActive()) media(KeyEvent.KEYCODE_MEDIA_PAUSE);
        if (!muted()) mute(true);
    }

    private void restoreSound() {
        if (!prefs.getBoolean("silenced", false)) return;
        if (!prefs.getBoolean("wasMuted", false)) mute(false);
        audio.abandonAudioFocus(null);
        prefs.edit().remove("silenced").remove("wasMuted").apply();
    }

    private void mute(boolean on) {
        try {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC,
                    on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
        } catch (SecurityException e) {
            Log.w(TAG, "TV không cho chỉnh âm lượng", e);
        }
    }

    /** Báo trước khi khoá 5 phút và 1 phút. */
    private void warn(long nextLock) {
        long left = nextLock == 0 ? 0 : (nextLock - now()) / 1000;
        for (int minutes : new int[]{5, 1}) {
            if (left > 0 && lastLeft > minutes * 60L && left <= minutes * 60L) {
                Toast.makeText(app, "TV sẽ khoá sau " + minutes + " phút", Toast.LENGTH_LONG).show();
            }
        }
        lastLeft = left;
    }

    /** Địa chỉ để mở trên điện thoại, null nếu TV chưa vào mạng. */
    static String address() {
        String found = null;
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String url = "http://" + a.getHostAddress() + ":" + PORT;
                    if (n.getName().startsWith("wlan") || n.getName().startsWith("eth")) return url;
                    found = url;
                }
            }
        } catch (SocketException e) {
            Log.w(TAG, "Không đọc được địa chỉ mạng", e);
        }
        return found;
    }

    // ---- Api.Tv: gọi từ luồng của máy chủ ----

    @Override
    public String page() {
        try (InputStream in = app.getAssets().open("remote.html")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n = in.read(buf); n > 0; n = in.read(buf)) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public long now() {
        return System.currentTimeMillis();
    }

    @Override
    public long uptime() {
        return SystemClock.elapsedRealtime();
    }

    @Override
    public boolean canCover() {
        return keys != null || Settings.canDrawOverlays(app);
    }

    @Override
    public boolean canNavigate() {
        return keys != null;
    }

    @Override
    public int volume() {
        return audio.getStreamVolume(AudioManager.STREAM_MUSIC);
    }

    @Override
    public int maxVolume() {
        return audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
    }

    @Override
    public boolean muted() {
        return audio.isStreamMute(AudioManager.STREAM_MUSIC);
    }

    @Override
    public void changed() {
        save();
        main.post(this::apply);
    }

    @Override
    public void key(String name) {
        switch (name) {
            case "volup":
                volume(AudioManager.ADJUST_RAISE);
                return;
            case "voldown":
                volume(AudioManager.ADJUST_LOWER);
                return;
            case "mute":
                volume(AudioManager.ADJUST_TOGGLE_MUTE);
                return;
            case "playpause":
                media(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE);
                return;
            case "next":
                media(KeyEvent.KEYCODE_MEDIA_NEXT);
                return;
            case "prev":
                media(KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                return;
            case "wake":
                wake();
                return;
            default:
                needKeys().press(name);
        }
    }

    @Override
    public void text(String text) {
        needKeys().type(text);
    }

    @Override
    public void launch(String packageName) {
        PackageManager pm = app.getPackageManager();
        Intent i = pm.getLeanbackLaunchIntentForPackage(packageName);
        if (i == null) i = pm.getLaunchIntentForPackage(packageName);
        if (i == null) throw new IllegalArgumentException("TV không có ứng dụng này");
        // Android chỉ cho mở ứng dụng từ nền khi có một trong hai quyền này
        if (!canCover()) throw new IllegalStateException("TV chưa cấp quyền cho Khoá Màn TV");
        app.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @Override
    public Iterable<String[]> apps() {
        PackageManager pm = app.getPackageManager();
        Map<String, String[]> byName = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        List<String> seen = new ArrayList<>();
        for (String category : new String[]{Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
            Intent q = new Intent(Intent.ACTION_MAIN).addCategory(category);
            for (ResolveInfo r : pm.queryIntentActivities(q, 0)) {
                String id = r.activityInfo.packageName;
                if (id.equals(app.getPackageName()) || seen.contains(id)) continue;
                seen.add(id);
                String label = r.loadLabel(pm).toString();
                byName.put(label + "\n" + id, new String[]{id, label});
            }
        }
        return byName.values();
    }

    private KeyService needKeys() {
        KeyService k = keys;
        if (k == null) throw new IllegalStateException("Hãy bật dịch vụ Trợ năng của Khoá Màn TV trên TV để dùng phím này.");
        return k;
    }

    private void volume(int direction) {
        try {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, AudioManager.FLAG_SHOW_UI);
        } catch (SecurityException e) {
            throw new IllegalStateException("TV không cho chỉnh âm lượng");
        }
    }

    private void media(int code) {
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
    }

    @SuppressWarnings("deprecation")
    private void wake() {
        PowerManager pm = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
        pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "khoamantv:wake").acquire(3000);
    }
}
