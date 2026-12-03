package com.stuckqueuevalley.fokuslah.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Resyncs enforcement state after device reboot (architecture/android.md §6). */
class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            EnforcementSyncWorker.schedulePeriodic(context)
            EnforcementSyncWorker.enqueueImmediate(context)
        }
    }
}
