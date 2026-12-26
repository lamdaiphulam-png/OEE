package com.khoamantv;

import java.util.Map;

/** Các lệnh điện thoại gửi tới TV. Không phụ thuộc Android. */
final class Api implements HttpServer.Handler {
    /** Phần việc phải nhờ tới Android. Lỗi có thể báo cho người dùng thì ném IllegalStateException. */
    interface Tv {
        String page();
        long now();
        long uptime();
        /** Có quyền che màn hình hay chưa. */
        boolean canCover();
        /** Dịch vụ trợ năng đã bật hay chưa (cần cho phím điều hướng và chặn phím). */
        boolean canNavigate();
        int volume();
        int maxVolume();
        boolean muted();
        /** Lưu trạng thái và cập nhật màn hình khoá. */
        void changed();
        void key(String name);
        void text(String text);
        void launch(String packageName);
        /** Mỗi phần tử: {tên gói, tên hiển thị}. */
        Iterable<String[]> apps();
    }

    private final LockEngine engine;
    private final PinGuard guard;
    private final Tv tv;

    Api(LockEngine engine, PinGuard guard, Tv tv) {
        this.engine = engine;
        this.guard = guard;
        this.tv = tv;
    }

    @Override
    public HttpServer.Response handle(String method, String path, String token, Map<String, String> f) {
        if (method.equals("GET") && path.equals("/")) {
            return new HttpServer.Response(200, "text/html", tv.page());
        }
        if (!path.startsWith("/api/")) return error(404, "Không có trang này");
        if (!method.equals("POST")) return error(405, "Chỉ nhận POST");
        try {
            if (path.equals("/api/login")) return login(f.get("pin"));
            if (!guard.validToken(token)) return error(401, "Hãy nhập lại mã PIN");
            return command(path.substring(5), f);
        } catch (PinGuard.Blocked e) {
            return error(429, e.getMessage());
        } catch (IllegalArgumentException e) {
            return error(400, e.getMessage());
        } catch (IllegalStateException e) {
            return error(409, e.getMessage());
        }
    }

    private HttpServer.Response login(String pin) throws PinGuard.Blocked {
        if (!guard.hasPin()) return error(409, "Hãy mở ứng dụng trên TV và tạo mã PIN trước");
        if (!guard.check(pin, tv.uptime())) return error(403, "Sai mã PIN");
        return json("{\"token\":" + Form.quote(guard.newToken()) + "}");
    }

    private HttpServer.Response command(String name, Map<String, String> f) {
        int minutes = (int) Math.max(-1, Math.min(Form.num(f, "minutes", 0), Integer.MAX_VALUE));
        switch (name) {
            case "status":
                break;
            case "lock":
                needCover();
                engine.lock();
                tv.changed();
                break;
            case "unlock":
                engine.unlock(tv.now(), minutes);
                tv.changed();
                break;
            case "timer":
                if (minutes > 0) needCover();
                engine.timer(tv.now(), minutes);
                tv.changed();
                break;
            case "schedule":
                boolean on = "1".equals(f.get("on"));
                if (on) needCover();
                engine.schedule(on, (int) Form.num(f, "start", -1),
                        (int) Form.num(f, "end", -1), (int) Form.num(f, "days", -1));
                tv.changed();
                break;
            case "message":
                engine.message(f.get("text"));
                tv.changed();
                break;
            case "key":
                String key = String.valueOf(f.get("name"));
                if (!key.equals("sleep") && !key.equals("wake")) needUnlocked();
                tv.key(key);
                break;
            case "text":
                needUnlocked();
                tv.text(f.get("text") == null ? "" : f.get("text"));
                break;
            case "launch":
                needUnlocked();
                tv.launch(String.valueOf(f.get("app")));
                break;
            case "apps":
                return apps();
            default:
                return error(404, "Không có lệnh này");
        }
        return status();
    }

    private void needCover() {
        if (!tv.canCover()) {
            throw new IllegalStateException("TV chưa cấp quyền che màn hình. Mở ứng dụng Khoá Màn TV trên TV để cấp quyền.");
        }
    }

    private void needUnlocked() {
        if (engine.snapshot(tv.now()).locked) throw new IllegalStateException("TV đang khoá. Hãy mở khoá trước.");
    }

    private HttpServer.Response status() {
        long now = tv.now();
        LockEngine.Snapshot s = engine.snapshot(now);
        return json("{\"locked\":" + s.locked
                + ",\"manual\":" + s.manual
                + ",\"timer\":" + left(s.lockAt, now)
                + ",\"nextLock\":" + left(s.nextLock, now)
                + ",\"on\":" + s.scheduleOn
                + ",\"start\":" + s.start
                + ",\"end\":" + s.end
                + ",\"days\":" + s.days
                + ",\"message\":" + Form.quote(s.message)
                + ",\"volume\":" + tv.volume()
                + ",\"maxVolume\":" + tv.maxVolume()
                + ",\"muted\":" + tv.muted()
                + ",\"canCover\":" + tv.canCover()
                + ",\"canNavigate\":" + tv.canNavigate() + "}");
    }

    private static long left(long at, long now) {
        return at == 0 ? 0 : Math.max(1, (at - now + 999) / 1000);
    }

    private HttpServer.Response apps() {
        StringBuilder b = new StringBuilder("[");
        for (String[] a : tv.apps()) {
            if (b.length() > 1) b.append(',');
            b.append("{\"id\":").append(Form.quote(a[0])).append(",\"name\":").append(Form.quote(a[1])).append('}');
        }
        return json(b.append(']').toString());
    }

    private static HttpServer.Response json(String body) {
        return new HttpServer.Response(200, "application/json", body);
    }

    private static HttpServer.Response error(int status, String message) {
        return new HttpServer.Response(status, "application/json", "{\"error\":" + Form.quote(message) + "}");
    }
}
