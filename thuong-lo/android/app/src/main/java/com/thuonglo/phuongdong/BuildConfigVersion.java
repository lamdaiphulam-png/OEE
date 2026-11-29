package com.thuonglo.phuongdong;

import android.content.Context;
import android.content.pm.PackageManager;

final class BuildConfigVersion {
    private BuildConfigVersion() {}

    static String name(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "1";
        }
    }
}
