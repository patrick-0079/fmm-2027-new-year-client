package org.fmm.garden2027;

import org.junit.Test;
import static org.junit.Assert.*;

public final class GardenPolicyTest {
    @Test public void packagedFilesOnly() {
        assertEquals("text/html", GardenPolicy.mimeType("index.html"));
        assertEquals("text/javascript", GardenPolicy.mimeType("assets/game-5a6b.js"));
        assertEquals("application/octet-stream", GardenPolicy.mimeType("packs/winter-135.pack"));
        for (String path : new String[]{"../app.js", "assets/%2fsecret.js", "assets/.env",
                "assets/test.js.map", "assets/../../index.html", "/index.html", "app.js?secret"})
            assertNull(path, GardenPolicy.mimeType(path));
    }

    @Test public void restrictLoginAndTicketRequests() {
        assertTrue(GardenPolicy.isGameRequest("https://example.invalid:4242/api/login", "HEAD"));
        assertTrue(GardenPolicy.isGameRequest("http://127.0.0.1:15790/api/ticket", "POST"));
        assertTrue(GardenPolicy.isGameRequest("https://example.invalid/api/logout", "OPTIONS"));
        assertFalse(GardenPolicy.isGameRequest("https://example.invalid/api/ticket", "GET"));
        assertFalse(GardenPolicy.isGameRequest("https://example.invalid/api/logout", "HEAD"));
        for (String url : new String[]{"http://example.invalid/api/login", "file:///api/login",
                "https://example.invalid/api/login?a", "https://example.invalid/api/login#ref",
                "https://user@example.invalid/api/login", GardenPolicy.ORIGIN + "/api/login",
                "http://127.0.0.1.example.invalid/api/login", "https://example.invalid/script.js"})
            assertFalse(url, GardenPolicy.isGameRequest(url, "POST"));
    }

    @Test public void fontsAndLicensesStayOnThePackagedOrigin() {
        assertTrue(GardenPolicy.CSP.contains("font-src 'self';"));
        assertEquals("font/woff2", GardenPolicy.mimeType("assets/round-ab12.woff2"));
        assertEquals("font/woff2", GardenPolicy.mimeType("assets/script-a_B4.woff2"));
        assertEquals("text/plain", GardenPolicy.mimeType("starbay-round-OFL.txt"));
        assertEquals("text/plain", GardenPolicy.mimeType("starbay-script-OFL.txt"));
        assertEquals("text/plain", GardenPolicy.mimeType("third-party-licenses.md"));
        for (String name : new String[]{"script.woff2", "packs/script.woff2", "assets/script.ttf",
                "assets/OFL.txt", "starbay-OFL.txt", "starbay-round-OFL.txt?raw", "assets/../script.woff2"})
            assertNull(name, GardenPolicy.mimeType(name));
    }

    @Test public void safePhotoNames() {
        byte[] data = new byte[40];
        byte[] signature = {(byte) 0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10};
        System.arraycopy(signature, 0, data, 0, signature.length);
        assertEquals("FMM-___花园.png", GardenPolicy.pngName("../花园.PNG", data));
        assertThrows(IllegalArgumentException.class, () -> GardenPolicy.pngName("photo", new byte[60]));
        assertThrows(IllegalArgumentException.class, () -> GardenPolicy.pngName("photo", signature));
    }
}
