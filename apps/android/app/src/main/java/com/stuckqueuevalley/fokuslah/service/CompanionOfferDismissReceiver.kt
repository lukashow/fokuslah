package com.stuckqueuevalley.fokuslah.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import dagger.hilt.android.AndroidEntryPoint
import java.util.UUID
import javax.inject.Inject

@AndroidEntryPoint
class CompanionOfferDismissReceiver : BroadcastReceiver() {

    @Inject
    lateinit var coordinator: CompanionOfferCoordinator

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != CompanionOfferNotifier.ACTION_DISMISS_OFFER) return
        val offerId = intent.getStringExtra(CompanionOfferNotifier.EXTRA_OFFER_ID)
            ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        coordinator.dismissLocal(offerId)
    }
}
