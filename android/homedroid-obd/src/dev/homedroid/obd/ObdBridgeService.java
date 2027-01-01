package dev.homedroid.obd;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class ObdBridgeService extends Service {
    public static final int PORT = 8131;
    public static final String DEFAULT_MAC = "00:00:00:00:00:00";
    private static final String CHANNEL_ID = "homedroid_obd_bridge";

    private ObdBluetoothTransport transport;
    private ServerSocket serverSocket;
    private volatile boolean running = false;
    private volatile JSONObject lastPollSnapshot = new JSONObject();

    @Override
    public void onCreate() {
        super.onCreate();
        transport = new ObdBluetoothTransport(this);
        startAsForeground();
        startHttpServer();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        try { if (serverSocket != null) serverSocket.close(); } catch (Exception ignored) {}
        if (transport != null) transport.close();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void startAsForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "HomeDroid OBD2 Bridge", NotificationManager.IMPORTANCE_LOW);
            nm.createNotificationChannel(ch);
        }
        Notification notif = new Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("HomeDroid OBD2 Bridge")
                .setContentText("Bluetooth OBD bridge active on 127.0.0.1:" + PORT)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setOngoing(true)
                .build();
        startForeground(8131, notif);
    }

    private void startHttpServer() {
        running = true;
        new Thread(() -> {
            try {
                serverSocket = new ServerSocket(PORT, 16, InetAddress.getByName("127.0.0.1"));
                while (running) {
                    Socket sock = serverSocket.accept();
                    new Thread(() -> handleClient(sock), "obd-http-req").start();
                }
            } catch (Exception ignored) {}
        }, "obd-http-srv").start();
    }

    private void handleClient(Socket sock) {
        try (Socket s = sock) {
          try {
            s.setSoTimeout(45000);
            BufferedReader br = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII));
            String reqLine = br.readLine();
            if (reqLine == null) return;
            String[] parts = reqLine.split(" ");
            String method = parts.length > 0 ? parts[0] : "GET";
            String rawPath = parts.length > 1 ? parts[1] : "/";
            String path = rawPath.split("\\?")[0];

            int contentLen = 0;
            String line;
            while ((line = br.readLine()) != null && !line.isEmpty()) {
                String low = line.toLowerCase(Locale.ROOT);
                if (low.startsWith("content-length:")) {
                    try { contentLen = Integer.parseInt(line.substring(15).trim()); } catch (Exception ignored) {}
                }
            }
            String body = "";
            if (contentLen > 0 && contentLen < 8192) {
                char[] cb = new char[contentLen];
                int read = 0;
                while (read < contentLen) {
                    int n = br.read(cb, read, contentLen - read);
                    if (n < 0) break;
                    read += n;
                }
                body = new String(cb, 0, read);
            }

            if ("/status".equals(path) || "/healthz".equals(path)) {
                JSONObject st = transport.getStatusJson();
                st.put("last_poll", lastPollSnapshot);
                sendJson(s.getOutputStream(), 200, st);
            } else if ("/poll".equals(path)) {
                String mac = queryParam(rawPath, "mac");
                if (mac == null || mac.isEmpty()) mac = DEFAULT_MAC;
                JSONObject res = pollVehicle(mac);
                sendJson(s.getOutputStream(), 200, res);
            } else if ("/cmd".equals(path) && "POST".equals(method)) {
                JSONObject reqJson = body.isEmpty() ? new JSONObject() : new JSONObject(body);
                String mac = reqJson.optString("mac", DEFAULT_MAC);
                String cmd = reqJson.optString("cmd", "ATI");
                String eol = reqJson.optString("eol", "\r");
                String tx = reqJson.optString("tx", "");
                String mode = reqJson.optString("mode", "auto");
                boolean noResp = reqJson.optBoolean("noresp", false);
                if (!transport.ensureConnected(mac, mode)) {
                    JSONObject err = transport.getStatusJson();
                    err.put("ok", false);
                    sendJson(s.getOutputStream(), 503, err);
                    return;
                }
                String raw = transport.rawCommand(cmd, eol, tx, noResp, 2500);
                JSONObject ok = new JSONObject();
                ok.put("ok", true);
                ok.put("mode", transport.getStatusJson().optString("transport_mode"));
                ok.put("cmd", cmd);
                ok.put("eol", eol);
                ok.put("tx", tx);
                ok.put("noresp", noResp);
                ok.put("raw", raw);
                ok.put("raw_hex", toHex(raw));
                sendJson(s.getOutputStream(), 200, ok);
            } else if ("/diag".equals(path)) {
                String mac = queryParam(rawPath, "mac");
                if (mac == null || mac.isEmpty()) mac = DEFAULT_MAC;
                boolean mtu = !"0".equals(queryParam(rawPath, "mtu"));
                JSONObject res = transport.runBleDiag(mac, mtu);
                sendJson(s.getOutputStream(), 200, res);
            } else if ("/disconnect".equals(path)) {
                transport.close();
                JSONObject ok = new JSONObject();
                ok.put("ok", true);
                sendJson(s.getOutputStream(), 200, ok);
            } else {
                JSONObject nf = new JSONObject();
                nf.put("error", "not_found");
                sendJson(s.getOutputStream(), 404, nf);
            }
          } catch (Exception e) {
            try {
                JSONObject err = new JSONObject();
                err.put("ok", false);
                err.put("error", String.valueOf(e.getMessage()));
                sendJson(s.getOutputStream(), 500, err);
            } catch (Exception ignored2) {}
          }
        } catch (Exception ignoredOuter) {}
    }

    private String toHex(String s) {
        if (s == null) return "";
        byte[] b = s.getBytes(StandardCharsets.US_ASCII);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < b.length; i++) {
            if (i > 0) sb.append(' ');
            sb.append(String.format(Locale.ROOT, "%02X", b[i] & 0xFF));
        }
        return sb.toString();
    }

    private String queryParam(String rawPath, String key) {
        int q = rawPath.indexOf('?');
        if (q < 0) return null;
        for (String kv : rawPath.substring(q + 1).split("&")) {
            int eq = kv.indexOf('=');
            if (eq > 0 && key.equals(kv.substring(0, eq))) return kv.substring(eq + 1);
        }
        return null;
    }

    private void sendJson(OutputStream out, int code, JSONObject obj) {
        try {
            byte[] payload = obj.toString(2).getBytes(StandardCharsets.UTF_8);
            String reason = code == 200 ? "OK" : code == 404 ? "Not Found" : code == 503 ? "Service Unavailable" : "Error";
            String hdr = "HTTP/1.1 " + code + " " + reason + "\r\n" +
                    "Content-Type: application/json\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Content-Length: " + payload.length + "\r\n" +
                    "Connection: close\r\n\r\n";
            out.write(hdr.getBytes(StandardCharsets.US_ASCII));
            out.write(payload);
            out.flush();
        } catch (Exception ignored) {}
    }

    private synchronized JSONObject pollVehicle(String mac) {
        JSONObject out = new JSONObject();
        try {
            boolean ok = transport.ensureConnected(mac);
            out.put("ok", ok);
            out.put("ts_ms", System.currentTimeMillis());
            if (!ok) {
                out.put("status", transport.getStatusJson());
                return out;
            }

            JSONObject rawMap = new JSONObject();
            String ati = cleanResp(transport.rawCommand("ATI", 1500));
            String atrv = cleanResp(transport.rawCommand("ATRV", 1500));
            if (ati.isEmpty() && atrv.isEmpty()) {
                transport.close();
                out.put("ok", false);
                out.put("error", "Adapter disconnected (no ATI/ATRV response)");
                out.put("status", transport.getStatusJson());
                return out;
            }
            String atdpn = cleanResp(transport.rawCommand("ATDPN", 1200));
            rawMap.put("ATI", ati);
            rawMap.put("ATRV", atrv);
            rawMap.put("ATDPN", atdpn);

            // First 0100 can trigger protocol search (allow 5500ms)
            String p0100 = cleanResp(transport.rawCommand("0100", 5500));
            rawMap.put("0100", p0100);
            boolean ecuAwake = p0100.contains("4100");

            // Prioritize 0131 (distance) immediately after 0100 so quick arrivals home always capture trip km first
            String[] pids = {"0131", "0121", "0142", "010D", "010C", "0105", "0101", "011F", "0104", "0111", "010F", "010B", "0120"};
            if (ecuAwake) {
                for (String pid : pids) {
                    rawMap.put(pid, cleanResp(transport.rawCommand(pid, 1200)));
                }
                rawMap.put("03", cleanResp(transport.rawCommand("03", 1500)));
            }

            out.put("ecu_awake", ecuAwake);
            out.put("raw", rawMap);
            out.put("decoded", decodeMap(rawMap, atrv, ecuAwake));
            out.put("status", transport.getStatusJson());
            lastPollSnapshot = out;
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", e.getMessage());
            } catch (Exception ignored) {}
        }
        return out;
    }

    private String cleanResp(String s) {
        if (s == null) return "";
        return s.replace("\r", " ").replace("\n", " ").replace(">", "").replace("SEARCHING...", "").trim();
    }

    private List<Integer> extractPidBytes(String raw, String prefixHex) {
        if (raw == null) return null;
        String clean = raw.replaceAll("[^0-9A-Fa-f]", "").toUpperCase(Locale.ROOT);
        int idx = clean.indexOf(prefixHex.toUpperCase(Locale.ROOT));
        if (idx < 0) return null;
        String tail = clean.substring(idx + prefixHex.length());
        List<Integer> bytes = new ArrayList<>();
        for (int i = 0; i + 1 < tail.length(); i += 2) {
            bytes.add(Integer.parseInt(tail.substring(i, i + 2), 16));
        }
        return bytes;
    }

    private JSONObject decodeMap(JSONObject rawMap, String atrv, boolean ecuAwake) {
        JSONObject d = new JSONObject();
        try {
            String battStr = atrv != null ? atrv.replaceAll("[^0-9.]", "") : "";
            if (!battStr.isEmpty()) d.put("battery_v", Double.parseDouble(battStr));

            if (!ecuAwake) return d;

            List<Integer> b0101 = extractPidBytes(rawMap.optString("0101", ""), "4101");
            if (b0101 != null && !b0101.isEmpty()) {
                int a = b0101.get(0);
                d.put("mil_on", (a & 0x80) != 0);
                d.put("dtc_count", a & 0x7F);
            }
            List<Integer> b04 = extractPidBytes(rawMap.optString("0104", ""), "4104");
            if (b04 != null && !b04.isEmpty()) d.put("engine_load_pct", Math.round((b04.get(0) * 100.0 / 255.0) * 10.0) / 10.0);

            List<Integer> b05 = extractPidBytes(rawMap.optString("0105", ""), "4105");
            if (b05 != null && !b05.isEmpty()) d.put("coolant_temp_c", b05.get(0) - 40);

            List<Integer> b0b = extractPidBytes(rawMap.optString("010B", ""), "410B");
            if (b0b != null && !b0b.isEmpty()) d.put("intake_map_kpa", b0b.get(0));

            List<Integer> b0c = extractPidBytes(rawMap.optString("010C", ""), "410C");
            if (b0c != null && b0c.size() >= 2) d.put("rpm", ((b0c.get(0) * 256) + b0c.get(1)) / 4);

            List<Integer> b0d = extractPidBytes(rawMap.optString("010D", ""), "410D");
            if (b0d != null && !b0d.isEmpty()) d.put("speed_kmh", b0d.get(0));

            List<Integer> b0f = extractPidBytes(rawMap.optString("010F", ""), "410F");
            if (b0f != null && !b0f.isEmpty()) d.put("intake_air_c", b0f.get(0) - 40);

            List<Integer> b11 = extractPidBytes(rawMap.optString("0111", ""), "4111");
            if (b11 != null && !b11.isEmpty()) d.put("throttle_pct", Math.round((b11.get(0) * 100.0 / 255.0) * 10.0) / 10.0);

            List<Integer> b1f = extractPidBytes(rawMap.optString("011F", ""), "411F");
            if (b1f != null && b1f.size() >= 2) d.put("runtime_s", (b1f.get(0) * 256) + b1f.get(1));

            List<Integer> b21 = extractPidBytes(rawMap.optString("0121", ""), "4121");
            if (b21 != null && b21.size() >= 2) d.put("dist_with_mil_km", (b21.get(0) * 256) + b21.get(1));

            List<Integer> b2f = extractPidBytes(rawMap.optString("012F", ""), "412F");
            if (b2f != null && !b2f.isEmpty()) d.put("fuel_level_pct", Math.round((b2f.get(0) * 100.0 / 255.0) * 10.0) / 10.0);

            List<Integer> b31 = extractPidBytes(rawMap.optString("0131", ""), "4131");
            if (b31 != null && b31.size() >= 2) d.put("dist_since_clear_km", (b31.get(0) * 256) + b31.get(1));

            List<Integer> b42 = extractPidBytes(rawMap.optString("0142", ""), "4142");
            if (b42 != null && b42.size() >= 2) d.put("ecu_voltage_v", Math.round((((b42.get(0) * 256) + b42.get(1)) / 1000.0) * 100.0) / 100.0);

            List<Integer> b46 = extractPidBytes(rawMap.optString("0146", ""), "4146");
            if (b46 != null && !b46.isEmpty()) d.put("ambient_temp_c", b46.get(0) - 40);

            // Parse Mode 03 DTC codes
            String dtcRaw = rawMap.optString("03", "").replaceAll("[^0-9A-Fa-f]", "").toUpperCase(Locale.ROOT);
            JSONArray dtcs = new JSONArray();
            int i03 = dtcRaw.indexOf("43");
            if (i03 >= 0) {
                String t = dtcRaw.substring(i03 + 2);
                // Some CAN responses prepend count byte if odd/longer, decode pairs skipping 0000
                int start = (t.length() % 4 == 2) ? 2 : 0;
                for (int i = start; i + 3 < t.length(); i += 4) {
                    String hex4 = t.substring(i, i + 4);
                    if ("0000".equals(hex4)) continue;
                    int b1 = Integer.parseInt(hex4.substring(0, 2), 16);
                    char pfx = new char[]{'P', 'C', 'B', 'U'}[(b1 >> 6) & 0x03];
                    int d1 = (b1 >> 4) & 0x03;
                    dtcs.put(pfx + String.valueOf(d1) + hex4.substring(1));
                }
            }
            d.put("dtcs", dtcs);
        } catch (Exception ignored) {}
        return d;
    }
}
