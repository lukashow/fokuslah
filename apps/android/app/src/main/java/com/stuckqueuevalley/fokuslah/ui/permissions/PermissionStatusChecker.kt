package com.stuckqueuevalley.fokuslah.ui.permissions

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.stuckqueuevalley.fokuslah.service.FokuslahAccessibilityService
import com.stuckqueuevalley.fokuslah.service.FokuslahNotificationListener

data class PermissionStatuses(
    val accessibilityEnabled: Boolean,
    val notificationListenerEnabled: Boolean,
    val postNotificationsGranted: Boolean,
    val batteryOptimizationIgnored: Boolean,
)

object PermissionStatusChecker {
    fun check(context: Context): PermissionStatuses = PermissionStatuses(
        accessibilityEnabled = isAccessibilityEnabled(context),
        notificationListenerEnabled = isNotificationListenerEnabled(context),
        postNotificationsGranted = isPostNotificationsGranted(context),
        batteryOptimizationIgnored = isBatteryOptimizationIgnored(context),
    )

    fun isAccessibilityEnabled(context: Context): Boolean {
        if (!FokuslahAccessibilityService.isServiceConnected) return false
        val masterEnabled = Settings.Secure.getInt(
            context.contentResolver,
            Settings.Secure.ACCESSIBILITY_ENABLED,
            0,
        ) == 1
        if (!masterEnabled) return false
        val expected = ComponentName(context, FokuslahAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
        )
        return matchesComponent(enabled, expected)
    }

    fun isNotificationListenerEnabled(context: Context): Boolean {
        val expected = ComponentName(context, FokuslahNotificationListener::class.java)
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners",
        )
        return matchesComponent(enabled, expected)
    }

    internal fun matchesComponent(enabledList: String?, expected: ComponentName): Boolean {
        if (enabledList.isNullOrBlank()) return false
        return enabledList.split(':').any { entry ->
            val trimmed = entry.trim()
            if (trimmed.isEmpty()) return@any false
            val parsed = ComponentName.unflattenFromString(trimmed)
            if (parsed != null) {
                parsed == expected
            } else {
                trimmed.equals(expected.flattenToString(), ignoreCase = true) ||
                    trimmed.equals(expected.flattenToShortString(), ignoreCase = true)
            }
        }
    }

    fun isPostNotificationsGranted(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun isBatteryOptimizationIgnored(context: Context): Boolean {
        val pm = context.getSystemService(PowerManager::class.java) ?: return false
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }
}
