package com.stuckqueuevalley.fokuslah.data.local

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppCategoryClassifier
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppPresetCategory
import com.stuckqueuevalley.fokuslah.domain.enforcement.SystemAppCategory
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

interface RuntimeExemptPackagesProvider {
    fun getExemptPackages(): Set<String>
    fun getLaunchableApps(): List<LaunchableAppInfo>
}

data class LaunchableAppInfo(
    val packageName: String,
    val label: String,
    val isSystemCritical: Boolean,
    val category: AppPresetCategory? = null,
)

/**
 * Resolves runtime-exempt system-critical packages (BR-ENF-06, architecture/android.md §5):
 * default dialer, SMS, home launcher, active IME, settings, emergency, and Fokuslah itself.
 * Also lists user-launchable apps via MAIN/LAUNCHER intent query (no QUERY_ALL_PACKAGES).
 */
@Singleton
class AndroidRuntimeExemptPackagesProvider @Inject constructor(
    @ApplicationContext private val context: Context,
) : RuntimeExemptPackagesProvider {

    @Volatile
    private var cachedExempt: Pair<Long, Set<String>>? = null

    override fun getExemptPackages(): Set<String> {
        val now = SystemClock.elapsedRealtime()
        val cached = cachedExempt
        if (cached != null && now - cached.first < EXEMPT_CACHE_TTL_MS) {
            return cached.second
        }
        val resolved = resolveExemptPackages()
        cachedExempt = now to resolved
        return resolved
    }

    private fun resolveExemptPackages(): Set<String> {
        val exempt = mutableSetOf<String>()
        exempt.add(context.packageName)
        exempt.addAll(STATIC_CRITICAL_FALLBACK)

        // Default dialer (API 26+)
        runCatching {
            val telecom = context.getSystemService(TelecomManager::class.java)
            telecom?.defaultDialerPackage?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
        }
        runCatching {
            context.packageManager.resolveActivity(Intent(Intent.ACTION_DIAL), PackageManager.MATCH_DEFAULT_ONLY)
                ?.activityInfo?.packageName
                ?.takeIf { it.isNotBlank() }
                ?.let { exempt.add(it) }
        }

        // Default SMS app
        runCatching {
            Telephony.Sms.getDefaultSmsPackage(context)?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
        }

        // Default launcher (HOME)
        runCatching {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            context.packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
                ?.activityInfo?.packageName
                ?.takeIf { it.isNotBlank() }
                ?.let { exempt.add(it) }
        }

        // System Settings (covers non-AOSP OEM Settings packages)
        runCatching {
            context.packageManager.resolveActivity(
                Intent(Settings.ACTION_SETTINGS),
                PackageManager.MATCH_DEFAULT_ONLY,
            )?.activityInfo?.packageName
                ?.takeIf { it.isNotBlank() }
                ?.let { exempt.add(it) }
        }

        // System Clock / Alarm apps (covers OEM clocks that omit Notification.CATEGORY_ALARM)
        for (action in listOf(AlarmClock.ACTION_SHOW_ALARMS, AlarmClock.ACTION_SET_ALARM)) {
            runCatching {
                context.packageManager.queryIntentActivities(
                    Intent(action),
                    PackageManager.MATCH_DEFAULT_ONLY,
                ).forEach { info ->
                    info.activityInfo?.packageName?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
                }
            }
        }

        // Default input method (keyboard)
        runCatching {
            val ime = Settings.Secure.getString(context.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)
            ComponentName.unflattenFromString(ime ?: "")?.packageName
                ?.takeIf { it.isNotBlank() }
                ?.let { exempt.add(it) }
        }

        return exempt
    }

    override fun getLaunchableApps(): List<LaunchableAppInfo> {
        val pm = context.packageManager
        val exempt = getExemptPackages()
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = runCatching {
            pm.queryIntentActivities(intent, PackageManager.MATCH_ALL)
        }.getOrDefault(emptyList())

        val byPackage = LinkedHashMap<String, LaunchableAppInfo>()
        for (info in resolved) {
            val pkg = info.activityInfo?.packageName ?: continue
            if (pkg == context.packageName || byPackage.containsKey(pkg)) continue
            val label = runCatching { info.loadLabel(pm)?.toString() }.getOrNull()
                ?.takeIf { it.isNotBlank() }
                ?: pkg
            val isCritical = pkg in exempt
            val systemCategory = resolveSystemCategory(info.activityInfo?.applicationInfo)
            val category = if (isCritical) null else AppCategoryClassifier.classify(pkg, systemCategory)
            byPackage[pkg] = LaunchableAppInfo(
                packageName = pkg,
                label = label,
                isSystemCritical = isCritical,
                category = category,
            )
        }
        return byPackage.values.sortedBy { it.label.lowercase() }
    }

    @Suppress("DEPRECATION")
    private fun resolveSystemCategory(appInfo: ApplicationInfo?): SystemAppCategory {
        if (appInfo == null) return SystemAppCategory.OTHER
        if ((appInfo.flags and ApplicationInfo.FLAG_IS_GAME) != 0) {
            return SystemAppCategory.GAME
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return when (appInfo.category) {
                ApplicationInfo.CATEGORY_GAME -> SystemAppCategory.GAME
                ApplicationInfo.CATEGORY_SOCIAL -> SystemAppCategory.SOCIAL
                ApplicationInfo.CATEGORY_VIDEO -> SystemAppCategory.VIDEO
                ApplicationInfo.CATEGORY_AUDIO -> SystemAppCategory.AUDIO
                else -> SystemAppCategory.OTHER
            }
        }
        return SystemAppCategory.OTHER
    }

    companion object {
        private const val EXEMPT_CACHE_TTL_MS = 60_000L
        private val STATIC_CRITICAL_FALLBACK = setOf(
            "android",
            "com.android.settings",
            "com.android.systemui",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.android.intentresolver",
            "com.android.phone",
            "com.android.server.telecom",
            "com.android.incallui",
            "com.android.emergency",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.mms",
            "com.google.android.apps.messaging",
            "com.android.apps.messaging",
            "com.android.deskclock",
            "com.google.android.deskclock",
            "com.sec.android.app.clockpackage",
            "com.oneplus.deskclock",
            "com.coloros.alarmclock",
            "com.huawei.deskclock",
            "com.vivo.clock",
            "com.miui.screenshot",
            "com.miui.securitycenter",
            "com.android.screenshot",
            "com.samsung.android.capture",
        )
    }
}
