package com.stuckqueuevalley.fokuslah.service

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import java.util.concurrent.TimeUnit

/**
 * WorkManager sync worker for Android enforcement state (architecture/android.md §5):
 * - Periodic 15-minute refresh while authenticated.
 * - One-shot immediate sync triggered by FCM `ENFORCEMENT_SYNC` or `BOOT_COMPLETED`.
 */
@HiltWorker
class EnforcementSyncWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted params: WorkerParameters,
    private val tokenStorage: TokenStorage,
    private val enforcementRepository: EnforcementRepository,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        if (tokenStorage.getAccessToken() == null) return Result.success()
        val syncResult = enforcementRepository.syncState()
        return syncResult.fold(
            onSuccess = { Result.success() },
            onFailure = { error ->
                if (error is EnforcementApiException && (error.httpCode == 404 || error.httpCode == 401)) {
                    Result.success()
                } else {
                    Result.retry()
                }
            },
        )
    }

    companion object {
        private const val PERIODIC_WORK_NAME = "fokuslah_enforcement_periodic_sync"
        private const val IMMEDIATE_WORK_NAME = "fokuslah_enforcement_immediate_sync"

        fun schedulePeriodic(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<EnforcementSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        fun enqueueImmediate(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = OneTimeWorkRequestBuilder<EnforcementSyncWorker>()
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request,
            )
        }

        fun cancelAll(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(PERIODIC_WORK_NAME)
            WorkManager.getInstance(context).cancelUniqueWork(IMMEDIATE_WORK_NAME)
        }
    }
}
