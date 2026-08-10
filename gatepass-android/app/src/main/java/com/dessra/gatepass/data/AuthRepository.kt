package com.dessra.gatepass.data

import android.content.Context
import com.dessra.gatepass.service.NotificationWatchCoordinator
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class AuthRepository(private val context: Context) {
    companion object {
        const val DEMO_PASSWORD = DemoAuth.DEMO_PASSWORD
    }

    private val prefs = context.getSharedPreferences("gatepass_auth", Context.MODE_PRIVATE)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val auth: FirebaseAuth? = runCatching {
        FirebaseApp.initializeApp(context)
        FirebaseAuth.getInstance()
    }.getOrNull()

    private val firestore: FirebaseFirestore? = runCatching {
        FirebaseApp.initializeApp(context)
        FirebaseFirestore.getInstance()
    }.getOrNull()

    private val _currentUser = MutableStateFlow<AppUser?>(null)
    val currentUser: StateFlow<AppUser?> = _currentUser.asStateFlow()

    /** Bumped on logout so in-flight profile loads cannot re-authenticate the user. */
    @Volatile
    private var sessionGeneration = 0

    /** True only when Firebase is not configured (placeholder config). */
    val isDemoMode: Boolean
        get() = isFirebasePlaceholder()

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

    suspend fun activateAccount(email: String, password: String): Result<AppUser> {
        if (isDemoMode) {
            return Result.failure(IllegalStateException("Use Sign In in demo mode."))
        }
        val firebaseAuth = auth ?: return Result.failure(IllegalStateException("Firebase Auth unavailable"))
        return try {
            val normalized = email.trim().lowercase()
            val credential = firebaseAuth.createUserWithEmailAndPassword(normalized, password).await()
            val user = credential.user ?: return Result.failure(IllegalStateException("No user returned"))
            val profile = resolveProfileAfterAuth(user, normalized) ?: run {
                auth?.signOut()
                return Result.failure(
                    IllegalStateException("No invitation for this email. Ask IT to create your account."),
                )
            }
            publishSession(profile, user.uid)
            Result.success(profile)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun logout() {
        sessionGeneration++
        _currentUser.value = null
        prefs.edit().remove("demo_user").apply()
        NotificationWatchCoordinator.sync(context, null)
        auth?.signOut()
    }

    private fun isFirebasePlaceholder(): Boolean {
        return runCatching {
            val apiKey = FirebaseApp.getInstance().options.apiKey
            apiKey.isNullOrBlank() || apiKey == "YOUR_API_KEY"
        }.getOrDefault(true)
    }

    private suspend fun firebaseLogin(email: String, password: String): Result<AppUser> {
        val firebaseAuth = auth ?: return Result.failure(IllegalStateException("Firebase Auth unavailable"))
        return try {
            val normalized = email.trim().lowercase()
            val credential = firebaseAuth.signInWithEmailAndPassword(normalized, password).await()
            val user = credential.user ?: return Result.failure(IllegalStateException("No user returned"))
            val profile = resolveProfileAfterAuth(user, normalized)
                ?: return Result.failure(
                    IllegalStateException(
                        "Your login exists but has no Dessra profile. Try Activate Account or ask IT.",
                    ),
                )
            publishSession(profile, user.uid)
            Result.success(profile)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun demoLogin(email: String, password: String): Result<AppUser> {
        return DemoAuth.login(email, password).onSuccess { user ->
            publishSession(user, user.uid)
            prefs.edit().putString("demo_user", DemoAuth.serializeSession(user)).apply()
        }
    }

    private suspend fun resolveProfileAfterAuth(user: FirebaseUser, email: String): AppUser? {
        loadProfile(user)?.let { return it }
        completeInviteProfile(user)?.let { return it }
        if (canBootstrapFirstAdmin(email)) {
            return bootstrapFirstAdmin(user.uid, email)
        }
        return null
    }

    private suspend fun canBootstrapFirstAdmin(email: String): Boolean {
        val fs = firestore ?: return false
        val snap = fs.collection("users").limit(1).get().await()
        return snap.isEmpty
    }

    private suspend fun bootstrapFirstAdmin(uid: String, email: String): AppUser {
        val fs = firestore ?: throw IllegalStateException("Firestore unavailable")
        val localPart = email.substringBefore('@').replace(Regex("[._-]"), " ")
            .split(' ')
            .joinToString(" ") { part ->
                part.replaceFirstChar { c -> c.uppercaseChar() }
            }
        val profile = AppUser(
            uid = uid,
            fullName = localPart.ifBlank { "Administrator" },
            email = email,
            role = "IT Administrator",
            department = null,
        )
        fs.collection("users").document(uid).set(
            hashMapOf(
                "fullName" to profile.fullName,
                "email" to profile.email,
                "role" to profile.role,
                "department" to null,
                "phone" to null,
                "active" to true,
                "createdAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
        return profile
    }

    private suspend fun completeInviteProfile(user: FirebaseUser): AppUser? {
        val fs = firestore ?: return null
        val email = user.email?.lowercase() ?: return null
        val invite = fs.collection("userInvites").document(email).get().await()
        if (!invite.exists()) return null
        val data = invite.data ?: return null
        val profile = AppUser(
            uid = user.uid,
            fullName = data["fullName"] as? String ?: email,
            email = data["email"] as? String ?: email,
            role = data["role"] as? String ?: "Security Officer",
            department = DepartmentUtil.normalize(data["department"] as? String).ifBlank { null },
        )
        fs.collection("users").document(user.uid).set(
            hashMapOf(
                "fullName" to profile.fullName,
                "email" to profile.email,
                "role" to profile.role,
                "department" to profile.department,
                "phone" to (data["phone"] as? String),
                "active" to true,
                "createdAt" to FieldValue.serverTimestamp(),
            ),
        ).await()
        fs.collection("userInvites").document(email).delete().await()
        return profile
    }

    private suspend fun loadProfile(user: FirebaseUser): AppUser? {
        if (!isDemoMode && firestore != null) {
            val snap = firestore.collection("users").document(user.uid).get().await()
            if (snap.exists()) {
                val data = snap.data ?: emptyMap()
                return AppUser(
                    uid = user.uid,
                    fullName = data["fullName"] as? String ?: user.displayName ?: "Officer",
                    email = data["email"] as? String ?: user.email.orEmpty(),
                    role = data["role"] as? String ?: "Security Officer",
                    department = DepartmentUtil.normalize(data["department"] as? String).ifBlank { null },
                )
            }
        }
        val fallback = DemoAuth.demoUsers.find { it.email.equals(user.email, ignoreCase = true) }
        if (fallback == null) return null
        return AppUser(
            uid = user.uid,
            fullName = fallback.fullName,
            email = user.email ?: fallback.email,
            role = fallback.role,
            department = fallback.department,
        )
    }

    private fun restoreSession() {
        if (!isDemoMode) {
            val firebaseUser = auth?.currentUser ?: return
            val generation = sessionGeneration
            scope.launch {
                val profile = resolveProfileAfterAuth(firebaseUser, firebaseUser.email.orEmpty())
                if (generation != sessionGeneration) return@launch
                if (auth?.currentUser?.uid != firebaseUser.uid) return@launch
                if (profile == null) {
                    auth?.signOut()
                    return@launch
                }
                publishSession(profile, firebaseUser.uid)
            }
            return
        }

        val raw = prefs.getString("demo_user", null) ?: return
        DemoAuth.deserializeSession(raw)?.let { user ->
            publishSession(user, user.uid)
        }
    }

    private fun publishSession(profile: AppUser, uid: String) {
        _currentUser.value = profile
        registerFcmToken(uid)
        NotificationWatchCoordinator.sync(context, profile)
    }

    private fun registerFcmToken(uid: String) {
        if (isDemoMode) return
        val generation = sessionGeneration
        scope.launch {
            if (generation != sessionGeneration) return@launch
            if (auth?.currentUser?.uid != uid) return@launch
            FcmRegistrar.registerCurrentDevice(context, uid)
        }
    }
}
