package com.dessra.gatepass.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.tasks.await

object FcmRegistrar {
    suspend fun registerCurrentDevice(context: Context, uid: String) {
        if (uid.isBlank()) return
        runCatching {
            FirebaseApp.initializeApp(context)
            val token = FirebaseMessaging.getInstance().token.await()
            FirebaseFirestore.getInstance()
                .collection("users")
                .document(uid)
                .update("fcmTokens", FieldValue.arrayUnion(token))
                .await()
        }
    }
}
