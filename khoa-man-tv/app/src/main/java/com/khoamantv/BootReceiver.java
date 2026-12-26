package com.khoamantv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Chạy lại sau khi TV khởi động hoặc cập nhật ứng dụng. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            TvService.start(context);
        }
    }
}
