package com.stuckqueuevalley.fokuslah.service

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject

/** Flushes queued blocked-app intercepts from Room to `POST /enforcement/intercepts` (FR-ENF-08). */
@HiltWorker
class InterceptFlushWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted params: WorkerParameters,
    private val tokenStorage: TokenStorage,
    private val enforcementRepository: EnforcementRepository,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        if (tokenStorage.getAccessToken() == null) return Result.success()
        return enforcementRepository.flushIntercepts().fold(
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
        private const val WORK_NAME = "fokuslah_intercept_flush"

        fun enqueue(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = OneTimeWorkRequestBuilder<InterceptFlushWorker>()
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.KEEP,
                request,
            )
        }
    }
}
