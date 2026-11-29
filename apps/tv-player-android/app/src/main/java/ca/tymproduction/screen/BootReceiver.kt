package ca.tymproduction.screen

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Automatically starts TYM Screen after a TV reboot / power restoration where OS permits.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            val launch = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            runCatching { context.startActivity(launch) }
        }
    }
}
