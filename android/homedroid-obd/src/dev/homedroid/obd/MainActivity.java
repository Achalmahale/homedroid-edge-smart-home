package dev.homedroid.obd;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0B1120"));
        root.setPadding(48, 80, 48, 48);

        TextView title = new TextView(this);
        title.setText("HomeDroid OBD2 Bridge");
        title.setTextColor(Color.WHITE);
        title.setTextSize(22f);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Listening on 127.0.0.1:8131 for Maruti Suzuki Dzire (00:00:00:00:00:00).\nYou can keep this in the background.");
        sub.setTextColor(Color.parseColor("#94A3B8"));
        sub.setTextSize(14f);
        sub.setPadding(0, 24, 0, 0);
        root.addView(sub);

        setContentView(root);

        if (Build.VERSION.SDK_INT >= 31) {
            if (checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{
                        Manifest.permission.BLUETOOTH_CONNECT,
                        Manifest.permission.BLUETOOTH_SCAN
                }, 101);
            }
        }
        startForegroundService(new Intent(this, ObdBridgeService.class));
    }
}
