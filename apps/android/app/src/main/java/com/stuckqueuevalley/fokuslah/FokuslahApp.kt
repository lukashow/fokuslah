package com.stuckqueuevalley.fokuslah

import android.app.Application
import android.util.Log
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.data.realtime.DeviceSocketClient
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringController
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import com.stuckqueuevalley.fokuslah.service.AppForegroundTracker
import com.stuckqueuevalley.fokuslah.service.CameraCompanionService
import com.stuckqueuevalley.fokuslah.service.EnforcementSyncWorker
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltAndroidApp
class FokuslahApp : Application(), Configuration.Provider {

    @Inject lateinit var workerFactory: HiltWorkerFactory
    @Inject lateinit var foregroundTracker: AppForegroundTracker
    @Inject lateinit var tokenStorage: TokenStorage
    @Inject lateinit var deviceIdStorage: DeviceIdStorage
    @Inject lateinit var deviceSocketClient: DeviceSocketClient
    @Inject lateinit var companionSocket: CompanionSocket
    @Inject lateinit var companionOfferCoordinator: CompanionOfferCoordinator
    @Inject lateinit var companionMonitoringController: CompanionMonitoringController
    @Inject lateinit var enforcementRepository: EnforcementRepository

    private val exceptionHandler = CoroutineExceptionHandler { _, throwable ->
        Log.e(TAG, "Unhandled coroutine exception in FokuslahApp", throwable)
    }
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO + exceptionHandler)

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(workerFactory)
            .build()

    override fun onCreate() {
        super.onCreate()
        registerActivityLifecycleCallbacks(foregroundTracker)

        appScope.launch {
            deviceSocketClient.offers.collect { offer ->
                companionOfferCoordinator.onOffer(offer)
            }
        }
        appScope.launch {
            deviceSocketClient.offerClosures.collect { closed ->
                companionOfferCoordinator.onOfferClosed(closed)
            }
        }
        if (BuildConfig.ENABLE_APP_BLOCKING) {
            appScope.launch {
                deviceSocketClient.enforcementStates.collect { pushed ->
                    enforcementRepository.applyPushedState(pushed)
                }
            }
        }
        appScope.launch {
            var lastConnectedDeviceId: String? = null
            var hasAuthenticated = false
            combine(tokenStorage.accessToken, deviceIdStorage.deviceId) { token, deviceId ->
                token to deviceId
            }
                .distinctUntilChanged()
                .collect { (token, deviceId) ->
                    if (token != null) {
                        hasAuthenticated = true
                        val forceReconnect = deviceId != null && deviceId != lastConnectedDeviceId
                        lastConnectedDeviceId = deviceId
                        runCatching { deviceSocketClient.connect(forceReconnect = forceReconnect) }
                            .onFailure { Log.w(TAG, "Failed to connect device socket", it) }
                        if (BuildConfig.ENABLE_APP_BLOCKING) {
                            runCatching { EnforcementSyncWorker.schedulePeriodic(this@FokuslahApp) }
                                .onFailure { Log.w(TAG, "Failed to schedule enforcement sync", it) }
                            runCatching { enforcementRepository.syncState() }
                                .onFailure { Log.w(TAG, "Failed to sync enforcement state", it) }
                        }
                    } else if (hasAuthenticated) {
                        hasAuthenticated = false
                        lastConnectedDeviceId = null
                        runCatching { CameraCompanionService.stop(this@FokuslahApp) }
                            .onFailure { Log.w(TAG, "Failed to stop camera companion service", it) }
                        if (BuildConfig.ENABLE_APP_BLOCKING) {
                            runCatching { EnforcementSyncWorker.cancelAll(this@FokuslahApp) }
                                .onFailure { Log.w(TAG, "Failed to cancel enforcement sync", it) }
                        }
                        runCatching { deviceSocketClient.disconnect() }
                        runCatching { companionSocket.disconnect() }
                        runCatching { companionMonitoringController.reset() }
                        runCatching { companionOfferCoordinator.clearAll() }
                        runCatching { enforcementRepository.clearLocalData() }
                            .onFailure { Log.w(TAG, "Failed to clear enforcement local data", it) }
                    }
                }
        }
    }

    companion object {
        private const val TAG = "FokuslahApp"
    }
}
