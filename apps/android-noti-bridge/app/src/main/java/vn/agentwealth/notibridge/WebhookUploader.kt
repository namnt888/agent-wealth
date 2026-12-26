package vn.agentwealth.notibridge

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class WebhookUploader(
    context: Context,
    params: WorkerParameters,
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val prefs = securePrefs(applicationContext)
        val apiUrl = prefs.getString(PREF_API_URL, "").orEmpty().trimEnd('/')
        val secret = prefs.getString(PREF_SECRET, "").orEmpty()
        if (apiUrl.isBlank() || secret.isBlank()) {
            return@withContext Result.failure()
        }

        val payload = JSONObject()
            .put("packageName", inputData.getString(KEY_PACKAGE).orEmpty())
            .put("title", inputData.getString(KEY_TITLE).orEmpty())
            .put("text", inputData.getString(KEY_TEXT).orEmpty())
            .put("postedAt", inputData.getLong(KEY_POSTED_AT, System.currentTimeMillis() / 1000L))
            .put("notificationId", inputData.getString(KEY_NOTIFICATION_ID).orEmpty())
            .toString()

        val timestamp = (System.currentTimeMillis() / 1000L).toString()
        val signature = hmacSha256Hex(secret, "$timestamp.$payload")

        val conn = (URL("$apiUrl/api/webhooks/android-noti").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10_000
            readTimeout = 10_000
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("X-Webhook-Timestamp", timestamp)
            setRequestProperty("X-Webhook-Signature", "sha256=$signature")
        }

        return@withContext try {
            conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            when {
                code in 200..299 -> Result.success()
                code in 500..599 -> Result.retry()
                else -> Result.failure()
            }
        } catch (_: Exception) {
            Result.retry()
        } finally {
            conn.disconnect()
        }
    }

    private fun hmacSha256Hex(secret: String, message: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(message.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    companion object {
        const val KEY_PACKAGE = "pkg"
        const val KEY_TITLE = "title"
        const val KEY_TEXT = "text"
        const val KEY_POSTED_AT = "postedAt"
        const val KEY_NOTIFICATION_ID = "notificationId"
        const val PREF_API_URL = "api_url"
        const val PREF_SECRET = "webhook_secret"

        fun securePrefs(context: Context) = EncryptedSharedPreferences.create(
            context,
            "agent_wealth_bridge_prefs",
            MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }
}
