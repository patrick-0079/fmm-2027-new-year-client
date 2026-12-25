package org.fmm.garden2027;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class DeviceVault {
    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "garden.accounts.v1";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private static SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        if (!create) throw new GeneralSecurityException();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }

    static String transform(String value, boolean encrypt) throws Exception {
        if (value.isEmpty() || value.length() > GardenPolicy.MAX_TEXT)
            throw new IllegalArgumentException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        if (encrypt) {
            cipher.init(Cipher.ENCRYPT_MODE, key(true));
            byte[] iv = cipher.getIV();
            if (iv.length != IV_BYTES) throw new GeneralSecurityException();
            byte[] data = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] record = ByteBuffer.allocate(IV_BYTES + data.length).put(iv).put(data).array();
            String encoded = Base64.encodeToString(record, Base64.NO_WRAP);
            if (encoded.length() > GardenPolicy.MAX_TEXT) throw new IllegalArgumentException();
            return encoded;
        }
        byte[] record = Base64.decode(value, Base64.NO_WRAP);
        if (record.length <= IV_BYTES + TAG_BITS / 8) throw new GeneralSecurityException();
        cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(TAG_BITS, record, 0, IV_BYTES));
        return new String(cipher.doFinal(record, IV_BYTES, record.length - IV_BYTES), StandardCharsets.UTF_8);
    }

    private DeviceVault() {}
}
