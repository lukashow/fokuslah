package com.stuckqueuevalley.fokuslah.ui.companion

import app.cash.turbine.test
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferAcceptClient
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferException
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferFailureReason
import com.stuckqueuevalley.fokuslah.data.api.FakeTokenStorage
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionClockAnchor
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.companion.ActiveCompanionOffer
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import com.stuckqueuevalley.fokuslah.domain.companion.EpochClock
import com.stuckqueuevalley.fokuslah.domain.companion.ForegroundStateProvider
import com.stuckqueuevalley.fokuslah.domain.companion.OfferNotificationBridge
import com.stuckqueuevalley.fokuslah.sdk.model.CompanionClaimResultDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCheckReset
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

private class FakeCompanionSocket : CompanionSocket {
    private val _state = MutableStateFlow<CompanionConnectionState>(CompanionConnectionState.Disconnected)
    override val state: StateFlow<CompanionConnectionState> = _state
    override val clockAnchor: StateFlow<CompanionClockAnchor?> = MutableStateFlow(null)
    override val handProfiles: SharedFlow<RealtimeCompanionHandProfile> = MutableSharedFlow()
    override val checkResets: SharedFlow<RealtimeCompanionCheckReset> = MutableSharedFlow()
    override val connectedEvents: SharedFlow<Unit> = MutableSharedFlow()
    override val boundEvents: SharedFlow<UUID> = MutableSharedFlow()
    override val newBindingEvents: SharedFlow<Unit> = MutableSharedFlow()

    var connectedToken: String? = null
    var connectedSessionId: UUID? = null
    var disconnectCalls = 0

    override fun connect(companionToken: String, initialSessionId: UUID?) {
        connectedToken = companionToken
        connectedSessionId = initialSessionId
        _state.value = CompanionConnectionState.Connected(initialSessionId)
    }

    override fun emitSignal(signal: RealtimeCompanionSignal) = Unit
    override fun emitCalibration(calibration: RealtimeCompanionCalibration) = Unit

    override fun disconnect() {
        disconnectCalls++
        _state.value = CompanionConnectionState.Disconnected
    }
}

private class FakeAcceptClient(
    private val handler: suspend (UUID) -> Result<CompanionClaimResultDtoOutput>,
) : CompanionOfferAcceptClient {
    override suspend fun accept(offerId: UUID): Result<CompanionClaimResultDtoOutput> = handler(offerId)
}

@OptIn(ExperimentalCoroutinesApi::class)
class CompanionOfferViewModelTest {
    private val testDispatcher = UnconfinedTestDispatcher()
    private val baseNowMs = Instant.parse("2026-12-03T10:00:00Z").toEpochMilli()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun newCoordinator(scope: TestScope): CompanionOfferCoordinator =
        CompanionOfferCoordinator(
            notifier = object : OfferNotificationBridge {
                override fun showOffer(offer: ActiveCompanionOffer, remainingMs: Long) = Unit
                override fun cancelOffer(offerId: UUID?) = Unit
            },
            foregroundState = object : ForegroundStateProvider {
                override val isForeground: Boolean = true
            },
            clock = EpochClock { baseNowMs },
            scope = scope,
        )

    private fun futureExpiry(): OffsetDateTime =
        Instant.ofEpochMilli(baseNowMs + 120_000L).atOffset(ZoneOffset.UTC)

    @Test
    fun acceptConnectsCompanionSocketAndOpensCompanionScreen() = runTest(testDispatcher) {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val coordinator = newCoordinator(this)
        val socket = FakeCompanionSocket()
        val acceptClient = FakeAcceptClient {
            Result.success(
                CompanionClaimResultDtoOutput(
                    accessToken = "companion-secret-jwt",
                    expiresAt = futureExpiry(),
                    sessionId = sessionId,
                ),
            )
        }
        val tokenStorage = FakeTokenStorage().apply { save("access-1", "refresh-1") }
        val viewModel = CompanionOfferViewModel(coordinator, acceptClient, socket, tokenStorage)

        viewModel.state.test {
            assertNull(awaitItem().activeOffer)

            coordinator.onOffer(
                RealtimeCompanionOffer(
                    expiresAt = futureExpiry(),
                    focusSessionId = sessionId,
                    offerId = offerId,
                ),
            )
            assertEquals(offerId, awaitItem().activeOffer?.offerId)

            viewModel.acceptOffer()
            val afterAccept = expectMostRecentItem()
            assertNull(afterAccept.activeOffer)
            assertTrue(afterAccept.openCompanionScreen)
            assertEquals(CompanionConnectionState.Connected(sessionId), afterAccept.connectionState)
            assertEquals("companion-secret-jwt", socket.connectedToken)
            assertEquals(sessionId, socket.connectedSessionId)

            viewModel.consumeNavigationToCompanion()
            assertFalse(expectMostRecentItem().openCompanionScreen)

            viewModel.stopCompanion()
            assertEquals(1, socket.disconnectCalls)
            assertEquals(CompanionConnectionState.Disconnected, expectMostRecentItem().connectionState)
        }
    }

    @Test
    fun closedOfferErrorShowsLocalizedErrorWithoutConnectingSocket() = runTest(testDispatcher) {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val coordinator = newCoordinator(this)
        val socket = FakeCompanionSocket()
        val acceptClient = FakeAcceptClient {
            Result.failure(CompanionOfferException(CompanionOfferFailureReason.OFFER_CLOSED))
        }
        val tokenStorage = FakeTokenStorage().apply { save("access-1", "refresh-1") }
        val viewModel = CompanionOfferViewModel(coordinator, acceptClient, socket, tokenStorage)

        viewModel.state.test {
            awaitItem()
            coordinator.onOffer(
                RealtimeCompanionOffer(
                    expiresAt = futureExpiry(),
                    focusSessionId = null,
                    offerId = offerId,
                ),
            )
            awaitItem()

            viewModel.acceptOffer()
            val failed = expectMostRecentItem()
            assertEquals(CompanionOfferError.OFFER_CLOSED, failed.error)
            assertNull(socket.connectedToken)

            coordinator.onOfferClosed(
                RealtimeCompanionOfferClosed(
                    deviceId = null,
                    offerId = offerId,
                    reason = RealtimeCompanionOfferClosed.Reason.ACCEPTED,
                ),
            )
            val closed = expectMostRecentItem()
            assertNull(closed.activeOffer)
            assertNull(closed.error)
        }
    }

    @Test
    fun acceptErrorDoesNotLeakOntoSubsequentOffer() = runTest(testDispatcher) {
        val offer1 = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val offer2 = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val coordinator = newCoordinator(this)
        val socket = FakeCompanionSocket()
        val tokenStorage = FakeTokenStorage().apply { save("access-1", "refresh-1") }
        val acceptClient = FakeAcceptClient {
            Result.failure(CompanionOfferException(CompanionOfferFailureReason.OFFER_CLOSED))
        }
        val viewModel = CompanionOfferViewModel(coordinator, acceptClient, socket, tokenStorage)

        viewModel.state.test {
            awaitItem()
            coordinator.onOffer(
                RealtimeCompanionOffer(
                    expiresAt = futureExpiry(),
                    focusSessionId = null,
                    offerId = offer1,
                ),
            )
            awaitItem()

            viewModel.acceptOffer()
            assertEquals(CompanionOfferError.OFFER_CLOSED, expectMostRecentItem().error)

            coordinator.onOffer(
                RealtimeCompanionOffer(
                    expiresAt = futureExpiry(),
                    focusSessionId = null,
                    offerId = offer2,
                ),
            )
            val second = expectMostRecentItem()
            assertEquals(offer2, second.activeOffer?.offerId)
            assertNull(second.error)
        }
    }

    @Test
    fun signedOutStateBlocksAutoAcceptAndResetsLocalState() = runTest(testDispatcher) {
        val offerId = UUID.fromString("33333333-3333-4333-8333-333333333333")
        val coordinator = newCoordinator(this)
        val socket = FakeCompanionSocket()
        val tokenStorage = FakeTokenStorage() // signed out
        var acceptCalls = 0
        val acceptClient = FakeAcceptClient {
            acceptCalls++
            Result.success(
                CompanionClaimResultDtoOutput(
                    accessToken = "companion-jwt",
                    expiresAt = futureExpiry(),
                    sessionId = null,
                ),
            )
        }
        val viewModel = CompanionOfferViewModel(coordinator, acceptClient, socket, tokenStorage)

        coordinator.onOfferFromIntent(
            offerId = offerId,
            expiresAt = futureExpiry(),
            focusSessionId = null,
            autoAccept = true,
        )
        assertEquals(0, acceptCalls)
        assertNull(socket.connectedToken)

        // Signing in now allows the pending auto-accept to run cleanly.
        tokenStorage.save("access-2", "refresh-2")
        assertEquals(1, acceptCalls)
        assertEquals("companion-jwt", socket.connectedToken)

        // Signing out resets openCompanionScreen.
        tokenStorage.clear()
        viewModel.state.test {
            assertFalse(expectMostRecentItem().openCompanionScreen)
        }
    }
}
