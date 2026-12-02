package com.stuckqueuevalley.fokuslah.service

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import com.stuckqueuevalley.fokuslah.MainActivity
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import dagger.hilt.android.AndroidEntryPoint
import java.time.OffsetDateTime
import java.util.UUID
import javax.inject.Inject

/**
 * Non-exported notification entry activity so external apps cannot forge Companion Offer
 * extras against the exported launcher [MainActivity].
 */
@AndroidEntryPoint
class CompanionOfferLaunchActivity : ComponentActivity() {

    @Inject lateinit var companionOfferCoordinator: CompanionOfferCoordinator

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val offerId = intent.getStringExtra(CompanionOfferNotifier.EXTRA_OFFER_ID)
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        val expiresAt = intent.getStringExtra(CompanionOfferNotifier.EXTRA_EXPIRES_AT)
            ?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }
        val focusSessionId = intent.getStringExtra(CompanionOfferNotifier.EXTRA_FOCUS_SESSION_ID)
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        val autoAccept = intent.getBooleanExtra(CompanionOfferNotifier.EXTRA_AUTO_ACCEPT, false)

        if (offerId != null && expiresAt != null) {
            companionOfferCoordinator.onOfferFromIntent(
                offerId = offerId,
                expiresAt = expiresAt,
                focusSessionId = focusSessionId,
                autoAccept = autoAccept,
            )
        }

        startActivity(
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
        )
        finish()
    }
}
