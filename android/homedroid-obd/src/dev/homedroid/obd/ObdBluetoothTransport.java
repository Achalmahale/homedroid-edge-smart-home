package dev.homedroid.obd;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothSocket;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class ObdBluetoothTransport {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    private final Context ctx;
    private final Object ioLock = new Object();

    private BluetoothDevice device;
    private String transportMode = "none"; // "BLE_GATT" or "SPP"
    private boolean initialized = false;
    private String lastError = "";
    private JSONArray discoveredServices = new JSONArray();
    private String selectedServiceUuid = "";
    private String selectedTxUuid = "";
    private String selectedRxUuid = "";

    // BLE state
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic txChar;
    private BluetoothGattCharacteristic rxChar;
    private int negMtu = 23;
    private final ByteArrayOutputStream rxBuf = new ByteArrayOutputStream();
    private final Object rxLock = new Object();
    private CountDownLatch connectLatch;
    private CountDownLatch servicesLatch;
    private CountDownLatch descLatch;
    private CountDownLatch writeLatch;
    private CountDownLatch readLatch;
    private byte[] lastReadBytes = null;
    private boolean gattConnected = false;

    // SPP state
    private BluetoothSocket sppSocket;
    private InputStream sppIn;
    private OutputStream sppOut;

    public ObdBluetoothTransport(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    public synchronized JSONObject getStatusJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("connected", isConnected());
            o.put("initialized", initialized);
            o.put("transport_mode", transportMode);
            o.put("device_name", device != null ? safeName(device) : JSONObject.NULL);
            o.put("device_mac", device != null ? device.getAddress() : JSONObject.NULL);
            o.put("device_type", device != null ? device.getType() : 0);
            o.put("selected_service", selectedServiceUuid);
            o.put("selected_tx", selectedTxUuid);
            o.put("selected_rx", selectedRxUuid);
            o.put("mtu", negMtu);
            o.put("last_error", lastError);
            o.put("gatt_services", discoveredServices);
        } catch (Exception ignored) {}
        return o;
    }

    private String safeName(BluetoothDevice d) {
        try {
            String n = d.getName();
            return n != null ? n : "";
        } catch (SecurityException e) {
            return "";
        }
    }

    public synchronized boolean isConnected() {
        if ("BLE_GATT".equals(transportMode)) return gatt != null && gattConnected && txChar != null && rxChar != null;
        if ("SPP".equals(transportMode)) return sppSocket != null && sppSocket.isConnected();
        return false;
    }

    public BluetoothDevice findObdDevice(String targetMac) {
        BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
        if (bm == null) return null;
        BluetoothAdapter adapter = bm.getAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            lastError = "Bluetooth adapter disabled";
            return null;
        }
        Set<BluetoothDevice> bonded;
        try {
            bonded = adapter.getBondedDevices();
        } catch (SecurityException e) {
            lastError = "Missing BLUETOOTH_CONNECT permission";
            return null;
        }
        if (bonded != null && !bonded.isEmpty()) {
            if (targetMac != null && !targetMac.trim().isEmpty()) {
                String norm = targetMac.trim().toUpperCase(Locale.ROOT);
                for (BluetoothDevice d : bonded) {
                    if (norm.equals(d.getAddress().toUpperCase(Locale.ROOT))) return d;
                }
            }
            for (BluetoothDevice d : bonded) {
                String n = safeName(d).toUpperCase(Locale.ROOT);
                if (n.contains("OBD") || n.contains("ELM") || n.contains("VGATE") || n.contains("V-LINK") || n.contains("CAR")) {
                    return d;
                }
            }
        }
        if (targetMac != null && !targetMac.trim().isEmpty()) {
            try {
                return adapter.getRemoteDevice(targetMac.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ignored) {}
        }
        lastError = "OBD device not found";
        return null;
    }

    public synchronized boolean ensureConnected(String targetMac) {
        return ensureConnected(targetMac, "auto");
    }

    public synchronized boolean ensureConnected(String targetMac, String forceMode) {
        if (isConnected() && initialized && ("auto".equals(forceMode) || forceMode.equalsIgnoreCase(transportMode))) return true;
        close();

        BluetoothDevice dev = findObdDevice(targetMac);
        if (dev == null) return false;
        this.device = dev;

        int dtype = BluetoothDevice.DEVICE_TYPE_UNKNOWN;
        try {
            dtype = dev.getType();
        } catch (SecurityException ignored) {}

        if ("spp".equalsIgnoreCase(forceMode)) {
            if (connectSpp(dev)) {
                if (initElm327()) {
                    initialized = true;
                    lastError = "";
                    return true;
                }
            }
            close();
            return false;
        }

        if ("ble".equalsIgnoreCase(forceMode)) {
            if (connectBleGatt(dev, true)) {
                if (initElm327()) {
                    initialized = true;
                    lastError = "";
                    return true;
                }
            }
            close();
            return false;
        }

        // In auto mode: try Classic SPP if DUAL/CLASSIC/UNKNOWN; if LE-only try BLE then SPP fallback
        if (dtype == BluetoothDevice.DEVICE_TYPE_CLASSIC || dtype == BluetoothDevice.DEVICE_TYPE_DUAL || dtype == BluetoothDevice.DEVICE_TYPE_UNKNOWN) {
            if (connectSpp(dev)) {
                if (initElm327()) {
                    initialized = true;
                    lastError = "";
                    return true;
                }
            }
            close();
        }

        if (dtype == BluetoothDevice.DEVICE_TYPE_LE || dtype == BluetoothDevice.DEVICE_TYPE_DUAL || dtype == BluetoothDevice.DEVICE_TYPE_UNKNOWN) {
            if (connectBleGatt(dev, true)) {
                if (initElm327()) {
                    initialized = true;
                    lastError = "";
                    return true;
                }
            }
            close();
        }
        return false;
    }

    public synchronized JSONObject runBleDiag(String targetMac, boolean doMtu) {
        JSONObject out = new JSONObject();
        try {
            close();
            try { Thread.sleep(400); } catch (InterruptedException ignored) {}

            // 1. Scan BLE advertisements briefly (2.5s) to see all nearby OBD/BT names & MACs
            JSONArray leSeen = new JSONArray();
            try {
                BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
                BluetoothAdapter ad = bm != null ? bm.getAdapter() : null;
                BluetoothLeScanner sc = ad != null ? ad.getBluetoothLeScanner() : null;
                if (sc != null) {
                    java.util.Map<String, JSONObject> seenMap = new java.util.LinkedHashMap<>();
                    ScanCallback scb = new ScanCallback() {
                        @Override
                        public void onScanResult(int callbackType, ScanResult result) {
                            BluetoothDevice bd = result.getDevice();
                            if (bd == null) return;
                            try {
                                JSONObject item = new JSONObject();
                                item.put("mac", bd.getAddress());
                                item.put("name", safeName(bd));
                                item.put("type", bd.getType());
                                item.put("rssi", result.getRssi());
                                if (result.getScanRecord() != null && result.getScanRecord().getServiceUuids() != null) {
                                    item.put("uuids", result.getScanRecord().getServiceUuids().toString());
                                }
                                seenMap.put(bd.getAddress(), item);
                            } catch (Exception ignored) {}
                        }
                    };
                    sc.startScan(scb);
                    try { Thread.sleep(2500); } catch (InterruptedException ignored) {}
                    sc.stopScan(scb);
                    for (JSONObject v : seenMap.values()) leSeen.put(v);
                }
            } catch (Exception e) {
                out.put("scan_err", e.getMessage());
            }
            out.put("le_scan", leSeen);

            // 2. Classic BT inquiry scan (5s) to check if a BR/EDR device also advertises
            JSONArray classicSeen = new JSONArray();
            try {
                BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
                BluetoothAdapter ad = bm != null ? bm.getAdapter() : null;
                if (ad != null) {
                    java.util.Map<String, JSONObject> cMap = new java.util.LinkedHashMap<>();
                    BroadcastReceiver rx = new BroadcastReceiver() {
                        @Override
                        public void onReceive(Context context, Intent intent) {
                            if (BluetoothDevice.ACTION_FOUND.equals(intent.getAction())) {
                                BluetoothDevice bd = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                                if (bd == null) return;
                                try {
                                    JSONObject item = new JSONObject();
                                    item.put("mac", bd.getAddress());
                                    item.put("name", safeName(bd));
                                    item.put("type", bd.getType());
                                    item.put("bond", bd.getBondState());
                                    cMap.put(bd.getAddress(), item);
                                } catch (Exception ignored) {}
                            }
                        }
                    };
                    ctx.registerReceiver(rx, new IntentFilter(BluetoothDevice.ACTION_FOUND));
                    try {
                        ad.cancelDiscovery();
                        ad.startDiscovery();
                        Thread.sleep(5000);
                        ad.cancelDiscovery();
                    } finally {
                        try { ctx.unregisterReceiver(rx); } catch (Exception ignored) {}
                    }
                    for (JSONObject v : cMap.values()) classicSeen.put(v);
                }
            } catch (Exception e) {
                out.put("classic_scan_err", e.getMessage());
            }
            out.put("classic_scan", classicSeen);

            BluetoothDevice dev = findObdDevice(targetMac);
            if (dev == null) {
                out.put("err", "device not found: " + lastError);
                return out;
            }
            out.put("doMtu", doMtu);
            if (!connectBleGatt(dev, doMtu)) {
                out.put("err", "connectBleGatt failed: " + lastError);
                return out;
            }
            try { Thread.sleep(600); } catch (InterruptedException ignored) {}
            synchronized (rxLock) {
                out.put("initial_notify", new String(rxBuf.toByteArray(), StandardCharsets.US_ASCII));
            }

            // Try reading 0x2A00 (Device Name)
            try {
                if (gatt != null) {
                    BluetoothGattService gapSvc = gatt.getService(UUID.fromString("00001800-0000-1000-8000-00805f9b34fb"));
                    if (gapSvc != null) {
                        BluetoothGattCharacteristic nameChar = gapSvc.getCharacteristic(UUID.fromString("00002a00-0000-1000-8000-00805f9b34fb"));
                        if (nameChar != null) {
                            lastReadBytes = null;
                            readLatch = new CountDownLatch(1);
                            if (gatt.readCharacteristic(nameChar)) {
                                readLatch.await(2, TimeUnit.SECONDS);
                                if (lastReadBytes != null) {
                                    out.put("gap_2a00", new String(lastReadBytes, StandardCharsets.UTF_8));
                                }
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}

            // List full descriptors
            JSONArray descInfo = new JSONArray();
            if (gatt != null && gatt.getServices() != null) {
                for (BluetoothGattService svc : gatt.getServices()) {
                    for (BluetoothGattCharacteristic c : svc.getCharacteristics()) {
                        JSONObject co = new JSONObject();
                        co.put("svc", svc.getUuid().toString());
                        co.put("char", c.getUuid().toString());
                        co.put("props", c.getProperties());
                        JSONArray da = new JSONArray();
                        for (BluetoothGattDescriptor d : c.getDescriptors()) {
                            da.put(d.getUuid().toString());
                        }
                        co.put("descs", da);
                        descInfo.put(co);
                    }
                }
            }
            out.put("chars_detail", descInfo);

            // Probe wake + commands
            JSONArray probes = new JSONArray();
            String[][] tests = new String[][]{
                {" ", "\r\r", "0000fff2", "def"},
                {"ATZ", "\r", "0000fff2", "noresp"},
                {"ATI", "\r", "0000fff2", "noresp"},
                {"ATZ", "\r", "0000fff1", "noresp"},
                {"ATRV", "\r", "0000fff2", "def"},
                {"AT@1", "\r", "0000fff2", "def"}
            };
            for (String[] t : tests) {
                String resp = rawCommandBle(t[0], t[1], t[2], "noresp".equals(t[3]), 2500);
                JSONObject po = new JSONObject();
                po.put("cmd", t[0]);
                po.put("tx", t[2]);
                po.put("mode", t[3]);
                po.put("raw", resp);
                byte[] rb = resp.getBytes(StandardCharsets.US_ASCII);
                StringBuilder hb = new StringBuilder();
                for (byte b : rb) hb.append(String.format(Locale.ROOT, "%02X ", b & 0xFF));
                po.put("hex", hb.toString().trim());
                probes.put(po);
            }
            out.put("probes", probes);
        } catch (Exception e) {
            try { out.put("err", e.getMessage()); } catch (Exception ignored) {}
        } finally {
            close();
        }
        return out;
    }

    private boolean connectBleGatt(BluetoothDevice dev, boolean reqMtu) {
        try {
            gattConnected = false;
            negMtu = 23;
            txChar = null;
            rxChar = null;
            discoveredServices = new JSONArray();
            connectLatch = new CountDownLatch(1);
            servicesLatch = new CountDownLatch(1);

            BluetoothGattCallback cb = new BluetoothGattCallback() {
                @Override
                public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
                    if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                        gattConnected = true;
                        connectLatch.countDown();
                        try {
                            if (!reqMtu || !g.requestMtu(247)) g.discoverServices();
                        } catch (SecurityException ignored) {
                            try { g.discoverServices(); } catch (SecurityException ignored2) {}
                        }
                    } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        gattConnected = false;
                        initialized = false;
                        if (status != 0) lastError = "BLE disconnected status=" + status;
                        connectLatch.countDown();
                        servicesLatch.countDown();
                        if (descLatch != null) descLatch.countDown();
                        if (writeLatch != null) writeLatch.countDown();
                        synchronized (rxLock) { rxLock.notifyAll(); }
                    }
                }

                @Override
                public void onMtuChanged(BluetoothGatt g, int mtu, int status) {
                    if (status == BluetoothGatt.GATT_SUCCESS && mtu > 23) negMtu = mtu;
                    try { g.discoverServices(); } catch (SecurityException ignored) {}
                }

                @Override
                public void onServicesDiscovered(BluetoothGatt g, int status) {
                    if (status == BluetoothGatt.GATT_SUCCESS) {
                        pickUartCharacteristics(g.getServices());
                    } else {
                        lastError = "BLE service discovery failed status=" + status;
                    }
                    servicesLatch.countDown();
                }

                @Override
                public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
                    if (descLatch != null) descLatch.countDown();
                }

                @Override
                public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
                    if (writeLatch != null) writeLatch.countDown();
                }

                @Override
                public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
                    if (status == BluetoothGatt.GATT_SUCCESS) lastReadBytes = c.getValue();
                    if (readLatch != null) readLatch.countDown();
                }

                @Override
                public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value, int status) {
                    if (status == BluetoothGatt.GATT_SUCCESS) lastReadBytes = value;
                    if (readLatch != null) readLatch.countDown();
                }

                @Override
                public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
                    onNotifyBytes(c.getValue());
                }

                @Override
                public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) {
                    onNotifyBytes(value);
                }
            };

            gatt = dev.connectGatt(ctx, false, cb, BluetoothDevice.TRANSPORT_LE);
            if (gatt == null) {
                lastError = "connectGatt returned null";
                return false;
            }
            if (!connectLatch.await(10, TimeUnit.SECONDS) || !gattConnected) {
                lastError = "BLE connect timeout (car/OBD off or out of range)";
                return false;
            }
            if (!servicesLatch.await(8, TimeUnit.SECONDS)) {
                lastError = "BLE service discovery timeout";
                return false;
            }
            if (txChar == null || rxChar == null) {
                lastError = "No UART write/notify GATT characteristics found";
                return false;
            }

            // Enable notifications/indications via CCCD
            gatt.setCharacteristicNotification(rxChar, true);
            BluetoothGattDescriptor cccd = rxChar.getDescriptor(CCCD_UUID);
            if (cccd != null) {
                int props = rxChar.getProperties();
                byte[] enableVal = (props & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0
                        ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                        : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
                descLatch = new CountDownLatch(1);
                cccd.setValue(enableVal);
                if (gatt.writeDescriptor(cccd)) {
                    descLatch.await(3, TimeUnit.SECONDS);
                }
            }
            try { Thread.sleep(150); } catch (InterruptedException ignored) {}
            transportMode = "BLE_GATT";
            return true;
        } catch (Exception e) {
            lastError = "BLE connect err: " + e.getMessage();
            return false;
        }
    }

    private void onNotifyBytes(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return;
        synchronized (rxLock) {
            try {
                rxBuf.write(bytes);
            } catch (Exception ignored) {}
            rxLock.notifyAll();
        }
    }

    private void pickUartCharacteristics(List<BluetoothGattService> services) {
        if (services == null) return;
        JSONArray arr = new JSONArray();

        BluetoothGattCharacteristic bestTx = null;
        BluetoothGattCharacteristic bestRx = null;
        int bestScore = -1;
        String bestSvc = "";

        for (BluetoothGattService svc : services) {
            String su = svc.getUuid().toString().toLowerCase(Locale.ROOT);
            JSONObject so = new JSONObject();
            JSONArray ca = new JSONArray();
            try {
                so.put("uuid", su);
                for (BluetoothGattCharacteristic c : svc.getCharacteristics()) {
                    JSONObject co = new JSONObject();
                    co.put("uuid", c.getUuid().toString().toLowerCase(Locale.ROOT));
                    co.put("props", c.getProperties());
                    ca.put(co);
                }
                so.put("chars", ca);
                arr.put(so);
            } catch (Exception ignored) {}

            if (su.startsWith("00001800") || su.startsWith("00001801") || su.startsWith("0000180a")) continue;

            BluetoothGattCharacteristic svcTx = null;
            BluetoothGattCharacteristic svcRx = null;
            int score = 1;
            if (su.startsWith("0000fff0")) score = 100;
            else if (su.startsWith("0000ffe0")) score = 95;
            else if (su.startsWith("000018f0")) score = 90;
            else if (su.startsWith("6e400001")) score = 85;
            else if (su.startsWith("e7810a71")) score = 80;

            for (BluetoothGattCharacteristic c : svc.getCharacteristics()) {
                String cu = c.getUuid().toString().toLowerCase(Locale.ROOT);
                int p = c.getProperties();
                boolean canWrite = (p & (BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE)) != 0;
                boolean canNotify = (p & (BluetoothGattCharacteristic.PROPERTY_NOTIFY | BluetoothGattCharacteristic.PROPERTY_INDICATE)) != 0;

                if (cu.startsWith("0000fff2") || cu.startsWith("00002af1") || cu.startsWith("6e400002")) {
                    if (canWrite) svcTx = c;
                } else if (cu.startsWith("0000fff1") || cu.startsWith("00002af0") || cu.startsWith("6e400003")) {
                    if (canNotify) svcRx = c;
                } else {
                    if (canWrite && svcTx == null) svcTx = c;
                    if (canNotify && svcRx == null) svcRx = c;
                }
            }
            if (svcTx != null && svcRx != null && score > bestScore) {
                bestScore = score;
                bestTx = svcTx;
                bestRx = svcRx;
                bestSvc = su;
            }
        }
        discoveredServices = arr;
        txChar = bestTx;
        rxChar = bestRx;
        selectedServiceUuid = bestSvc;
        selectedTxUuid = bestTx != null ? bestTx.getUuid().toString().toLowerCase(Locale.ROOT) : "";
        selectedRxUuid = bestRx != null ? bestRx.getUuid().toString().toLowerCase(Locale.ROOT) : "";
    }

    private boolean connectSpp(BluetoothDevice dev) {
        try {
            BluetoothSocket sock = null;
            try {
                sock = dev.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
                sock.connect();
            } catch (Exception e1) {
                safeCloseSocket(sock);
                String msg1 = e1.getMessage() != null ? e1.getMessage().toLowerCase(Locale.ROOT) : "";
                if (msg1.contains("timeout")) {
                    lastError = "SPP connect timeout (car/OBD off or out of range)";
                    return false;
                }
                try {
                    Method m = dev.getClass().getMethod("createRfcommSocket", int.class);
                    sock = (BluetoothSocket) m.invoke(dev, 1);
                    sock.connect();
                } catch (Exception e2) {
                    safeCloseSocket(sock);
                    lastError = "SPP connect failed: " + e2.getMessage();
                    return false;
                }
            }
            sppSocket = sock;
            sppIn = sock.getInputStream();
            sppOut = sock.getOutputStream();
            transportMode = "SPP";
            return true;
        } catch (Exception e) {
            lastError = "SPP error: " + e.getMessage();
            return false;
        }
    }

    private void safeCloseSocket(BluetoothSocket s) {
        if (s != null) {
            try { s.close(); } catch (Exception ignored) {}
        }
    }

    private boolean isRealElmResponse(String r) {
        if (r == null) return false;
        String up = r.toUpperCase(Locale.ROOT);
        return up.contains(">") || up.contains("ELM") || up.contains("OK") || up.contains("V1.") || up.contains("V2.");
    }

    private boolean initElm327() {
        try {
            String r0 = rawCommand("ATZ", 2500);
            if (!isRealElmResponse(r0)) {
                // Retry ATZ once in case adapter just woke up
                r0 = rawCommand("ATZ", 2500);
            }
            if (!isRealElmResponse(r0)) {
                String r1 = rawCommand("ATI", 1500);
                if (!isRealElmResponse(r1)) {
                    lastError = "ELM did not respond (got echo/blank: " + (r0 != null ? r0.trim() : "") + ")";
                    return false;
                }
            }
            rawCommand("ATE0", 1200);
            rawCommand("ATL0", 1200);
            rawCommand("ATS0", 1200);
            rawCommand("ATH0", 1200);
            rawCommand("ATSP0", 1500);
            return true;
        } catch (Exception e) {
            lastError = "ELM init error: " + e.getMessage();
            return false;
        }
    }

    public String rawCommand(String cmd, long timeoutMs) {
        return rawCommand(cmd, "\r", null, false, timeoutMs);
    }

    public String rawCommand(String cmd, String eol, String txPrefix, boolean forceNoResp, long timeoutMs) {
        synchronized (ioLock) {
            if ("BLE_GATT".equals(transportMode)) {
                return rawCommandBle(cmd, eol != null ? eol : "\r", txPrefix, forceNoResp, timeoutMs);
            } else if ("SPP".equals(transportMode)) {
                return rawCommandSpp(cmd, timeoutMs);
            }
            return "";
        }
    }

    private String rawCommandBle(String cmd, String eol, String txPrefix, boolean forceNoResp, long timeoutMs) {
        if (gatt == null || !gattConnected || txChar == null) return "";
        BluetoothGattCharacteristic targetChar = txChar;
        if (txPrefix != null && !txPrefix.isEmpty() && gatt.getServices() != null) {
            String want = txPrefix.toLowerCase(Locale.ROOT);
            for (BluetoothGattService svc : gatt.getServices()) {
                for (BluetoothGattCharacteristic c : svc.getCharacteristics()) {
                    if (c.getUuid().toString().toLowerCase(Locale.ROOT).startsWith(want)) {
                        targetChar = c;
                        break;
                    }
                }
            }
        }
        synchronized (rxLock) {
            rxBuf.reset();
        }
        byte[] payload = (cmd.trim() + eol).getBytes(StandardCharsets.US_ASCII);
        int chunkMax = Math.max(18, Math.min(180, negMtu - 3));
        int wType = (!forceNoResp && (targetChar.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0)
                ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
        targetChar.setWriteType(wType);

        for (int off = 0; off < payload.length; off += chunkMax) {
            int end = Math.min(payload.length, off + chunkMax);
            byte[] slice = Arrays.copyOfRange(payload, off, end);
            writeLatch = new CountDownLatch(1);
            targetChar.setValue(slice);
            boolean started;
            try {
                started = gatt.writeCharacteristic(targetChar);
            } catch (SecurityException e) {
                lastError = "BLE write security err";
                return "";
            }
            if (!started) {
                lastError = "writeCharacteristic returned false for " + targetChar.getUuid();
                return "";
            }
            try {
                writeLatch.await(1500, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {}
        }

        long deadline = System.currentTimeMillis() + timeoutMs;
        synchronized (rxLock) {
            while (System.currentTimeMillis() < deadline && gattConnected) {
                String cur = new String(rxBuf.toByteArray(), StandardCharsets.US_ASCII);
                if (cur.indexOf('>') >= 0) {
                    return cur;
                }
                long rem = deadline - System.currentTimeMillis();
                if (rem <= 0) break;
                try {
                    rxLock.wait(Math.min(rem, 250));
                } catch (InterruptedException ignored) {
                    break;
                }
            }
            return new String(rxBuf.toByteArray(), StandardCharsets.US_ASCII);
        }
    }

    private String rawCommandSpp(String cmd, long timeoutMs) {
        if (sppSocket == null || !sppSocket.isConnected() || sppIn == null || sppOut == null) return "";
        try {
            while (sppIn.available() > 0) sppIn.read();
            sppOut.write((cmd.trim() + "\r").getBytes(StandardCharsets.US_ASCII));
            sppOut.flush();

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] tmp = new byte[256];
            long deadline = System.currentTimeMillis() + timeoutMs;
            while (System.currentTimeMillis() < deadline) {
                if (sppIn.available() > 0) {
                    int n = sppIn.read(tmp);
                    if (n > 0) {
                        out.write(tmp, 0, n);
                        String cur = new String(out.toByteArray(), StandardCharsets.US_ASCII);
                        if (cur.indexOf('>') >= 0) return cur;
                    }
                } else {
                    try { Thread.sleep(20); } catch (InterruptedException ignored) { break; }
                }
            }
            return new String(out.toByteArray(), StandardCharsets.US_ASCII);
        } catch (Exception e) {
            lastError = "SPP IO err: " + e.getMessage();
            initialized = false;
            return "";
        }
    }

    public synchronized void close() {
        initialized = false;
        gattConnected = false;
        if (gatt != null) {
            try { gatt.disconnect(); } catch (Exception ignored) {}
            try { gatt.close(); } catch (Exception ignored) {}
            gatt = null;
        }
        txChar = null;
        rxChar = null;
        if (sppSocket != null) {
            safeCloseSocket(sppSocket);
            sppSocket = null;
        }
        sppIn = null;
        sppOut = null;
        transportMode = "none";
    }
}
