package com.khoamantv;

import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** Giữ mã PIN (dạng băm), danh sách điện thoại đã đăng nhập, và chặn dò PIN. */
final class PinGuard {
    interface Store {
        String get(String key);
        void put(String key, String value);
    }

    static final class Blocked extends Exception {
        Blocked(long seconds) {
            super("Sai PIN quá nhiều lần. Thử lại sau " + seconds + " giây.");
        }
    }

    private static final int FREE_TRIES = 5;
    private static final int MAX_TOKENS = 20;

    private final Store store;
    private final SecureRandom random = new SecureRandom();
    private int failures;
    private long blockedUntil;

    PinGuard(Store store) {
        this.store = store;
    }

    static boolean valid(String pin) {
        return pin != null && pin.matches("[0-9]{4,8}");
    }

    synchronized boolean hasPin() {
        return !store.get("pin").isEmpty();
    }

    /** Đổi PIN đồng thời đăng xuất mọi điện thoại. */
    synchronized void setPin(String pin) {
        if (!valid(pin)) throw new IllegalArgumentException("PIN phải gồm 4 đến 8 chữ số");
        String salt = randomHex(16);
        store.put("pin", salt + ":" + hash(pin, salt));
        store.put("tokens", "");
        failures = 0;
        blockedUntil = 0;
    }

    /** nowMs phải là đồng hồ không chỉnh được (tính từ lúc khởi động máy). */
    synchronized boolean check(String pin, long nowMs) throws Blocked {
        if (nowMs < blockedUntil) throw new Blocked((blockedUntil - nowMs + 999) / 1000);
        String[] saved = store.get("pin").split(":");
        if (saved.length == 2 && valid(pin) && same(saved[1], hash(pin, saved[0]))) {
            failures = 0;
            return true;
        }
        failures++;
        if (failures >= FREE_TRIES) {
            // 30 giây, 1 phút, 2 phút... tối đa 16 phút
            blockedUntil = nowMs + (30_000L << Math.min(failures - FREE_TRIES, 5));
        }
        return false;
    }

    synchronized String newToken() {
        String token = randomHex(24);
        List<String> all = tokens();
        all.add(sha(token));
        while (all.size() > MAX_TOKENS) all.remove(0);
        store.put("tokens", String.join(",", all));
        return token;
    }

    synchronized boolean validToken(String token) {
        if (token == null || token.isEmpty()) return false;
        String h = sha(token);
        for (String t : tokens()) if (same(t, h)) return true;
        return false;
    }

    private List<String> tokens() {
        List<String> all = new ArrayList<>();
        for (String t : store.get("tokens").split(",")) if (!t.isEmpty()) all.add(t);
        return all;
    }

    private String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        random.nextBytes(b);
        return hex(b);
    }

    private static String hash(String pin, String salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), salt.getBytes(), 20_000, 160);
            return hex(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).getEncoded());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String sha(String s) {
        try {
            return hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes()));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static boolean same(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(), b.getBytes());
    }

    private static String hex(byte[] bytes) {
        StringBuilder b = new StringBuilder();
        for (byte x : bytes) b.append(String.format("%02x", x));
        return b.toString();
    }
}
