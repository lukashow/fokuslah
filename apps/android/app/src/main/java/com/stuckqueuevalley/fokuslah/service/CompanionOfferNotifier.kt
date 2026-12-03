package com.stuckqueuevalley.fokuslah.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.companion.ActiveCompanionOffer
import com.stuckqueuevalley.fokuslah.domain.companion.OfferNotificationBridge
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CompanionOfferNotifier @Inject constructor(
    @ApplicationContext private val context: Context,
) : OfferNotificationBridge {

    private val lock = Any()
    private var shownOfferId: UUID? = null

    override fun showOffer(offer: ActiveCompanionOffer, remainingMs: Long) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        ensureChannel()

        val openIntent = buildActivityIntent(offer, autoAccept = false)
        val openPendingIntent = PendingIntent.getActivity(
            context,
            REQUEST_OPEN,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val acceptIntent = buildActivityIntent(offer, autoAccept = true)
        val acceptPendingIntent = PendingIntent.getActivity(
            context,
            REQUEST_ACCEPT,
            acceptIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val dismissIntent = Intent(context, CompanionOfferDismissReceiver::class.java).apply {
            action = ACTION_DISMISS_OFFER
            putExtra(EXTRA_OFFER_ID, offer.offerId.toString())
        }
        val dismissPendingIntent = PendingIntent.getBroadcast(
            context,
            REQUEST_DISMISS,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_tabler_camera)
            .setContentTitle(context.getString(R.string.companion_offer_title))
            .setContentText(context.getString(R.string.companion_offer_body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setAutoCancel(true)
            .setTimeoutAfter(remainingMs.coerceAtLeast(1_000L))
            .setContentIntent(openPendingIntent)
            .addAction(
                R.drawable.ic_tabler_check,
                context.getString(R.string.companion_offer_accept),
                acceptPendingIntent,
            )
            .addAction(
                R.drawable.ic_tabler_x,
                context.getString(R.string.companion_offer_dismiss),
                dismissPendingIntent,
            )
            .build()

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
            synchronized(lock) {
                shownOfferId = offer.offerId
            }
        } catch (_: SecurityException) {
            // Permission may be revoked concurrently on Android 13+.
        }
    }

    override fun cancelOffer(offerId: UUID?) {
        val shouldCancel = synchronized(lock) {
            val match = offerId == null || shownOfferId == null || shownOfferId == offerId
            if (match) {
                shownOfferId = null
            }
            match
        }
        if (shouldCancel) {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
        }
    }

    private fun buildActivityIntent(offer: ActiveCompanionOffer, autoAccept: Boolean): Intent =
        Intent(context, CompanionOfferLaunchActivity::class.java).apply {
            putExtra(EXTRA_OFFER_ID, offer.offerId.toString())
            putExtra(EXTRA_EXPIRES_AT, offer.expiresAt.toString())
            offer.focusSessionId?.let { putExtra(EXTRA_FOCUS_SESSION_ID, it.toString()) }
            putExtra(EXTRA_AUTO_ACCEPT, autoAccept)
        }

    private fun ensureChannel() {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.companion_offer_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = context.getString(R.string.companion_offer_channel_desc)
        }
        manager.createNotificationChannel(channel)
    }

    companion object {
        const val CHANNEL_ID = "companion_offers"
        const val NOTIFICATION_ID = 8501
        const val ACTION_DISMISS_OFFER = "com.stuckqueuevalley.fokuslah.ACTION_DISMISS_COMPANION_OFFER"
        const val EXTRA_OFFER_ID = "companion_offer_id"
        const val EXTRA_EXPIRES_AT = "companion_offer_expires_at"
        const val EXTRA_FOCUS_SESSION_ID = "companion_offer_focus_session_id"
        const val EXTRA_AUTO_ACCEPT = "companion_offer_auto_accept"

        private const val REQUEST_OPEN = 8501
        private const val REQUEST_ACCEPT = 8502
        private const val REQUEST_DISMISS = 8503
    }
}
