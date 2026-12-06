package com.stuckqueuevalley.fokuslah.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStorage
import com.stuckqueuevalley.fokuslah.data.local.RuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Notification suppression service (BR-ENF-11, FR-ENF-07, FR-AND-14, AC-AND-02).
 *
 * Uses OS `snoozeNotification(key, durationMs)` ONLY during an active, unexpired focus lock
 * with `suppressNotifications = true`. Never inspects notification content/extras, never cancels,
 * never copies/reposts, never tracks a held count, and never alters system sound/DND settings.
 * When focus lock ends, unlocks, or expires, stops issuing/renewing snoozes so Android redelivers
 * originals automatically.
 */
@AndroidEntryPoint
class FokuslahNotificationListener : NotificationListenerService() {

    @Inject lateinit var stateStore: EnforcementStateStorage
    @Inject lateinit var exemptProvider: RuntimeExemptPackagesProvider

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onListenerConnected() {
        super.onListenerConnected()
        scope.launch {
            stateStore.getCurrent()
            sweepActiveNotifications()
        }
        scope.launch {
            stateStore.state.collect { state ->
                if (state != null && state.androidActive && state.focusLockActive && state.suppressNotifications) {
                    sweepActiveNotifications()
                }
            }
        }
    }

    private fun sweepActiveNotifications() {
        val active = runCatching { activeNotifications }.getOrNull() ?: return
        for (sbn in active) {
            evaluateAndSnooze(sbn)
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        evaluateAndSnooze(sbn)
    }

    internal fun evaluateAndSnooze(sbn: StatusBarNotification) {
        val state = stateStore.getHydratedOrNull() ?: return
        val pkg = sbn.packageName ?: return
        val notification = sbn.notification
        // Never snooze urgent full-screen / insistent alarm or call notifications even if an OEM
        // clock or dialer omits Notification.CATEGORY_ALARM / CATEGORY_CALL.
        if (notification != null && isStructuralAlarmOrCall(notification)) return
        val category = notification?.category
        val snoozeMs = AllowedApps.computeNotificationSnoozeMs(
            packageName = pkg,
            category = category,
            state = state,
            runtimeExemptPackages = exemptProvider.getExemptPackages(),
            nowEpochMs = System.currentTimeMillis(),
        ) ?: return

        runCatching {
            snoozeNotification(sbn.key, snoozeMs)
        }
    }

    private fun isStructuralAlarmOrCall(notification: Notification): Boolean =
        notification.fullScreenIntent != null ||
            (notification.flags and Notification.FLAG_INSISTENT) != 0

    override fun onDestroy() {
        super.onDestroy()
        scope.cancel()
    }
}
