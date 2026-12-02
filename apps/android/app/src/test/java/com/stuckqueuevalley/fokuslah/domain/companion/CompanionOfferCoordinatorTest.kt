package com.stuckqueuevalley.fokuslah.domain.companion

import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

private class FakeOfferNotifier : OfferNotificationBridge {
    val shown = mutableListOf<ActiveCompanionOffer>()
    val cancelled = mutableListOf<UUID?>()

    override fun showOffer(offer: ActiveCompanionOffer, remainingMs: Long) {
        shown += offer
    }

    override fun cancelOffer(offerId: UUID?) {
        cancelled += offerId
    }
}

private class FakeForegroundState(override var isForeground: Boolean) : ForegroundStateProvider

@OptIn(ExperimentalCoroutinesApi::class)
class CompanionOfferCoordinatorTest {

    private val baseNowMs = Instant.parse("2026-12-03T10:00:00Z").toEpochMilli()

    private fun createCoordinator(
        scope: TestScope,
        isForeground: Boolean,
        notifier: FakeOfferNotifier = FakeOfferNotifier(),
    ): Pair<CompanionOfferCoordinator, FakeOfferNotifier> {
        val coordinator = CompanionOfferCoordinator(
            notifier = notifier,
            foregroundState = FakeForegroundState(isForeground),
            clock = EpochClock { baseNowMs + scope.testScheduler.currentTime },
            scope = scope,
        )
        return coordinator to notifier
    }

    private fun offsetAt(offsetSeconds: Long): OffsetDateTime =
        Instant.ofEpochMilli(baseNowMs + offsetSeconds * 1_000L).atOffset(ZoneOffset.UTC)

    @Test
    fun backgroundFcmOfferShowsNotificationAndOfferClosedCancelsIt() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = false)
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")

        val handled = coordinator.onFcmData(
            mapOf(
                "type" to CompanionOfferCoordinator.TYPE_COMPANION_OFFER,
                "offerId" to offerId.toString(),
                "expiresAt" to offsetAt(120).toString(),
            ),
        )

        assertTrue(handled)
        assertEquals(offerId, coordinator.activeOffer.value?.offerId)
        assertEquals(1, notifier.shown.size)

        coordinator.onOfferClosed(
            RealtimeCompanionOfferClosed(
                deviceId = null,
                offerId = offerId,
                reason = RealtimeCompanionOfferClosed.Reason.CANCELLED,
            ),
        )

        assertNull(coordinator.activeOffer.value)
        assertEquals(listOf<UUID?>(offerId), notifier.cancelled)
    }

    @Test
    fun foregroundSocketOfferShowsInAppWithoutNotification() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = true)
        val offerId = UUID.fromString("22222222-2222-4222-8222-222222222222")

        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(60),
                focusSessionId = null,
                offerId = offerId,
            ),
        )

        assertEquals(offerId, coordinator.activeOffer.value?.offerId)
        assertTrue(notifier.shown.isEmpty())

        coordinator.dismissLocal(offerId)
    }

    @Test
    fun offerAutoDismissesWhenExpiresAtPasses() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = false)
        val offerId = UUID.fromString("33333333-3333-4333-8333-333333333333")

        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(10),
                focusSessionId = null,
                offerId = offerId,
            ),
        )
        assertEquals(offerId, coordinator.activeOffer.value?.offerId)

        advanceTimeBy(9_999L)
        runCurrent()
        assertEquals(offerId, coordinator.activeOffer.value?.offerId)

        advanceTimeBy(1L)
        runCurrent()
        assertNull(coordinator.activeOffer.value)
        assertEquals(listOf<UUID?>(offerId), notifier.cancelled)
    }

    @Test
    fun ignoresAlreadyExpiredOffersAndUnknownFcmTypes() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = false)
        val offerId = UUID.fromString("44444444-4444-4444-8444-444444444444")

        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(-5),
                focusSessionId = null,
                offerId = offerId,
            ),
        )
        assertNull(coordinator.activeOffer.value)
        assertTrue(notifier.shown.isEmpty())
        assertFalse(coordinator.onFcmData(mapOf("type" to "other:event")))
    }

    @Test
    fun intentWithAutoAcceptMarksPendingAndCancelsNotification() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = true)
        val offerId = UUID.fromString("55555555-5555-4555-8555-555555555555")

        coordinator.onOfferFromIntent(
            offerId = offerId,
            expiresAt = offsetAt(90),
            focusSessionId = null,
            autoAccept = true,
        )

        assertEquals(offerId, coordinator.activeOffer.value?.offerId)
        assertTrue(coordinator.consumePendingAutoAccept(offerId))
        assertFalse(coordinator.consumePendingAutoAccept(offerId))
        assertEquals(listOf<UUID?>(offerId), notifier.cancelled)

        coordinator.dismissLocal(offerId)
    }

    @Test
    fun staleOfferClosedOrDismissDoesNotCancelNewerActiveOfferNotification() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = false)
        val oldOfferId = UUID.fromString("66666666-6666-4666-8666-666666666666")
        val newOfferId = UUID.fromString("77777777-7777-4777-8777-777777777777")

        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(120),
                focusSessionId = null,
                offerId = oldOfferId,
            ),
        )
        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(120),
                focusSessionId = null,
                offerId = newOfferId,
            ),
        )

        coordinator.onOfferClosed(oldOfferId)
        coordinator.dismissLocal(oldOfferId)

        assertEquals(newOfferId, coordinator.activeOffer.value?.offerId)
        assertTrue(notifier.cancelled.isEmpty())

        coordinator.dismissLocal(newOfferId)
        assertEquals(listOf<UUID?>(newOfferId), notifier.cancelled)
    }

    @Test
    fun delayedDuplicateFcmDoesNotResurrectAcceptedDismissedOrClosedOffer() = runTest {
        val (coordinator, notifier) = createCoordinator(this, isForeground = false)
        val dismissedId = UUID.fromString("88888888-8888-4888-8888-888888888888")
        val closedFirstId = UUID.fromString("99999999-9999-4999-8999-999999999999")

        // Socket delivers offer, user accepts/dismisses it, then delayed FCM copy arrives.
        coordinator.onOffer(
            RealtimeCompanionOffer(
                expiresAt = offsetAt(120),
                focusSessionId = null,
                offerId = dismissedId,
            ),
        )
        coordinator.dismissLocal(dismissedId)
        assertNull(coordinator.activeOffer.value)

        coordinator.onFcmData(
            mapOf(
                "type" to CompanionOfferCoordinator.TYPE_COMPANION_OFFER,
                "offerId" to dismissedId.toString(),
                "expiresAt" to offsetAt(120).toString(),
            ),
        )
        assertNull(coordinator.activeOffer.value)
        assertEquals(1, notifier.shown.size)

        // Out-of-order offer-closed arrives before FCM companion:offer.
        coordinator.onOfferClosed(closedFirstId)
        coordinator.onFcmData(
            mapOf(
                "type" to CompanionOfferCoordinator.TYPE_COMPANION_OFFER,
                "offerId" to closedFirstId.toString(),
                "expiresAt" to offsetAt(120).toString(),
            ),
        )
        assertNull(coordinator.activeOffer.value)
        assertEquals(1, notifier.shown.size)
    }
}
