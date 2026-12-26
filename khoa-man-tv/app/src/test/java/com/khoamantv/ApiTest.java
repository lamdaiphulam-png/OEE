package com.khoamantv;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.URL;
import java.util.Scanner;

public class ApiTest {
    private final FakeTv tv = new FakeTv();
    private HttpServer server;
    private String token = "";
    private String body;

    @Before
    public void start() throws Exception {
        tv.clock = 1_800_000_000_000L;
        tv.guard.setPin("1234");
        server = new HttpServer(0, new Api(tv.engine, tv.guard, tv));
    }

    @After
    public void stop() {
        server.close();
    }

    private int post(String path, String form) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:" + server.port() + path)
                .openConnection(Proxy.NO_PROXY);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("X-Token", token);
        c.getOutputStream().write(form.getBytes("UTF-8"));
        int status = c.getResponseCode();
        try (InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream();
             Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            body = s.hasNext() ? s.next() : "";
        }
        return status;
    }

    private void login() throws Exception {
        assertEquals(200, post("/api/login", "pin=1234"));
        token = body.split("\"")[3];
    }

    private boolean locked() {
        return tv.engine.snapshot(tv.now()).locked;
    }

    @Test
    public void everyCommandNeedsLogin() throws Exception {
        for (String c : new String[]{"status", "lock", "unlock", "timer", "schedule", "message", "key", "text", "launch", "apps"}) {
            assertEquals(c, 401, post("/api/" + c, ""));
        }
        assertFalse(locked());
        assertTrue(tv.calls.isEmpty());
    }

    @Test
    public void lockUnlock() throws Exception {
        login();
        assertEquals(200, post("/api/lock", ""));
        assertTrue(body.contains("\"locked\":true"));
        assertTrue(locked());
        assertEquals(409, post("/api/key", "name=up"));
        assertEquals(200, post("/api/key", "name=sleep"));
        assertEquals(200, post("/api/unlock", "minutes=15"));
        assertTrue(body.contains("\"timer\":900"));
        assertFalse(locked());
        assertEquals(400, post("/api/timer", "minutes=-5"));
    }

    @Test
    public void refusesToLockWithoutPermission() throws Exception {
        login();
        tv.cover = false;
        assertEquals(409, post("/api/lock", ""));
        assertFalse(locked());
    }

    @Test
    public void wrongPinIsThrottledThenRecovers() throws Exception {
        for (int i = 0; i < 5; i++) assertEquals(403, post("/api/login", "pin=0000"));
        assertEquals(429, post("/api/login", "pin=1234"));
        tv.clock += 30_000;
        assertEquals(403, post("/api/login", "pin=0000"));
        tv.clock += 59_000;
        assertEquals(429, post("/api/login", "pin=1234"));
        tv.clock += 1_000;
        assertEquals(200, post("/api/login", "pin=1234"));
    }

    @Test
    public void changingPinLogsPhonesOut() throws Exception {
        login();
        tv.guard.setPin("5678");
        assertEquals(401, post("/api/status", ""));
        assertEquals(403, post("/api/login", "pin=1234"));
    }

    @Test
    public void messageIsEscaped() throws Exception {
        login();
        assertEquals(200, post("/api/message", "text=Ng%E1%BB%A7+%22ngoan%22"));
        assertTrue(body, body.contains("\"message\":\"Ngủ \\\"ngoan\\\"\""));
    }

    @Test
    public void oversizedBodyIsRejected() throws Exception {
        assertEquals(413, post("/api/login", "pin=" + "1".repeat(9000)));
    }

    @Test
    public void onlyPrivateNetworks() throws Exception {
        for (String ip : new String[]{"192.168.1.5", "10.0.0.2", "172.16.3.4", "100.100.1.1", "127.0.0.1", "fd00::1", "fe80::1"}) {
            assertTrue(ip, HttpServer.isLocal(InetAddress.getByName(ip)));
        }
        for (String ip : new String[]{"8.8.8.8", "100.1.1.1", "2001:db8::1"}) {
            assertFalse(ip, HttpServer.isLocal(InetAddress.getByName(ip)));
        }
    }
}
