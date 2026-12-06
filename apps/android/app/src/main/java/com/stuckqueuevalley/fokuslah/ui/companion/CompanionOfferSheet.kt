package com.stuckqueuevalley.fokuslah.ui.companion

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.companion.ActiveCompanionOffer
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CompanionOfferSheet(
    offer: ActiveCompanionOffer,
    isAccepting: Boolean,
    error: CompanionOfferError?,
    onAccept: () -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    var remainingSeconds by remember(offer.offerId) {
        mutableLongStateOf(remainingSecondsUntil(offer))
    }

    LaunchedEffect(offer.offerId) {
        while (remainingSeconds > 0L) {
            delay(1_000L)
            remainingSeconds = remainingSecondsUntil(offer)
        }
    }

    ModalBottomSheet(
        onDismissRequest = { if (!isAccepting) onDismiss() },
        modifier = Modifier.testTag(TAG_OFFER_SHEET),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(60.dp)
                    .clip(CircleShape)
                    .background(palette.lavenderTile),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_tabler_camera),
                    contentDescription = null,
                    tint = palette.onLavenderTile,
                    modifier = Modifier.size(30.dp),
                )
            }

            Text(
                text = stringResource(R.string.companion_offer_title),
                style = MaterialTheme.typography.headlineSmall,
                textAlign = TextAlign.Center,
            )

            Text(
                text = stringResource(R.string.companion_offer_body),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )

            FokuslahBadge(
                text = stringResource(R.string.companion_offer_expires_in, remainingSeconds),
                containerColor = palette.peachTile,
                contentColor = palette.onPeachTile,
                iconRes = R.drawable.ic_tabler_clock,
            )

            if (error != null) {
                val errorRes = when (error) {
                    CompanionOfferError.OFFER_CLOSED -> R.string.companion_offer_error_closed
                    CompanionOfferError.OFFER_NOT_FOUND -> R.string.companion_offer_error_not_found
                    CompanionOfferError.FORBIDDEN -> R.string.companion_offer_error_forbidden
                    CompanionOfferError.NETWORK -> R.string.companion_offer_error_network
                    CompanionOfferError.UNKNOWN -> R.string.companion_offer_error_unknown
                }
                Text(
                    text = stringResource(errorRes),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center,
                )
            }

            Spacer(Modifier.height(4.dp))

            Button(
                onClick = onAccept,
                enabled = !isAccepting,
                shape = FokuslahPillShape,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag(TAG_OFFER_ACCEPT),
            ) {
                if (isAccepting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(20.dp),
                        strokeWidth = 2.dp,
                    )
                } else {
                    Text(stringResource(R.string.companion_offer_accept))
                }
            }

            OutlinedButton(
                onClick = onDismiss,
                enabled = !isAccepting,
                shape = FokuslahPillShape,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag(TAG_OFFER_DISMISS),
            ) {
                Text(stringResource(R.string.companion_offer_dismiss))
            }

            Spacer(Modifier.height(12.dp))
        }
    }
}

private fun remainingSecondsUntil(offer: ActiveCompanionOffer): Long =
    ((offer.expiresAt.toInstant().toEpochMilli() - System.currentTimeMillis()) / 1_000L)
        .coerceAtLeast(0L)

const val TAG_OFFER_SHEET = "companion_offer_sheet"
const val TAG_OFFER_ACCEPT = "companion_offer_accept"
const val TAG_OFFER_DISMISS = "companion_offer_dismiss"
