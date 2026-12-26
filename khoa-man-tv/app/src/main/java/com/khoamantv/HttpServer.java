package com.khoamantv;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Máy chủ HTTP tối giản, chỉ nhận kết nối từ mạng nội bộ. Mỗi kết nối một yêu cầu. */
final class HttpServer {
    static final class Response {
        final int status;
        final String type;
        final String body;

        Response(int status, String type, String body) {
            this.status = status;
            this.type = type;
            this.body = body;
        }
    }

    interface Handler {
        Response handle(String method, String path, String token, Map<String, String> form);
    }

    private static final int MAX_HEAD = 16 * 1024;
    private static final int MAX_BODY = 8 * 1024;

    private final ServerSocket socket;
    private final Handler handler;
    private final ExecutorService pool = new ThreadPoolExecutor(
            0, 16, 30, TimeUnit.SECONDS, new SynchronousQueue<>());

    HttpServer(int port, Handler handler) throws IOException {
        this.handler = handler;
        socket = new ServerSocket();
        socket.setReuseAddress(true);
        socket.bind(new InetSocketAddress(port));
        Thread t = new Thread(this::acceptLoop, "http");
        t.setDaemon(true);
        t.start();
    }

    int port() {
        return socket.getLocalPort();
    }

    void close() {
        try {
            socket.close();
        } catch (IOException ignored) {
            // đang đóng
        }
        pool.shutdownNow();
    }

    private void acceptLoop() {
        while (!socket.isClosed()) {
            Socket s = null;
            try {
                s = socket.accept();
                final Socket client = s;
                pool.execute(() -> serve(client));
            } catch (RejectedExecutionException e) {
                closeQuietly(s);
            } catch (IOException e) {
                if (socket.isClosed()) return;
                try {
                    Thread.sleep(200);
                } catch (InterruptedException stop) {
                    return;
                }
            }
        }
    }

    private void serve(Socket s) {
        try {
            if (!isLocal(s.getInetAddress())) return;
            s.setSoTimeout(5000);
            Response r;
            try {
                r = read(new BufferedInputStream(s.getInputStream()));
            } catch (RuntimeException e) {
                r = new Response(500, "text/plain", "Lỗi trong ứng dụng TV");
            }
            write(s.getOutputStream(), r);
        } catch (IOException ignored) {
            // điện thoại ngắt kết nối
        } finally {
            closeQuietly(s);
        }
    }

    private Response read(InputStream in) throws IOException {
        int[] budget = {MAX_HEAD};
        String[] first = line(in, budget).split(" ");
        if (first.length < 2) return new Response(400, "text/plain", "Yêu cầu không hợp lệ");
        Map<String, String> headers = new HashMap<>();
        for (String l = line(in, budget); !l.isEmpty(); l = line(in, budget)) {
            int i = l.indexOf(':');
            if (i > 0) headers.put(l.substring(0, i).trim().toLowerCase(Locale.ROOT), l.substring(i + 1).trim());
        }
        int length = (int) Form.num(headers, "content-length", 0);
        if (length < 0 || length > MAX_BODY) return new Response(413, "text/plain", "Dữ liệu quá dài");
        byte[] body = new byte[length];
        for (int off = 0; off < length; ) {
            int n = in.read(body, off, length - off);
            if (n < 0) throw new IOException("thiếu dữ liệu");
            off += n;
        }
        String path = first[1].split("\\?", 2)[0];
        return handler.handle(first[0], path, headers.get("x-token"),
                Form.parse(new String(body, StandardCharsets.UTF_8)));
    }

    private static String line(InputStream in, int[] budget) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c = in.read(); c != '\n'; c = in.read()) {
            if (c < 0 || --budget[0] < 0) throw new IOException("phần đầu yêu cầu hỏng");
            if (c != '\r') b.append((char) c);
        }
        return b.toString();
    }

    private static void write(OutputStream out, Response r) throws IOException {
        byte[] body = r.body.getBytes(StandardCharsets.UTF_8);
        String head = "HTTP/1.1 " + r.status + " X\r\n"
                + "Content-Type: " + r.type + "; charset=utf-8\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "X-Frame-Options: DENY\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    /** Mạng nhà, và dải 100.64.0.0/10 mà các VPN riêng như Tailscale dùng. */
    static boolean isLocal(InetAddress a) {
        if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress()) return true;
        byte[] b = a.getAddress();
        if (a instanceof Inet4Address) return (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64;
        return (b[0] & 0xfe) == 0xfc;
    }

    private static void closeQuietly(Socket s) {
        try {
            if (s != null) s.close();
        } catch (IOException ignored) {
            // đã đóng
        }
    }
}
