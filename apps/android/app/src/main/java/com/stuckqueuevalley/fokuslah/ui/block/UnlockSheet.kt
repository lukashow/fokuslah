package com.stuckqueuevalley.fokuslah.ui.block

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UnlockSheet(
    state: UnlockUiState,
    onPhraseChange: (String) -> Unit,
    onTemporaryUnlock: (Int) -> Unit,
    onEmergencyUnlock: () -> Unit,
    onUnlocked: () -> Unit,
    onDismiss: () -> Unit,
) {
    LaunchedEffect(state.unlocked) {
        if (state.unlocked) onUnlocked()
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = stringResource(R.string.unlock_sheet_title),
                style = MaterialTheme.typography.titleLarge,
            )

            Text(
                text = stringResource(R.string.unlock_temp_section),
                style = MaterialTheme.typography.titleSmall,
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                for (mins in listOf(5, 10, 15)) {
                    OutlinedButton(
                        onClick = { onTemporaryUnlock(mins) },
                        enabled = !state.isSubmitting,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(text = stringResource(R.string.unlock_temp_minutes, mins))
                    }
                }
            }

            if (state.error != null && state.errorSource == UnlockErrorSource.TEMPORARY) {
                Text(
                    text = stringResource(unlockErrorMessageRes(state.error)),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                )
            }

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = MaterialTheme.colorScheme.secondaryContainer,
                contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_tabler_info_circle),
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = stringResource(R.string.unlock_temp_hint),
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))

            Text(
                text = stringResource(R.string.unlock_emergency_section),
                style = MaterialTheme.typography.titleSmall,
            )
            Text(
                text = stringResource(
                    R.string.unlock_emergency_prompt,
                    stringResource(R.string.unlock_emergency_phrase_expected),
                ),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            OutlinedTextField(
                value = state.phrase,
                onValueChange = onPhraseChange,
                singleLine = true,
                enabled = !state.isSubmitting,
                label = { Text(stringResource(R.string.unlock_emergency_input_label)) },
                modifier = Modifier.fillMaxWidth(),
            )

            if (state.error != null && state.errorSource != UnlockErrorSource.TEMPORARY) {
                Text(
                    text = stringResource(unlockErrorMessageRes(state.error)),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                )
            }

            Button(
                onClick = onEmergencyUnlock,
                enabled = !state.isSubmitting && state.phrase.isNotBlank(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(stringResource(R.string.unlock_emergency_button))
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

private fun unlockErrorMessageRes(err: UnlockError): Int = when (err) {
    UnlockError.NOT_ALLOWED -> R.string.unlock_error_not_allowed
    UnlockError.PHRASE_MISMATCH -> R.string.unlock_error_phrase_mismatch
    UnlockError.DAILY_LIMIT -> R.string.unlock_error_daily_limit
    UnlockError.FEATURE_DISABLED -> R.string.enforcement_error_disabled
    UnlockError.NETWORK -> R.string.unlock_error_network
}
