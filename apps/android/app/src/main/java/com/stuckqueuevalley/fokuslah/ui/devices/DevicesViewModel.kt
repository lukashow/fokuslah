package com.stuckqueuevalley.fokuslah.ui.devices

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.DeviceRepository
import com.stuckqueuevalley.fokuslah.sdk.model.DeviceWithPresenceOutput
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class DevicesState(
    val devices: List<DeviceWithPresenceOutput> = emptyList(),
    val isLoading: Boolean = true,
    val error: Boolean = false,
    val renamingDeviceId: String? = null,
    val renameText: String = "",
)

@HiltViewModel
class DevicesViewModel @Inject constructor(
    private val deviceRepository: DeviceRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(DevicesState())
    val state: StateFlow<DevicesState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            _state.update { it.copy(isLoading = true, error = false) }
            deviceRepository.list()
                .onSuccess { devices ->
                    _state.update { it.copy(devices = devices, isLoading = false) }
                }
                .onFailure {
                    _state.update { it.copy(isLoading = false, error = true) }
                }
        }
    }

    fun startRename(deviceId: String, currentName: String) {
        _state.update { it.copy(renamingDeviceId = deviceId, renameText = currentName) }
    }

    fun onRenameTextChange(text: String) {
        _state.update { it.copy(renameText = text) }
    }

    fun confirmRename() {
        val deviceId = _state.value.renamingDeviceId ?: return
        val name = _state.value.renameText.trim()
        if (name.isBlank()) return
        _state.update { it.copy(renamingDeviceId = null) }
        viewModelScope.launch {
            deviceRepository.rename(deviceId, name)
            load()
        }
    }

    fun cancelRename() {
        _state.update { it.copy(renamingDeviceId = null, renameText = "") }
    }

    fun remove(deviceId: String) {
        viewModelScope.launch {
            deviceRepository.remove(deviceId)
            load()
        }
    }
}
