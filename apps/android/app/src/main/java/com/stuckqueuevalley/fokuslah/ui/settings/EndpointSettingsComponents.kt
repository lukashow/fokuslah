package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.data.local.EndpointValidationError

@Composable
fun EndpointSettingsCard(
    state: EndpointSettingsState,
    onApiUrlChange: (String) -> Unit,
    onWebAppUrlChange: (String) -> Unit,
    onSave: () -> Unit,
    onReset: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Card(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = stringResource(R.string.endpoints_title),
                style = MaterialTheme.typography.titleMedium,
            )
            Text(
                text = stringResource(
                    if (state.allowCleartextHttp) {
                        R.string.endpoints_subtitle_debug
                    } else {
                        R.string.endpoints_subtitle_release
                    },
                ),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            EndpointUrlFields(
                state = state,
                onApiUrlChange = onApiUrlChange,
                onWebAppUrlChange = onWebAppUrlChange,
            )

            Text(
                text = stringResource(R.string.endpoints_logout_notice),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            EndpointSaveStatusBanner(status = state.saveStatus)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedButton(
                    onClick = onReset,
                    enabled = !state.isSaving,
                    modifier = Modifier.weight(1f),
                ) {
                    Text(stringResource(R.string.endpoints_reset))
                }
                Button(
                    onClick = onSave,
                    enabled = !state.isSaving,
                    modifier = Modifier.weight(1f),
                ) {
                    if (state.isSaving) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text(stringResource(R.string.endpoints_save))
                    }
                }
            }
        }
    }
}

@Composable
fun EndpointSettingsDialog(
    state: EndpointSettingsState,
    onApiUrlChange: (String) -> Unit,
    onWebAppUrlChange: (String) -> Unit,
    onSave: () -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = { if (!state.isSaving) onDismiss() },
        title = { Text(stringResource(R.string.endpoints_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = stringResource(
                        if (state.allowCleartextHttp) {
                            R.string.endpoints_subtitle_debug
                        } else {
                            R.string.endpoints_subtitle_release
                        },
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                EndpointUrlFields(
                    state = state,
                    onApiUrlChange = onApiUrlChange,
                    onWebAppUrlChange = onWebAppUrlChange,
                )
                EndpointSaveStatusBanner(status = state.saveStatus)
                if (state.activeConfig.isCustom) {
                    TextButton(
                        onClick = onReset,
                        enabled = !state.isSaving,
                    ) {
                        Text(stringResource(R.string.endpoints_reset))
                    }
                }
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                enabled = !state.isSaving,
            ) {
                Text(stringResource(R.string.cancel))
            }
        },
        confirmButton = {
            Button(
                onClick = onSave,
                enabled = !state.isSaving,
            ) {
                if (state.isSaving) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                    )
                } else {
                    Text(stringResource(R.string.endpoints_save))
                }
            }
        },
    )
}

@Composable
private fun EndpointUrlFields(
    state: EndpointSettingsState,
    onApiUrlChange: (String) -> Unit,
    onWebAppUrlChange: (String) -> Unit,
) {
    OutlinedTextField(
        value = state.apiUrlInput,
        onValueChange = onApiUrlChange,
        enabled = !state.isSaving,
        label = { Text(stringResource(R.string.endpoints_api_label)) },
        placeholder = { Text(state.defaultApiUrl) },
        isError = state.apiError != null,
        supportingText = {
            when (state.apiError) {
                EndpointValidationError.INVALID_URL ->
                    Text(stringResource(R.string.endpoints_error_invalid))
                EndpointValidationError.HTTPS_REQUIRED ->
                    Text(stringResource(R.string.endpoints_error_https_required))
                null ->
                    Text(stringResource(R.string.endpoints_default_hint, state.defaultApiUrl))
            }
        },
        singleLine = true,
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Uri,
            imeAction = ImeAction.Next,
        ),
        modifier = Modifier.fillMaxWidth(),
    )

    OutlinedTextField(
        value = state.webAppUrlInput,
        onValueChange = onWebAppUrlChange,
        enabled = !state.isSaving,
        label = { Text(stringResource(R.string.endpoints_web_label)) },
        placeholder = { Text(state.defaultWebAppUrl) },
        isError = state.webError != null,
        supportingText = {
            when (state.webError) {
                EndpointValidationError.INVALID_URL ->
                    Text(stringResource(R.string.endpoints_error_invalid))
                EndpointValidationError.HTTPS_REQUIRED ->
                    Text(stringResource(R.string.endpoints_error_https_required))
                null ->
                    Text(stringResource(R.string.endpoints_default_hint, state.defaultWebAppUrl))
            }
        },
        singleLine = true,
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Uri,
            imeAction = ImeAction.Done,
        ),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun EndpointSaveStatusBanner(status: EndpointSaveStatus?) {
    if (status == null) return
    val textRes = when (status) {
        EndpointSaveStatus.SAVED -> R.string.endpoints_saved
        EndpointSaveStatus.SAVED_LOGGED_OUT -> R.string.endpoints_saved_logged_out
        EndpointSaveStatus.RESET -> R.string.endpoints_reset_done
    }
    Text(
        text = stringResource(textRes),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.primary,
    )
}
