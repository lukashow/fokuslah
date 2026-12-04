package com.stuckqueuevalley.fokuslah.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStorage
import com.stuckqueuevalley.fokuslah.data.local.RuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.ui.block.BlockActivity
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Observes `TYPE_WINDOW_STATE_CHANGED` and blocks foreground packages outside
 * blocks packages in `blockedPackages \ systemCritical` while an unexpired enforcement lease is active
 * (FR-ENF-06, FR-AND-04, AC-AND-01/03/04, AC-ENF-09).
 */
@AndroidEntryPoint
class FokuslahAccessibilityService : AccessibilityService() {

    @Inject lateinit var stateStore: EnforcementStateStorage
    @Inject lateinit var exemptProvider: RuntimeExemptPackagesProvider
    @Inject lateinit var enforcementRepository: EnforcementRepository

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onServiceConnected() {
        super.onServiceConnected()
        _connected.value = true
        // Immediately hydrate persisted state from DataStore after process death (AC-AND-03).
        scope.launch {
            stateStore.getCurrent()
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        val state = stateStore.getHydratedOrNull() ?: return
        val nowMs = System.currentTimeMillis()
        val exempt = exemptProvider.getExemptPackages()

        if (!AllowedApps.shouldBlockPackage(pkg, state, exempt, nowMs)) return

        val blockIntent = BlockActivity.createIntent(
            context = this,
            blockedPackage = pkg,
            focusEndsAtEpochMs = state.focusEndsAtEpochMs,
            dailyLockOnly = !state.focusLockActive && state.dailyLockActive,
        )
        performGlobalAction(GLOBAL_ACTION_HOME)
        Handler(Looper.getMainLooper()).postDelayed({
            runCatching { startActivity(blockIntent) }
        }, 200L)

        scope.launch {
            val queued = enforcementRepository.enqueueIntercept(pkg, nowMs)
            if (queued) {
                InterceptFlushWorker.enqueue(applicationContext)
            }
        }
    }

    override fun onInterrupt() {
        // No continuous feedback stream to interrupt.
    }

    override fun onUnbind(intent: Intent?): Boolean {
        _connected.value = false
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        _connected.value = false
        super.onDestroy()
        scope.cancel()
    }

    companion object {
        private val _connected = MutableStateFlow(false)
        val connectedFlow: StateFlow<Boolean> = _connected.asStateFlow()
        val isServiceConnected: Boolean get() = _connected.value
    }
}
