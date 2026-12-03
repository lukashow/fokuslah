package com.stuckqueuevalley.fokuslah.ui.navigation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import javax.inject.Inject

enum class AuthSessionState {
    LOADING,
    AUTHENTICATED,
    UNAUTHENTICATED,
}

@HiltViewModel
class SessionViewModel @Inject constructor(
    tokenStorage: TokenStorage,
) : ViewModel() {

    val authState: StateFlow<AuthSessionState> = tokenStorage.isLoggedIn
        .map { loggedIn ->
            if (loggedIn) AuthSessionState.AUTHENTICATED else AuthSessionState.UNAUTHENTICATED
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = AuthSessionState.LOADING,
        )
}
