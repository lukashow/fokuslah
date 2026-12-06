package com.stuckqueuevalley.fokuslah.ui.auth

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.settings.EndpointSettingsDialog
import com.stuckqueuevalley.fokuslah.ui.settings.EndpointSettingsState
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

@Composable
fun LoginScreen(
    state: LoginState,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onLogin: () -> Unit,
    onBrowserSignIn: () -> Unit = {},
    onRegisterClick: () -> Unit,
    onLoginSuccess: () -> Unit,
    endpointState: EndpointSettingsState? = null,
    onOpenEndpointSettings: () -> Unit = {},
    onApiUrlChange: (String) -> Unit = {},
    onWebAppUrlChange: (String) -> Unit = {},
    onSaveEndpoints: (onSaved: () -> Unit) -> Unit = {},
    onResetEndpoints: (onReset: () -> Unit) -> Unit = {},
    // TODO(pre-release): Remove this debug-only legacy password toggle and form before
    // cutting the production release. Production sign-in uses the Web PKCE handoff only.
    showLegacyPasswordOption: Boolean = BuildConfig.DEBUG,
) {
    var showEndpointDialog by remember { mutableStateOf(false) }
    var showLegacyForm by remember { mutableStateOf(false) }
    val palette = MaterialTheme.fokuslahColors
    val isFull = BuildConfig.ENABLE_APP_BLOCKING

    LaunchedEffect(state.isSuccess) {
        if (state.isSuccess) onLoginSuccess()
    }

    FokuslahAuraBackground {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 28.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            FokuslahBadge(
                text = stringResource(
                    if (isFull) R.string.edition_full_label else R.string.edition_standard_label,
                ),
                containerColor = if (isFull) palette.lavenderTile else palette.skyTile,
                contentColor = if (isFull) palette.onLavenderTile else palette.onSkyTile,
            )
            Spacer(Modifier.height(14.dp))
            Text(
                text = stringResource(R.string.app_name),
                style = MaterialTheme.typography.displaySmall,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = stringResource(R.string.login_browser_subtitle),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(28.dp))

            FokuslahCard(modifier = Modifier.fillMaxWidth()) {
                if (state.error != null) {
                    val errorRes = when (state.error) {
                        LoginError.REQUIRED_FIELDS -> R.string.login_error_required
                        LoginError.INVALID_CREDENTIALS -> R.string.login_error_credentials
                        LoginError.HANDOFF_FAILED -> R.string.login_error_handoff
                        LoginError.NETWORK -> R.string.login_error_network
                        LoginError.UNKNOWN -> R.string.login_error_unknown
                    }
                    Text(
                        text = stringResource(errorRes),
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Button(
                    onClick = onBrowserSignIn,
                    enabled = !state.isLoading,
                    shape = FokuslahPillShape,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp),
                ) {
                    if (state.isLoading && !showLegacyForm) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary,
                        )
                    } else {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_brand_google),
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_brand_github),
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = stringResource(R.string.login_browser_button),
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }
                    }
                }

                TextButton(
                    onClick = onRegisterClick,
                    enabled = !state.isLoading,
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                ) {
                    Text(stringResource(R.string.login_register))
                }
            }

            if (endpointState != null) {
                Spacer(Modifier.height(8.dp))
                TextButton(
                    onClick = {
                        onOpenEndpointSettings()
                        showEndpointDialog = true
                    },
                    enabled = !state.isLoading,
                ) {
                    Text(stringResource(R.string.endpoints_button_login))
                }
                if (endpointState.activeConfig.isCustom) {
                    Text(
                        text = stringResource(
                            R.string.endpoints_custom_active,
                            endpointState.activeConfig.apiUrl,
                        ),
                        style = MaterialTheme.typography.bodySmall,
                        color = palette.accentIndigo,
                    )
                }
            }

            // TODO(pre-release): Remove this collapsible legacy password login section before
            // the production release. It exists solely for local debug testing (e.g., seed-demo
            // accounts) and is compiled out of the UI in release builds via BuildConfig.DEBUG.
            if (showLegacyPasswordOption) {
                TextButton(
                    onClick = { showLegacyForm = !showLegacyForm },
                    enabled = !state.isLoading,
                ) {
                    Text(
                        text = stringResource(
                            if (showLegacyForm) R.string.login_legacy_debug_hide
                            else R.string.login_legacy_debug_toggle,
                        ),
                        style = MaterialTheme.typography.labelMedium,
                    )
                }

                AnimatedVisibility(visible = showLegacyForm) {
                    FokuslahCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp),
                    ) {
                        OutlinedTextField(
                            value = state.email,
                            onValueChange = onEmailChange,
                            enabled = !state.isLoading,
                            label = { Text(stringResource(R.string.login_email)) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Email,
                                imeAction = ImeAction.Next,
                            ),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = state.password,
                            onValueChange = onPasswordChange,
                            enabled = !state.isLoading,
                            label = { Text(stringResource(R.string.login_password)) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Password,
                                imeAction = ImeAction.Done,
                            ),
                            keyboardActions = KeyboardActions(onDone = { onLogin() }),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedButton(
                            onClick = onLogin,
                            enabled = !state.isLoading,
                            shape = FokuslahPillShape,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            if (state.isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text(stringResource(R.string.login_button))
                            }
                        }
                    }
                }
            }
        }
    }

    if (showEndpointDialog && endpointState != null) {
        EndpointSettingsDialog(
            state = endpointState,
            onApiUrlChange = onApiUrlChange,
            onWebAppUrlChange = onWebAppUrlChange,
            onSave = {
                onSaveEndpoints { showEndpointDialog = false }
            },
            onReset = {
                onResetEndpoints { showEndpointDialog = false }
            },
            onDismiss = { showEndpointDialog = false },
        )
    }
}
