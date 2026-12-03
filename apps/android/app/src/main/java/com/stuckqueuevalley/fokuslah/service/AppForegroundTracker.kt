package com.stuckqueuevalley.fokuslah.service

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.stuckqueuevalley.fokuslah.domain.companion.ForegroundStateProvider
import com.stuckqueuevalley.fokuslah.domain.companion.OfferNotificationBridge
import java.util.concurrent.atomic.AtomicInteger
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AppForegroundTracker @Inject constructor(
    private val notifier: OfferNotificationBridge,
) : Application.ActivityLifecycleCallbacks, ForegroundStateProvider {

    private val startedCount = AtomicInteger(0)

    override val isForeground: Boolean
        get() = startedCount.get() > 0

    override fun onActivityStarted(activity: Activity) {
        if (startedCount.incrementAndGet() == 1) {
            // App returned to foreground: the in-app CompanionOfferSheet takes over.
            notifier.cancelOffer()
        }
    }

    override fun onActivityStopped(activity: Activity) {
        startedCount.updateAndGet { current -> (current - 1).coerceAtLeast(0) }
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
}
