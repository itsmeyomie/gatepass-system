package com.dessra.gatepass.data

import android.content.Context
import com.dessra.gatepass.BuildConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await

class AuthRepository(private val context: Context) {
    companion object {
        const val DEMO_PASSWORD = DemoAuth.DEMO_PASSWORD
    }

    private val prefs = context.getSharedPreferences("gatepass_auth", Context.MODE_PRIVATE)
    private val auth: FirebaseAuth? = runCatching {
        FirebaseApp.initializeApp(context)
        FirebaseAuth.getInstance()
    }.getOrNull()

    private val _currentUser = MutableStateFlow<AppUser?>(null)
    val currentUser: StateFlow<AppUser?> = _currentUser.asStateFlow()

    val isDemoMode: Boolean
        get() = BuildConfig.USE_DEMO_MODE || isFirebasePlaceholder()

    init {
        restoreSession()
    }

    suspend fun login(email: String, password: String): Result<AppUser> {
        return if (isDemoMode) {
            demoLogin(email, password)
        } else {
            firebaseLogin(email, password)
        }
    }

    fun logout() {
        auth?.signOut()
        _currentUser.value = null
        prefs.edit().remove("demo_user").apply()
    }

    private fun isFirebasePlaceholder(): Boolean {
        return try {
            context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
            BuildConfig.FIREBASE_PROJECT_ID == "dessra-smart-gate" && BuildConfig.USE_DEMO_MODE
        } catch (_: Exception) {
            true
        }
    }

    private suspend fun firebaseLogin(email: String, password: String): Result<AppUser> {
        val firebaseAuth = auth ?: return Result.failure(IllegalStateException("Firebase Auth unavailable"))
        return try {
            val credential = firebaseAuth.signInWithEmailAndPassword(email.trim(), password).await()
            val user = credential.user ?: return Result.failure(IllegalStateException("No user returned"))
            val profile = loadProfile(user)
            _currentUser.value = profile
            Result.success(profile)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun demoLogin(email: String, password: String): Result<AppUser> {
        return DemoAuth.login(email, password).onSuccess { user ->
            _currentUser.value = user
            prefs.edit().putString("demo_user", DemoAuth.serializeSession(user)).apply()
        }
    }

    private suspend fun loadProfile(user: FirebaseUser): AppUser {
        val fallback = DemoAuth.demoUsers.find { it.email.equals(user.email, ignoreCase = true) }
        return AppUser(
            uid = user.uid,
            fullName = fallback?.fullName ?: (user.displayName ?: "Officer"),
            email = user.email ?: "",
            role = fallback?.role ?: "Security Officer",
            department = fallback?.department,
        )
    }

    private fun restoreSession() {
        if (!isDemoMode) {
            val firebaseUser = auth?.currentUser
            if (firebaseUser != null) {
                val fallback = DemoAuth.demoUsers.find { it.email.equals(firebaseUser.email, ignoreCase = true) }
                _currentUser.value = AppUser(
                    uid = firebaseUser.uid,
                    fullName = firebaseUser.displayName ?: fallback?.fullName ?: "Officer",
                    email = firebaseUser.email ?: "",
                    role = fallback?.role ?: "Security Officer",
                    department = fallback?.department,
                )
            }
            return
        }

        val raw = prefs.getString("demo_user", null) ?: return
        DemoAuth.deserializeSession(raw)?.let { _currentUser.value = it }
    }
}
