package vn.agentwealth.notibridge

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class BankNotificationListener : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val pkg = sbn.packageName ?: return
        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))
            ?.toString()
            .orEmpty()
            .trim()

        if (!NotificationFilter.shouldForward(pkg, title, text)) {
            return
        }

        val input = Data.Builder()
            .putString(WebhookUploader.KEY_PACKAGE, pkg)
            .putString(WebhookUploader.KEY_TITLE, title)
            .putString(WebhookUploader.KEY_TEXT, text)
            .putLong(WebhookUploader.KEY_POSTED_AT, sbn.postTime / 1000L)
            .putString(WebhookUploader.KEY_NOTIFICATION_ID, sbn.key)
            .build()

        val request = OneTimeWorkRequestBuilder<WebhookUploader>()
            .setInputData(input)
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build(),
            )
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(applicationContext).enqueue(request)
    }
}
