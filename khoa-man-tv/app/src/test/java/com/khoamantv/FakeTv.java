package com.khoamantv;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** TV giả để kiểm thử, và để xem trang điều khiển trên máy tính (chạy hàm main). */
class FakeTv implements Api.Tv, PinGuard.Store {
    final Map<String, String> store = new HashMap<>();
    final List<String> calls = new ArrayList<>();
    final LockEngine engine = new LockEngine();
    final PinGuard guard = new PinGuard(this);
    boolean cover = true;
    long clock;
    int volume = 5;

    public String get(String key) { return store.getOrDefault(key, ""); }
    public void put(String key, String value) { store.put(key, value); }

    public String page() {
        try {
            return new String(Files.readAllBytes(Paths.get("src/main/assets/remote.html")), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public long now() { return clock != 0 ? clock : System.currentTimeMillis(); }
    public long uptime() { return now(); }
    public boolean canCover() { return cover; }
    public boolean canNavigate() { return true; }
    public int volume() { return volume; }
    public int maxVolume() { return 15; }
    public boolean muted() { return false; }
    public void changed() { calls.add("changed"); }
    public void key(String name) {
        calls.add("key " + name);
        if (name.equals("volup")) volume++;
    }
    public void text(String text) { calls.add("text " + text); }
    public void launch(String app) { calls.add("launch " + app); }
    public Iterable<String[]> apps() {
        return Arrays.asList(new String[]{"yt", "YouTube"}, new String[]{"x", "Phim \"hay\" <b>"});
    }

    /** Chạy từ thư mục app/. PIN là 1234. */
    public static void main(String[] args) throws Exception {
        FakeTv tv = new FakeTv();
        tv.guard.setPin("1234");
        new HttpServer(Controller.PORT, new Api(tv.engine, tv.guard, tv));
        System.out.println("http://localhost:" + Controller.PORT + "  PIN 1234");
        Thread.currentThread().join();
    }
}
