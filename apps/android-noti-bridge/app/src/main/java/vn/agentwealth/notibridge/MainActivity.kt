package vn.agentwealth.notibridge

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = WebhookUploader.securePrefs(this)

        val apiUrlInput = EditText(this).apply {
            hint = "https://agent-wealth.vercel.app"
            setText(prefs.getString(WebhookUploader.PREF_API_URL, "https://agent-wealth.vercel.app"))
        }
        val secretInput = EditText(this).apply {
            hint = "ANDROID_NOTI_WEBHOOK_SECRET"
            setText(prefs.getString(WebhookUploader.PREF_SECRET, ""))
        }
        val saveBtn = Button(this).apply {
            text = "Lưu cấu hình"
            setOnClickListener {
                prefs.edit()
                    .putString(WebhookUploader.PREF_API_URL, apiUrlInput.text.toString().trim())
                    .putString(WebhookUploader.PREF_SECRET, secretInput.text.toString().trim())
                    .apply()
                Toast.makeText(this@MainActivity, "Đã lưu cấu hình mã hóa", Toast.LENGTH_SHORT).show()
            }
        }
        val openPermBtn = Button(this).apply {
            text = "Cấp quyền Notification Listener"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
        }

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 48)
            addView(TextView(this@MainActivity).apply { text = "Agent Wealth Notification Bridge" })
            addView(apiUrlInput)
            addView(secretInput)
            addView(saveBtn)
            addView(openPermBtn)
        }
        setContentView(layout)
    }
}
