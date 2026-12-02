package com.stuckqueuevalley.fokuslah

import android.app.Application
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.data.realtime.DeviceSocketClient
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringController
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import com.stuckqueuevalley.fokuslah.service.AppForegroundTracker
import com.stuckqueuevalley.fokuslah.service.CameraCompanionService
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltAndroidApp
class FokuslahApp : Application() {

    @Inject lateinit var foregroundTracker: AppForegroundTracker
    @Inject lateinit var tokenStorage: TokenStorage
    @Inject lateinit var deviceIdStorage: DeviceIdStorage
    @Inject lateinit var deviceSocketClient: DeviceSocketClient
    @Inject lateinit var companionSocket: CompanionSocket
    @Inject lateinit var companionOfferCoordinator: CompanionOfferCoordinator
    @Inject lateinit var companionMonitoringController: CompanionMonitoringController

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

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
        appScope.launch {
            var lastConnectedDeviceId: String? = null
            combine(tokenStorage.accessToken, deviceIdStorage.deviceId) { token, deviceId ->
                token to deviceId
            }
                .distinctUntilChanged()
                .collect { (token, deviceId) ->
                    if (token != null) {
                        val forceReconnect = deviceId != null && deviceId != lastConnectedDeviceId
                        lastConnectedDeviceId = deviceId
                        deviceSocketClient.connect(forceReconnect = forceReconnect)
                    } else {
                        lastConnectedDeviceId = null
                        CameraCompanionService.stop(this@FokuslahApp)
                        deviceSocketClient.disconnect()
                        companionSocket.disconnect()
                        companionMonitoringController.reset()
                        companionOfferCoordinator.clearAll()
                    }
                }
        }
    }
}
