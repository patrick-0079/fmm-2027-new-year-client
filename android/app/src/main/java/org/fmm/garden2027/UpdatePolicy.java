package org.fmm.garden2027;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The web page cannot supply a package, destination, digest or URL. */
final class UpdatePolicy {
    static final long MAX_SIZE = 512L * 1024 * 1024;
    static final int MAX_METADATA = 1024 * 1024;
    private static final Pattern STABLE =
            Pattern.compile("v(0|[1-9]\\d{0,2})\\.(0|[1-9]\\d?)\\.(0|[1-9]\\d?)-main");

    static final class Invalid extends IOException { }

    static void require(boolean ok) throws Invalid {
        if (!ok) throw new Invalid();
    }

    static int code(String tag) throws Invalid {
        Matcher match = STABLE.matcher(tag);
        require(match.matches());
        return Integer.parseInt(match.group(1)) * 10000 + Integer.parseInt(match.group(2)) * 100
                + Integer.parseInt(match.group(3));
    }

    static String mirror(String value) throws Invalid {
        require(value != null);
        try {
            URI uri = URI.create(value);
            require("https".equals(uri.getScheme()) && uri.getPort() == -1
                    && uri.getUserInfo() == null && uri.getFragment() == null
                    && ("release-assets.githubusercontent.com".equals(uri.getHost())
                    || "objects.githubusercontent.com".equals(uri.getHost())));
            return value;
        } catch (IllegalArgumentException badUri) {
            throw new Invalid();
        }
    }

    static final class Asset {
        final String version;
        final int code;
        final long size;
        final String url;
        private final String digest;

        Asset(String repository, String tag, long size, String digest, String download) throws Invalid {
            code = code(tag);
            version = tag.substring(1, tag.length() - 5);
            url = "https://github.com/" + repository + "/releases/download/" + tag
                    + "/FMM-Garden-" + version + "-android.apk";
            require(url.equals(download) && size > 0 && size <= MAX_SIZE && digest.matches("sha256:[a-f0-9]{64}"));
            this.size = size;
            this.digest = digest.substring(7);
        }

        void verify(File file) throws IOException, NoSuchAlgorithmException {
            require(file.isFile() && file.length() == size);
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            byte[] block = new byte[64 * 1024];
            long read = 0;
            try (FileInputStream in = new FileInputStream(file)) {
                int count;
                while ((count = in.read(block)) != -1) {
                    if (Thread.currentThread().isInterrupted()) throw new IOException();
                    read += count;
                    require(read <= size);
                    hash.update(block, 0, count);
                }
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : hash.digest()) {
                hex.append(Character.forDigit((b >> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
            }
            require(size == read && digest.contentEquals(hex));
        }
    }
}
