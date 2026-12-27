package org.fmm.garden2027;

import android.net.Uri;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

final class SystemChannel implements WebViewCompat.WebMessageListener {
    private final GardenActivity activity;
    private final ThreadPoolExecutor worker = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(12));
    private final GardenUpdater updates;
    private boolean exporting;

    SystemChannel(GardenActivity activity) {
        this.activity = activity;
        updates = new GardenUpdater(activity);
    }

    void close() {
        updates.close();
        worker.shutdownNow();
    }

    @Override
    public void onPostMessage(WebView view, WebMessageCompat message, Uri sourceOrigin,
                              boolean mainFrame, JavaScriptReplyProxy reply) {
        if (!mainFrame || !activity.owns(view) || !GardenPolicy.ORIGIN.equals(sourceOrigin.toString())
                || message.getType() != WebMessageCompat.TYPE_STRING) return;
        String text = message.getData();
        if (text == null || text.length() > GardenPolicy.MAX_MESSAGE) return;
        final int id;
        final String action;
        final JSONObject command;
        try {
            command = new JSONObject(text);
            id = command.getInt("id");
            action = command.getString("action");
            if (id <= 0) return;
        } catch (JSONException error) {
            return;
        }
        switch (action) {
            case "updateCheck", "updateStatus", "updateDownload", "updateCancel", "updateInstall",
                    "updatePermission" -> respond(view, reply, id,
                    command.length() == 2 ? updates.command(action) : null);
            case "info" -> respond(view, reply, id, activity.info());
            case "fullscreen" -> respond(view, reply, id, Boolean.toString(activity.toggle()));
            case "exit" -> {
                respond(view, reply, id, "true");
                view.post(activity::finishAndRemoveTask);
            }
            case "protect", "unprotect", "photo" -> {
                boolean photo = action.equals("photo");
                if ((photo && exporting) || (!photo && text.length() > GardenPolicy.MAX_TEXT * 6 + 128)) {
                    respond(view, reply, id, null);
                    return;
                }
                if (photo) exporting = true;
                try {
                    worker.execute(() -> {
                        String result = null;
                        try {
                            String value = command.getString("value");
                            result = photo
                                    ? GardenPhotos.save(activity.getContentResolver(), command.getString("name"), value)
                                    : DeviceVault.transform(value, "protect".equals(action));
                        } catch (Exception ignored) {
                            // No secrets, server names or platform diagnostics cross this boundary.
                        }
                        String output = result;
                        activity.runOnUiThread(() -> {
                            if (photo) exporting = false;
                            respond(view, reply, id, output);
                        });
                    });
                } catch (RejectedExecutionException error) {
                    if (photo) exporting = false;
                    respond(view, reply, id, null);
                }
            }
            default -> respond(view, reply, id, null);
        }
    }

    private void respond(WebView view, JavaScriptReplyProxy reply, int id, String value) {
        if (!activity.owns(view) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        try {
            reply.postMessage(new JSONObject().put("id", id).put("ok", value != null)
                    .put("value", value == null ? "" : value).toString());
        } catch (JSONException | IllegalStateException ignored) {
            // The original document may already have been discarded.
        }
    }
}
