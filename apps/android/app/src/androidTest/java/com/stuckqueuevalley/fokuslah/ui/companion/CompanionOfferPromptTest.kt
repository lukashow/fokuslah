package com.stuckqueuevalley.fokuslah.ui.companion

import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferAcceptClient
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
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
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.time.OffsetDateTime
import java.util.UUID

/**
 * AC-AND-09 instrumented test covering background FCM trigger, prompt display, accept connecting
 * the companion socket, and dismissal on `companion:offer-closed`.
 */
class CompanionOfferPromptTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun fcmTriggerShowsPromptAndOfferClosedDismissesIt() {
        val shownNotifications = mutableListOf<UUID>()
        val cancelledNotifications = mutableListOf<UUID?>()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        try {
            val coordinator = CompanionOfferCoordinator(
                notifier = object : OfferNotificationBridge {
                    override fun showOffer(offer: ActiveCompanionOffer, remainingMs: Long) {
                        shownNotifications += offer.offerId
                    }

                    override fun cancelOffer(offerId: UUID?) {
                        cancelledNotifications += offerId
                    }
                },
                foregroundState = object : ForegroundStateProvider {
                    override val isForeground: Boolean = false
                },
                clock = EpochClock { System.currentTimeMillis() },
                scope = scope,
            )

            val fakeSocket = object : CompanionSocket {
                private val _state =
                    MutableStateFlow<CompanionConnectionState>(CompanionConnectionState.Disconnected)
                override val state: StateFlow<CompanionConnectionState> = _state
                override val clockAnchor: StateFlow<CompanionClockAnchor?> = MutableStateFlow(null)
                override val handProfiles: SharedFlow<RealtimeCompanionHandProfile> = MutableSharedFlow()
                override val checkResets: SharedFlow<RealtimeCompanionCheckReset> = MutableSharedFlow()
                override val connectedEvents: SharedFlow<Unit> = MutableSharedFlow()
                override val boundEvents: SharedFlow<UUID> = MutableSharedFlow()
                override val newBindingEvents: SharedFlow<Unit> = MutableSharedFlow()
                var connectedToken: String? = null

                override fun connect(companionToken: String, initialSessionId: UUID?) {
                    connectedToken = companionToken
                    _state.value = CompanionConnectionState.Connected(initialSessionId)
                }

                override fun emitSignal(signal: RealtimeCompanionSignal) = Unit
                override fun emitCalibration(calibration: RealtimeCompanionCalibration) = Unit

                override fun disconnect() {
                    _state.value = CompanionConnectionState.Disconnected
                }
            }

            val fakeTokenStorage = object : TokenStorage {
                override val accessToken: Flow<String?> = flowOf("device-access-token")
                override val isLoggedIn: Flow<Boolean> = flowOf(true)
                override suspend fun getAccessToken(): String = "device-access-token"
                override suspend fun getRefreshToken(): String = "device-refresh-token"
                override suspend fun save(accessToken: String, refreshToken: String) = Unit
                override suspend fun clear() = Unit
            }

            val viewModel = CompanionOfferViewModel(
                coordinator = coordinator,
                acceptClient = object : CompanionOfferAcceptClient {
                    override suspend fun accept(offerId: UUID): Result<CompanionClaimResultDtoOutput> =
                        Result.success(
                            CompanionClaimResultDtoOutput(
                                accessToken = "companion-token-1",
                                expiresAt = OffsetDateTime.now().plusHours(12),
                                sessionId = null,
                            ),
                        )
                },
                companionSocket = fakeSocket,
                tokenStorage = fakeTokenStorage,
            )

            composeRule.setContent {
                FokuslahTheme {
                    val uiState by viewModel.state.collectAsState()
                    val offer = uiState.activeOffer
                    if (offer != null) {
                        CompanionOfferSheet(
                            offer = offer,
                            isAccepting = uiState.isAccepting,
                            error = uiState.error,
                            onAccept = viewModel::acceptOffer,
                            onDismiss = viewModel::dismissOffer,
                        )
                    }
                }
            }

            val offerId = UUID.randomUUID()
            coordinator.onFcmData(
                mapOf(
                    "type" to CompanionOfferCoordinator.TYPE_COMPANION_OFFER,
                    "offerId" to offerId.toString(),
                    "expiresAt" to OffsetDateTime.now().plusSeconds(120).toString(),
                ),
            )

            assertTrue(shownNotifications.contains(offerId))
            composeRule.onNodeWithTag(TAG_OFFER_SHEET).assertIsDisplayed()

            coordinator.onOfferClosed(
                RealtimeCompanionOfferClosed(
                    deviceId = null,
                    offerId = offerId,
                    reason = RealtimeCompanionOfferClosed.Reason.CANCELLED,
                ),
            )

            composeRule.onNodeWithTag(TAG_OFFER_SHEET).assertDoesNotExist()
            assertTrue(cancelledNotifications.contains(offerId))

            // Second offer: accepting connects companion socket with returned token.
            val offerId2 = UUID.randomUUID()
            coordinator.onFcmData(
                mapOf(
                    "type" to CompanionOfferCoordinator.TYPE_COMPANION_OFFER,
                    "offerId" to offerId2.toString(),
                    "expiresAt" to OffsetDateTime.now().plusSeconds(120).toString(),
                ),
            )
            composeRule.onNodeWithTag(TAG_OFFER_ACCEPT).performClick()
            composeRule.waitForIdle()

            assertEquals("companion-token-1", fakeSocket.connectedToken)
            composeRule.onNodeWithTag(TAG_OFFER_SHEET).assertDoesNotExist()
        } finally {
            scope.cancel()
        }
    }
}
