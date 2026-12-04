package com.stuckqueuevalley.fokuslah.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.settings.EndpointSettingsDialog
import com.stuckqueuevalley.fokuslah.ui.settings.EndpointSettingsState

@Composable
fun LoginScreen(
    state: LoginState,
    onEmailChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onLogin: () -> Unit,
    onRegisterClick: () -> Unit,
    onLoginSuccess: () -> Unit,
    endpointState: EndpointSettingsState? = null,
    onOpenEndpointSettings: () -> Unit = {},
    onApiUrlChange: (String) -> Unit = {},
    onWebAppUrlChange: (String) -> Unit = {},
    onSaveEndpoints: (onSaved: () -> Unit) -> Unit = {},
    onResetEndpoints: (onReset: () -> Unit) -> Unit = {},
) {
    var showEndpointDialog by remember { mutableStateOf(false) }

    LaunchedEffect(state.isSuccess) {
        if (state.isSuccess) onLoginSuccess()
    }

    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = stringResource(R.string.app_name),
                style = MaterialTheme.typography.headlineLarge,
            )
            Spacer(Modifier.height(32.dp))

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
            Spacer(Modifier.height(12.dp))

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
            Spacer(Modifier.height(16.dp))

            if (state.error != null) {
                val errorRes = when (state.error) {
                    LoginError.REQUIRED_FIELDS -> R.string.login_error_required
                    LoginError.INVALID_CREDENTIALS -> R.string.login_error_credentials
                    LoginError.NETWORK -> R.string.login_error_network
                    LoginError.UNKNOWN -> R.string.login_error_unknown
                }
                Text(
                    text = stringResource(errorRes),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                )
                Spacer(Modifier.height(8.dp))
            }

            Button(
                onClick = onLogin,
                enabled = !state.isLoading,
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
            Spacer(Modifier.height(12.dp))

            TextButton(
                onClick = onRegisterClick,
                enabled = !state.isLoading,
            ) {
                Text(stringResource(R.string.login_register))
            }

            if (endpointState != null) {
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
                        color = MaterialTheme.colorScheme.primary,
                    )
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
