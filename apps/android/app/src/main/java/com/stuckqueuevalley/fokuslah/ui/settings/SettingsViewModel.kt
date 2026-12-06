package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
import com.stuckqueuevalley.fokuslah.data.api.ProductivityRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

data class SettingsProfile(
    val displayName: String,
    val email: String,
)

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val productivityRepository: ProductivityRepository,
) : ViewModel() {

    private val _isLoggingOut = MutableStateFlow(false)
    val isLoggingOut: StateFlow<Boolean> = _isLoggingOut.asStateFlow()

    private val _profile = MutableStateFlow<SettingsProfile?>(null)
    val profile: StateFlow<SettingsProfile?> = _profile.asStateFlow()

    fun loadProfile() {
        viewModelScope.launch {
            productivityRepository.getMe()
                .onSuccess { me ->
                    _profile.value = SettingsProfile(
                        displayName = me.displayName,
                        email = me.email,
                    )
                }
        }
    }

    fun logout(onDone: () -> Unit) {
        if (_isLoggingOut.value) return
        viewModelScope.launch {
            _isLoggingOut.value = true
            try {
                authRepository.logout()
                onDone()
            } finally {
                _isLoggingOut.value = false
            }
        }
    }
}
