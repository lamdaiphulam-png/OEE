package com.khoamantv;

import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.LinkedHashMap;
import java.util.Map;

/** Đọc/ghi dữ liệu dạng a=1&b=2, và ghi chuỗi JSON. */
final class Form {
    private Form() {}

    static Map<String, String> parse(String s) {
        Map<String, String> m = new LinkedHashMap<>();
        if (s == null) return m;
        for (String part : s.split("&")) {
            int i = part.indexOf('=');
            if (i <= 0) continue;
            try {
                m.put(URLDecoder.decode(part.substring(0, i), "UTF-8"),
                        URLDecoder.decode(part.substring(i + 1), "UTF-8"));
            } catch (UnsupportedEncodingException | IllegalArgumentException ignored) {
                // bỏ qua phần hỏng
            }
        }
        return m;
    }

    static String write(Map<String, String> m) {
        StringBuilder b = new StringBuilder();
        try {
            for (Map.Entry<String, String> e : m.entrySet()) {
                if (b.length() > 0) b.append('&');
                b.append(URLEncoder.encode(e.getKey(), "UTF-8")).append('=')
                        .append(URLEncoder.encode(e.getValue(), "UTF-8"));
            }
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
        return b.toString();
    }

    static long num(Map<String, String> m, String key, long def) {
        try {
            return Long.parseLong(m.get(key));
        } catch (NumberFormatException e) {
            return def;
        }
    }

    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
