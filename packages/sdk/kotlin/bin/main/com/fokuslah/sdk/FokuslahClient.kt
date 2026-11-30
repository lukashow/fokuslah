package com.fokuslah.sdk

data class UserDto(val id: String, val email: String, val name: String)
data class AuthResponse(val accessToken: String, val refreshToken: String, val user: UserDto)

class FokuslahClient(private val baseUrl: String) {
    fun getStatus(): String = "Fokuslah SDK ready at $baseUrl"
}
