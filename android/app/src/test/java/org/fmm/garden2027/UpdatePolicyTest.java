package org.fmm.garden2027;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.nio.file.Files;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

public class UpdatePolicyTest {
    private static final String URL =
            "https://github.com/example/game/releases/download/v2.10.0-main/FMM-Garden-2.10.0-android.apk";
    private static final String HASH =
            "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    @Rule public TemporaryFolder temp = new TemporaryFolder();

    @Test public void versionMatchesPackageCodeAndOrdersNumerically() throws Exception {
        assertEquals(BuildConfig.VERSION_CODE, UpdatePolicy.code("v" + BuildConfig.VERSION_NAME + "-main"));
        assertEquals(21000, UpdatePolicy.code("v2.10.0-main"));
        for (String bad : new String[]{"v2.1.0-preview", "v2.0.0", "2.0.1-main", "v02.1.0-main",
                "v2.1.0-rc-main", "v2.1.101-main", "v2.100.0-main", "v99999.0.0-main"}) {
            assertThrows(UpdatePolicy.Invalid.class, () -> UpdatePolicy.code(bad));
        }
    }

    @Test public void onlyOfficialAssetHostsAndSecureTransport() throws Exception {
        String mirror = "https://release-assets.githubusercontent.com/some/path?a=1";
        assertEquals(mirror, UpdatePolicy.mirror(mirror));
        for (String bad : new String[]{null, "/file", "https://foreign.invalid/file",
                mirror.replace("https:", "http:"), mirror.replace("com/", "com:8000/"),
                mirror.replace("com/", "com.foreign.invalid/"), mirror + "#fragment"}) {
            assertThrows(UpdatePolicy.Invalid.class, () -> UpdatePolicy.mirror(bad));
        }
        for (String bad : new String[]{URL + "/other", URL.replace("2.10.0", "2.1.0"),
                URL.replace("android.apk", "windows-x64.msi")}) {
            assertThrows(UpdatePolicy.Invalid.class, () -> asset(3, HASH, bad));
        }
    }

    private UpdatePolicy.Asset asset(long size, String sha, String url) throws Exception {
        return new UpdatePolicy.Asset("example/game", "v2.10.0-main", size, sha, url);
    }

    @Test public void lengthAndShaMustStillMatchAtConfirmation() throws Exception {
        assertThrows(UpdatePolicy.Invalid.class, () -> asset(0, HASH, URL));
        assertThrows(UpdatePolicy.Invalid.class, () -> asset(UpdatePolicy.MAX_SIZE + 1, HASH, URL));
        assertThrows(UpdatePolicy.Invalid.class, () -> asset(3, "", URL));
        UpdatePolicy.Asset info = asset(3, HASH, URL);
        assertEquals("2.10.0", info.version);
        File apk = temp.newFile("update.apk");
        Files.write(apk.toPath(), new byte[]{97,98,99});
        info.verify(apk);
        for (byte[] bad : new byte[][]{{97,98}, {97,98,100}, {97,98,99,100}}) {
            Files.write(apk.toPath(), bad);
            assertThrows(UpdatePolicy.Invalid.class, () -> info.verify(apk));
        }
    }
}
