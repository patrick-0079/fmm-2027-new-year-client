package org.fmm.garden2027;

import java.net.URI;
import java.util.Map;
import java.util.regex.Pattern;

final class GardenPolicy {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String ENTRY = ORIGIN + "/index.html";
    static final int MAX_TEXT = 16384;
    static final int MAX_IMAGE = 16 * 1024 * 1024;
    static final int MAX_MESSAGE = 23 * 1024 * 1024;
    static final String CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
            + "style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; "
            + "media-src 'self' data: blob:; worker-src 'self' blob:; "
            + "connect-src 'self' https: wss: http://localhost:* ws://localhost:* "
            + "http://127.0.0.1:* ws://127.0.0.1:*; base-uri 'none'; object-src 'none'; "
            + "form-action 'none'; frame-ancestors 'none'; frame-src 'none'";
    private static final Pattern PATH = Pattern.compile(
            "(?:index\\.html|star\\.svg|game-packs\\.json|third-party-licenses\\.md|"
            + "(?:assets|packs)/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)");
    private static final Map<String, String> TYPES = Map.ofEntries(
            Map.entry("html", "text/html"), Map.entry("css", "text/css"),
            Map.entry("js", "text/javascript"), Map.entry("wasm", "application/wasm"),
            Map.entry("jpg", "image/jpeg"), Map.entry("png", "image/png"),
            Map.entry("webp", "image/webp"), Map.entry("svg", "image/svg+xml"),
            Map.entry("md", "text/plain"), Map.entry("json", "application/json"),
            Map.entry("pack", "application/octet-stream"));

    static String mimeType(String path) {
        if ("starbay-script-OFL.txt".equals(path) || "starbay-round-OFL.txt".equals(path))
            return "text/plain";
        if (path == null || !PATH.matcher(path).matches()) return null;
        if (path.endsWith(".woff2")) return path.startsWith("assets/") ? "font/woff2" : null;
        return TYPES.get(path.substring(path.lastIndexOf('.') + 1));
    }

    static boolean isGameRequest(String source, String method) {
        try {
            URI url = URI.create(source);
            if (url.getHost() == null || url.getRawUserInfo() != null
                    || url.getRawQuery() != null || url.getFragment() != null
                    || "appassets.androidplatform.net".equalsIgnoreCase(url.getHost())) return false;
            boolean loopback = "localhost".equals(url.getHost()) || "127.0.0.1".equals(url.getHost());
            if (!"https".equals(url.getScheme()) && !(loopback && "http".equals(url.getScheme()))) return false;
            if ("HEAD".equals(method)) return "/api/login".equals(url.getRawPath());
            return ("POST".equals(method) || "OPTIONS".equals(method))
                    && url.getRawPath().matches("/api/(login|ticket|logout)");
        } catch (IllegalArgumentException error) {
            return false;
        }
    }

    static String pngName(String name, byte[] bytes) {
        if (name.length() > 180 || bytes.length < 33 || bytes.length > MAX_IMAGE)
            throw new IllegalArgumentException();
        byte[] signature = {(byte) 0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10};
        for (int i = 0; i < signature.length; i++)
            if (bytes[i] != signature[i]) throw new IllegalArgumentException();
        String safe = name.replaceFirst("(?i)\\.png$", "").replaceAll("[^\\p{L}\\p{N} _-]", "_");
        return "FMM-" + safe.substring(0, Math.min(safe.length(), 60)) + ".png";
    }

    private GardenPolicy() {}
}
