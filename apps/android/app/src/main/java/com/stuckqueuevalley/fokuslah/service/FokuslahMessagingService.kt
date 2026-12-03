package com.stuckqueuevalley.fokuslah.service

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.stuckqueuevalley.fokuslah.data.api.DeviceRepository
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import javax.inject.Inject

@AndroidEntryPoint
class FokuslahMessagingService : FirebaseMessagingService() {

    @Inject lateinit var deviceRepository: DeviceRepository
    @Inject lateinit var enforcementRepository: EnforcementRepository
    @Inject lateinit var deviceIdStore: DeviceIdStorage
    @Inject lateinit var tokenStorage: TokenStorage
    @Inject lateinit var companionOfferCoordinator: CompanionOfferCoordinator

    private val scope = CoroutineScope(SupervisorJob())

    override fun onNewToken(token: String) {
        scope.launch {
            val deviceId = deviceIdStore.get() ?: return@launch
            deviceRepository.updateFcmToken(deviceId, token)
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        val type = data["type"] ?: return
        if (type == TYPE_ENFORCEMENT_SYNC) {
            val isAuthenticated = runBlocking { tokenStorage.getAccessToken() != null }
            if (!isAuthenticated) return
            // FR-ENF-03: fetch fresh state immediately and schedule WorkManager retry backup.
            scope.launch {
                val result = enforcementRepository.syncState()
                if (result.isFailure) {
                    EnforcementSyncWorker.enqueueImmediate(applicationContext)
                }
            }
            return
        }
        if (type == CompanionOfferCoordinator.TYPE_COMPANION_OFFER) {
            val isAuthenticated = runBlocking { tokenStorage.getAccessToken() != null }
            if (!isAuthenticated) return
        }
        if (companionOfferCoordinator.onFcmData(data)) return
        Log.d(TAG, "FCM data message: type=$type")
    }

    override fun onDestroy() {
        super.onDestroy()
        scope.cancel()
    }

    companion object {
        private const val TAG = "FokuslahFCM"
        const val TYPE_ENFORCEMENT_SYNC = "ENFORCEMENT_SYNC"
    }
}
