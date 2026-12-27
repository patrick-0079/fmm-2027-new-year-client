package org.fmm.garden2027;

import static org.fmm.garden2027.UpdatePolicy.require;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import org.fmm.garden2027.UpdatePolicy.Asset;
import org.fmm.garden2027.UpdatePolicy.Invalid;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;

final class GardenUpdater {
    private static final String REPO = BuildConfig.UPDATE_REPOSITORY;
    private static final String RELEASE = "https://api.github.com/repos/" + REPO + "/releases/latest";

    private final GardenActivity activity;
    private final File folder;
    // Keep network work separate from photos and credential storage.
    private final ThreadPoolExecutor worker = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(4));
    private String phase = "idle";
    private Asset asset;
    private File file;
    private Job job;
    private boolean shared;

    GardenUpdater(GardenActivity owner) {
        activity = owner;
        folder = new File(activity.getCacheDir(), "updates");
        worker.execute(() -> {
            File[] old = folder.listFiles();
            if (old == null) return;
            long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
            for (File f : old) {
                if (f.isFile() && f.getName().matches("garden-\\d+\\.apk(\\.part)?")
                        && (f.getName().endsWith(".part") || f.lastModified() < cutoff)) discard(f);
            }
        });
    }

    private static void discard(File f) {
        if (f != null && f.exists() && !f.delete()) {
            // The next launch also removes stale files from this cache.
        }
    }

    // All transitions and all external intents happen on the activity thread.
    String command(String action) {
        try {
            switch (action) {
                case "updateCheck" -> {
                    if (job == null) {
                        reset();
                        begin("checking");
                    }
                }
                case "updateDownload" -> {
                    if ("available".equals(phase)) begin("downloading");
                }
                case "updateCancel" -> {
                    if (!"opening".equals(phase)) reset();
                }
                case "updateInstall" -> {
                    if ("ready".equals(phase) || "opened".equals(phase)) {
                        if (permitted()) begin("opening");
                        else phase = "permission";
                    }
                }
                case "updatePermission" -> {
                    if ("permission".equals(phase) && activity.hasWindowFocus()) {
                        if (permitted()) phase = "ready";
                        else activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName())));
                    }
                }
                case "updateStatus" -> {
                    if ("permission".equals(phase) && permitted()) phase = "ready";
                }
                default -> { return null; }
            }
            JSONObject state = new JSONObject().put("phase", phase);
            if (asset != null) {
                state.put("version", asset.version).put("size", asset.size)
                        .put("received", job != null ? job.received : file != null ? asset.size : 0);
            }
            return state.toString();
        } catch (JSONException | RuntimeException error) {
            fail("failed");
            return "{\"phase\":\"failed\"}";
        }
    }

    private boolean permitted() {
        return activity.getPackageManager().canRequestPackageInstalls();
    }

    private void begin(String next) {
        phase = next;
        job = new Job(next, asset, file);
        job.work = worker.submit(job);
    }

    private void fail(String reason) {
        reset();
        phase = reason;
    }

    private void reset() {
        Job old = job;
        job = null;
        if (old != null && old.work != null) {
            old.work.cancel(true);
            worker.purge();
            HttpsURLConnection request = old.connection;
            if (request != null) new Thread(request::disconnect, "update-cancel").start();
        }
        if (!shared) discard(file);
        shared = false;
        asset = null;
        file = null;
        phase = "cancelled";
    }

    void close() {
        reset();
        worker.shutdownNow();
    }

    private void openInstaller() {
        if (!permitted()) {
            phase = "permission";
            return;
        }
        if (!activity.hasWindowFocus() || activity.isFinishing() || activity.isDestroyed()) {
            phase = "ready";
            return;
        }
        Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", file);
        Intent intent = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(intent);
        shared = true;
        phase = "opened";
    }

    private static Asset parse(byte[] data) throws JSONException, Invalid {
        JSONObject release = new JSONObject(new String(data, StandardCharsets.UTF_8));
        require(Boolean.FALSE.equals(release.get("draft")) && Boolean.FALSE.equals(release.get("prerelease")));
        String tag = release.getString("tag_name");
        if (UpdatePolicy.code(tag) <= BuildConfig.VERSION_CODE) return null;
        String name = "FMM-Garden-" + tag.substring(1, tag.length() - 5) + "-android.apk";
        JSONArray assets = release.getJSONArray("assets");
        Asset selected = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject item = assets.getJSONObject(i);
            if (!name.equals(item.optString("name"))) continue;
            require(selected == null && "uploaded".equals(item.getString("state")));
            Object size = item.get("size");
            require(size instanceof Integer || size instanceof Long);
            selected = new Asset(REPO, tag, item.getLong("size"), item.getString("digest"),
                    item.getString("browser_download_url"));
        }
        require(selected != null);
        return selected;
    }

    @SuppressWarnings("deprecation")
    private void verifyPackage(File apk, Asset expected) throws Exception {
        expected.verify(apk);
        PackageManager pm = activity.getPackageManager();
        PackageInfo current = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo next = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
        require(next != null && current.packageName.equals(next.packageName)
                && next.getLongVersionCode() > current.getLongVersionCode()
                && expected.version.equals(next.versionName) && next.getLongVersionCode() == expected.code
                && current.signingInfo != null && next.signingInfo != null);
        Signature[] signers = current.signingInfo.getApkContentsSigners();
        require(signers != null && signers.length > 0 && Arrays.equals(signers, next.signingInfo.getApkContentsSigners()));
    }

    private final class Job implements Runnable {
        private final String action;
        private final Asset expected;
        private final File existing;
        private volatile long received;
        private volatile HttpsURLConnection connection;
        private Future<?> work;

        Job(String action, Asset asset, File file) {
            this.action = action;
            expected = asset;
            existing = file;
        }

        private void transfer(String url, OutputStream output, boolean metadata) throws IOException {
            long deadline = SystemClock.elapsedRealtime() + (metadata ? 15000 : 600000);
            for (int i = 0; ; i++) {
                if (Thread.currentThread().isInterrupted()) throw new IOException();
                HttpsURLConnection request = (HttpsURLConnection) new URL(url).openConnection();
                connection = request;
                try {
                    request.setInstanceFollowRedirects(false);
                    request.setConnectTimeout(12000);
                    request.setReadTimeout(15000);
                    request.setUseCaches(false);
                    request.setRequestProperty("User-Agent", "FMM-Garden-Android");
                    request.setRequestProperty("Accept-Encoding", "identity");
                    request.setRequestProperty("Accept", metadata ? "application/vnd.github+json" : "application/octet-stream");
                    int status = request.getResponseCode();
                    if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                        require(!metadata && i < 3);
                        url = UpdatePolicy.mirror(request.getHeaderField("Location"));
                        continue;
                    }
                    if (status != 200) throw new IOException();
                    if (!metadata && request.getHeaderField("Content-Length") != null)
                        require(request.getContentLengthLong() == expected.size);
                    byte[] buffer = new byte[64 * 1024];
                    long limit = metadata ? UpdatePolicy.MAX_METADATA : expected.size;
                    try (InputStream in = request.getInputStream()) {
                        int n;
                        while ((n = in.read(buffer)) != -1) {
                            if (Thread.currentThread().isInterrupted() || SystemClock.elapsedRealtime() > deadline)
                                throw new IOException();
                            require(received + n <= limit);
                            output.write(buffer, 0, n);
                            received += n;
                        }
                    }
                    require(metadata || received == expected.size);
                    return;
                } finally {
                    connection = null;
                    request.disconnect();
                }
            }
        }

        private File download() throws Exception {
            if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException();
            File part = File.createTempFile("garden-", ".apk.part", folder);
            File apk = new File(folder, part.getName().substring(0, part.getName().length() - 5));
            try {
                try (FileOutputStream out = new FileOutputStream(part)) {
                    transfer(expected.url, out, false);
                }
                if (apk.exists() || !part.renameTo(apk)) throw new IOException();
                activity.runOnUiThread(() -> { if (job == this) phase = "verifying"; });
                verifyPackage(apk, expected);
                return apk;
            } catch (Exception failure) {
                discard(apk);
                throw failure;
            } finally {
                discard(part);
            }
        }

        @Override public void run() {
            try {
                if ("checking".equals(action)) {
                    ByteArrayOutputStream body = new ByteArrayOutputStream();
                    transfer(RELEASE, body, true);
                    Asset offered = parse(body.toByteArray());
                    activity.runOnUiThread(() -> {
                        if (job != this) return;
                        job = null;
                        asset = offered;
                        phase = offered == null ? "current" : "available";
                    });
                } else if ("downloading".equals(action)) {
                    File apk = download();
                    activity.runOnUiThread(() -> {
                        if (job != this) {
                            discard(apk);
                            return;
                        }
                        job = null;
                        file = apk;
                        phase = "ready";
                    });
                } else {
                    // Re-check the exact file and the package identity after confirmation.
                    verifyPackage(existing, expected);
                    activity.runOnUiThread(() -> {
                        if (job != this) return;
                        job = null;
                        try {
                            openInstaller();
                        } catch (RuntimeException unavailable) {
                            fail("failed");
                        }
                    });
                }
            } catch (Exception error) {
                String reason = error instanceof Invalid || error instanceof JSONException ? "invalid"
                        : "checking".equals(action) ? "offline" : "failed";
                activity.runOnUiThread(() -> { if (job == this) fail(reason); });
            }
        }
    }
}
