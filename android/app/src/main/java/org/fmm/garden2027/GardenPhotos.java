package org.fmm.garden2027;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import java.io.IOException;
import java.io.OutputStream;

final class GardenPhotos {
    static String save(ContentResolver resolver, String name, String value) throws IOException {
        byte[] png = Base64.decode(value, Base64.NO_WRAP);
        String fileName = GardenPolicy.pngName(name, png);
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(png, 0, png.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0 ||
                bounds.outWidth > 8192 || bounds.outHeight > 8192) throw new IOException();
        ContentValues fields = new ContentValues();
        fields.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
        fields.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        fields.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/芙芙的跨年夜");
        fields.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri item = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, fields);
        if (item == null) throw new IOException();
        boolean saved = false;
        try {
            try (OutputStream output = resolver.openOutputStream(item, "w")) {
                if (output == null) throw new IOException();
                output.write(png);
            }
            fields.clear();
            fields.put(MediaStore.Images.Media.IS_PENDING, 0);
            saved = resolver.update(item, fields, null, null) == 1;
            if (!saved) throw new IOException();
            return "true";
        } finally {
            if (!saved) resolver.delete(item, null, null);
        }
    }

    private GardenPhotos() {}
}
