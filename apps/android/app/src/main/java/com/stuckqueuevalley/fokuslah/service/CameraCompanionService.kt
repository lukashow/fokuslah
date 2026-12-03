package com.stuckqueuevalley.fokuslah.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.stuckqueuevalley.fokuslah.MainActivity
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.camera.CameraCompanionPipeline
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringController
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Foreground service (`foregroundServiceType="camera"`) that keeps CameraX + MediaPipe hand
 * detection alive while acting as the camera companion (FR-AND-12, ADR 0022).
 *
 * Stops the camera and companion socket when the user taps Stop, the bound session ends,
 * or the companion token is revoked.
 */
@AndroidEntryPoint
class CameraCompanionService : LifecycleService() {

    @Inject lateinit var companionSocket: CompanionSocket
    @Inject lateinit var monitoringController: CompanionMonitoringController
    @Inject lateinit var cameraPipeline: CameraCompanionPipeline

    private var connectionObserver: Job? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        if (intent?.action == ACTION_STOP) {
            stopCompanionAndSelf()
            return START_NOT_STICKY
        }

        val hasCamera = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.CAMERA,
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasCamera) {
            stopSelf()
            return START_NOT_STICKY
        }

        ensureChannel()
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        monitoringController.setServiceRunning(true)
        cameraPipeline.start(this)

        if (connectionObserver == null) {
            connectionObserver = lifecycleScope.launch {
                companionSocket.state.collect { state ->
                    if (state is CompanionConnectionState.Disconnected ||
                        state is CompanionConnectionState.Failed
                    ) {
                        stopCompanionAndSelf()
                    }
                }
            }
        }

        return START_NOT_STICKY
    }

    override fun onDestroy() {
        connectionObserver?.cancel()
        connectionObserver = null
        cameraPipeline.stop()
        monitoringController.setServiceRunning(false)
        super.onDestroy()
    }

    private fun stopCompanionAndSelf() {
        cameraPipeline.stop()
        companionSocket.disconnect()
        monitoringController.reset()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun ensureChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.companion_service_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.companion_service_channel_desc)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            REQUEST_OPEN,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val stopIntent = Intent(this, CameraCompanionService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            REQUEST_STOP,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_tabler_camera)
            .setContentTitle(getString(R.string.companion_service_title))
            .setContentText(getString(R.string.companion_service_body))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openPending)
            .addAction(
                R.drawable.ic_tabler_player_stop,
                getString(R.string.companion_stop),
                stopPending,
            )
            .build()
    }

    companion object {
        const val CHANNEL_ID = "camera_companion"
        const val NOTIFICATION_ID = 8601
        const val ACTION_START = "com.stuckqueuevalley.fokuslah.ACTION_START_CAMERA_COMPANION"
        const val ACTION_STOP = "com.stuckqueuevalley.fokuslah.ACTION_STOP_CAMERA_COMPANION"
        private const val REQUEST_OPEN = 8601
        private const val REQUEST_STOP = 8602

        fun start(context: Context) {
            val hasCamera = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.CAMERA,
            ) == PackageManager.PERMISSION_GRANTED
            if (!hasCamera) return
            val intent = Intent(context, CameraCompanionService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            runCatching {
                context.stopService(Intent(context, CameraCompanionService::class.java))
            }
        }
    }
}
