package org.fmm.garden2027;

import android.content.res.AssetManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

final class LocalSite extends WebViewClient {
    private final AssetManager assets;
    private final Runnable failure;

    LocalSite(AssetManager assets, Runnable failure) {
        this.assets = assets;
        this.failure = failure;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return !request.isForMainFrame() || !GardenPolicy.ENTRY.equals(request.getUrl().toString());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (GardenPolicy.isGameRequest(url, request.getMethod()) && !request.isForMainFrame()) return null;
        if (!"GET".equals(request.getMethod()) || !url.startsWith(GardenPolicy.ORIGIN + "/"))
            return denied();
        String path = url.substring(GardenPolicy.ORIGIN.length() + 1);
        String type = GardenPolicy.mimeType(path);
        if (type == null || (request.isForMainFrame() && !GardenPolicy.ENTRY.equals(url))) return denied();
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", GardenPolicy.CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-store");
        headers.put("Referrer-Policy", "no-referrer");
        String encoding = type.startsWith("text/") || type.equals("application/json") ? "UTF-8" : null;
        try {
            return new WebResourceResponse(type, encoding, 200, "OK", headers, assets.open(path));
        } catch (IOException error) {
            return denied();
        }
    }

    private WebResourceResponse denied() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null,
                new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
        if (request.isForMainFrame()) failure.run();
    }

    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail details) {
        failure.run();
        return true;
    }
}
