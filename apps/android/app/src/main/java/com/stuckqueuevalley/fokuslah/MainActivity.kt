package com.stuckqueuevalley.fokuslah

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import com.stuckqueuevalley.fokuslah.service.CompanionOfferNotifier
import com.stuckqueuevalley.fokuslah.ui.navigation.FokuslahNavHost
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import dagger.hilt.android.AndroidEntryPoint
import java.time.OffsetDateTime
import java.util.UUID
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject lateinit var companionOfferCoordinator: CompanionOfferCoordinator

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleOfferIntent(intent)
        enableEdgeToEdge()
        setContent {
            FokuslahTheme {
                FokuslahNavHost()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOfferIntent(intent)
    }

    private fun handleOfferIntent(intent: Intent?) {
        if (intent == null) return
        val offerId = intent.getStringExtra(CompanionOfferNotifier.EXTRA_OFFER_ID)
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
            ?: return
        val expiresAt = intent.getStringExtra(CompanionOfferNotifier.EXTRA_EXPIRES_AT)
            ?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }
            ?: return
        val focusSessionId = intent.getStringExtra(CompanionOfferNotifier.EXTRA_FOCUS_SESSION_ID)
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        val autoAccept = intent.getBooleanExtra(CompanionOfferNotifier.EXTRA_AUTO_ACCEPT, false)

        intent.removeExtra(CompanionOfferNotifier.EXTRA_OFFER_ID)
        intent.removeExtra(CompanionOfferNotifier.EXTRA_EXPIRES_AT)
        intent.removeExtra(CompanionOfferNotifier.EXTRA_FOCUS_SESSION_ID)
        intent.removeExtra(CompanionOfferNotifier.EXTRA_AUTO_ACCEPT)

        companionOfferCoordinator.onOfferFromIntent(
            offerId = offerId,
            expiresAt = expiresAt,
            focusSessionId = focusSessionId,
            autoAccept = autoAccept,
        )
    }
}
