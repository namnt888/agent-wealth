package vn.agentwealth.notibridge

/**
 * On-device bank package allowlist and hard OTP/CVV/PIN drop guard.
 * Matches server-side checks in apps/web/src/app/api/webhooks/android-noti/route.ts.
 */
object NotificationFilter {
    val ALLOWED_PACKAGES: Set<String> = setOf(
        "com.VCB",
        "com.vn.vib.mobilebanking",
        "com.shinhan.global.vn.bank",
        "com.vnpay.vpbankonline",
        "com.mbmobile",
    )

    private val SENSITIVE_REGEX = Regex(
        pattern = """\b(OTP|mã\s*xác\s*thực|ma\s*xac\s*thuc|verification\s*code|CVV|CVC|PIN|mật\s*khẩu|mat\s*khau)\b""",
        options = setOf(RegexOption.IGNORE_CASE),
    )

    fun shouldForward(packageName: String, title: String, text: String): Boolean {
        if (!ALLOWED_PACKAGES.contains(packageName)) return false
        if (text.isBlank()) return false
        val combined = "$title $text"
        return !SENSITIVE_REGEX.containsMatchIn(combined)
    }
}
