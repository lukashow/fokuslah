package com.stuckqueuevalley.fokuslah.data.local

import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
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

    override fun getExemptPackages(): Set<String> {
        val exempt = mutableSetOf<String>()
        exempt.add(context.packageName)
        exempt.addAll(STATIC_CRITICAL_FALLBACK)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching {
                val roleManager = context.getSystemService(RoleManager::class.java)
                val roles = listOf(
                    RoleManager.ROLE_DIALER,
                    RoleManager.ROLE_SMS,
                    RoleManager.ROLE_HOME,
                    RoleManager.ROLE_EMERGENCY,
                )
                for (role in roles) {
                    if (roleManager?.isRoleAvailable(role) == true) {
                        @Suppress("DEPRECATION")
                        val pm = context.packageManager
                        val intent = when (role) {
                            RoleManager.ROLE_HOME -> Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                            RoleManager.ROLE_DIALER -> Intent(Intent.ACTION_DIAL)
                            else -> null
                        }
                        if (intent != null) {
                            pm.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
                                ?.activityInfo?.packageName
                                ?.let { exempt.add(it) }
                        }
                    }
                }
            }
        }

        // Default dialer (API 26+)
        runCatching {
            val telecom = context.getSystemService(TelecomManager::class.java)
            telecom?.defaultDialerPackage?.takeIf { it.isNotBlank() }?.let { exempt.add(it) }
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
            byPackage[pkg] = LaunchableAppInfo(
                packageName = pkg,
                label = label,
                isSystemCritical = pkg in exempt,
            )
        }
        return byPackage.values.sortedBy { it.label.lowercase() }
    }

    companion object {
        private val STATIC_CRITICAL_FALLBACK = setOf(
            "com.android.settings",
            "com.android.systemui",
            "com.android.phone",
            "com.android.emergency",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.mms",
            "com.google.android.apps.messaging",
        )
    }
}
