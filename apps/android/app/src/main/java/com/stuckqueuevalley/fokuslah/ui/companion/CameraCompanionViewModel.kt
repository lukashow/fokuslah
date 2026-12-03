package com.stuckqueuevalley.fokuslah.ui.companion

import android.content.Context
import androidx.camera.core.Preview
import androidx.lifecycle.ViewModel
import com.stuckqueuevalley.fokuslah.camera.CameraCompanionPipeline
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringController
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringState
import com.stuckqueuevalley.fokuslah.service.CameraCompanionService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.StateFlow
import javax.inject.Inject

@HiltViewModel
class CameraCompanionViewModel @Inject constructor(
    private val companionSocket: CompanionSocket,
    private val monitoringController: CompanionMonitoringController,
    private val cameraPipeline: CameraCompanionPipeline,
) : ViewModel() {

    val connectionState: StateFlow<CompanionConnectionState> = companionSocket.state
    val monitoringState: StateFlow<CompanionMonitoringState> = monitoringController.state

    fun startService(context: Context) {
        CameraCompanionService.start(context)
    }

    fun startCalibration() {
        monitoringController.startCalibration()
    }

    fun cancelCalibration() {
        monitoringController.cancelCalibration()
    }

    fun togglePreview() {
        val next = !monitoringController.state.value.previewEnabled
        monitoringController.setPreviewEnabled(next)
        if (!next) {
            cameraPipeline.setPreviewSurfaceProvider(null)
        }
    }

    fun attachPreview(provider: Preview.SurfaceProvider) {
        cameraPipeline.setPreviewSurfaceProvider(provider)
    }

    fun detachPreview() {
        cameraPipeline.setPreviewSurfaceProvider(null)
    }

    fun stopCompanion(context: Context) {
        cameraPipeline.setPreviewSurfaceProvider(null)
        CameraCompanionService.stop(context)
        companionSocket.disconnect()
        monitoringController.reset()
    }
}
