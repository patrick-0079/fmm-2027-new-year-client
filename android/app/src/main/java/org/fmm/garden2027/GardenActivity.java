package org.fmm.garden2027;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.Collections;

public final class GardenActivity extends Activity {
    private WebView game;
    private FrameLayout root;
    private SystemChannel channel;
    private boolean suspended = true;
    private boolean fullscreen = true;
    private boolean failed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) fullscreen = state.getBoolean("fullscreen", true);
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff101835);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                int sides = WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                if (!fullscreen) sides |= WindowInsets.Type.systemBars();
                Insets space = insets.getInsets(sides);
                view.setPadding(space.left, space.top, space.right, space.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        try {
            startGame();
        } catch (RuntimeException error) {
            failure();
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void startGame() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        game = new WebView(this);
        game.setBackgroundColor(0xff101835);
        game.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        if (Build.VERSION.SDK_INT >= 30)
            game.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setSupportZoom(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setTextZoom(100);
        CookieManager.getInstance().setAcceptCookie(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(game, false);
        game.setWebViewClient(new LocalSite(getAssets(), this::failure));
        game.setWebChromeClient(new WebChromeClient());
        game.setDownloadListener((url, agent, disposition, type, size) -> {});
        channel = new SystemChannel(this);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(game, "FmmSystem", Collections.singleton(GardenPolicy.ORIGIN), channel);
        } else {
            failure();
            return;
        }
        root.addView(game);
        game.loadUrl(GardenPolicy.ENTRY);
        game.requestFocus();
    }

    boolean owns(WebView source) {
        return source == game && !isFinishing() && !isDestroyed() && !failed
                && GardenPolicy.ENTRY.equals(source.getUrl());
    }

    private void failure() {
        if (failed || isFinishing() || isDestroyed()) return;
        failed = true;
        release();
        new AlertDialog.Builder(this).setTitle(R.string.app_name).setMessage(R.string.system_error)
                .setCancelable(false).setPositiveButton(R.string.close, (dialog, which) -> finish()).show();
    }

    String info() {
        return "{\"runtime\":\"android\",\"version\":" + JSONObject.quote(BuildConfig.VERSION_NAME)
                + ",\"fullscreen\":" + fullscreen + ",\"suspended\":" + suspended + "}";
    }

    private void send(String name) {
        if (game != null && owns(game)) game.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('fmm-device',{detail:" + JSONObject.quote(name) + "}))", null);
    }

    private void back() {
        if (game != null && owns(game)) send("back");
        else finish();
    }

    // Android 10–12 dispatch Back here. Newer devices use the callback registered in onCreate.
    @Override
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    boolean toggle() {
        fullscreen = !fullscreen;
        bars();
        return fullscreen;
    }

    @SuppressWarnings("deprecation")
    private void bars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (fullscreen) controller.hide(WindowInsets.Type.systemBars());
            else controller.show(WindowInsets.Type.systemBars());
            root.requestApplyInsets();
        } else {
            getWindow().getDecorView().setSystemUiVisibility(fullscreen ?
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) bars();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("fullscreen", fullscreen);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onPause() {
        suspended = true;
        send("pause");
        if (game != null) game.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        suspended = false;
        if (game != null) game.onResume();
        bars();
        send("resume");
    }

    private void release() {
        if (channel != null) channel.close();
        if (game != null) {
            root.removeView(game);
            game.destroy();
            game = null;
        }
    }

    @Override
    protected void onDestroy() {
        release();
        super.onDestroy();
    }
}
