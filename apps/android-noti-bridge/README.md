# Track 2 — Android `NotificationListenerService` Bridge APK

App Android Kotlin tối giản (~150 LOC core) thay thế MacroDroid trả phí:
- **Zero `READ_SMS`**, zero analytics, `android:allowBackup="false"`.
- Chỉ cho phép 5 package ngân hàng (`com.VCB`, `com.vn.vib.mobilebanking`, `com.shinhan.global.vn.bank`, `com.vnpay.vpbankonline`, `com.mbmobile`).
- **Lọc bỏ OTP/CVV/PIN ngay trên thiết bị** trước khi gửi mạng.
- Lưu `ANDROID_NOTI_WEBHOOK_SECRET` trong `EncryptedSharedPreferences`, ký `HMAC-SHA256("${timestamp}.${body}")` và retry nền bằng `WorkManager`.
- Build APK debug cục bộ bằng Android Studio hoặc `./gradlew assembleDebug` (cần JDK 17 + Android SDK 35).
