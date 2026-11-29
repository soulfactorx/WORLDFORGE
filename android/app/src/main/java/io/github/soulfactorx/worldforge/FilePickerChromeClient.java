package io.github.soulfactorx.worldforge;

import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * 파일 고르기: 안드로이드는 확장자로 파일 종류(MIME)를 거르는데 .charx·.risum·.wpk·.wfmove 같은 확장자는 종류가 등록돼 있지 않아
 * 그 파일들이 흐리게 나와 고를 수 없다. 받는 종류에 그런 확장자가 있으면 모든 파일을 보여 준다 (내용은 앱이 열어 보고 판단한다).
 */
public class FilePickerChromeClient extends BridgeWebChromeClient {

    public FilePickerChromeClient(Bridge bridge) { super(bridge); }

    /** 안드로이드가 모르는 확장자가 받는 종류에 있는가 */
    static boolean hasUnknownExtension(String[] accept) {
        MimeTypeMap mtm = MimeTypeMap.getSingleton();
        for (String a : accept) {
            String t = a == null ? "" : a.trim();
            if (t.startsWith(".") && mtm.getMimeTypeFromExtension(t.substring(1).toLowerCase()) == null) return true;
        }
        return false;
    }

    @Override
    public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (!hasUnknownExtension(params.getAcceptTypes())) return super.onShowFileChooser(webView, callback, params);
        return super.onShowFileChooser(webView, callback, new AnyFile(params));
    }

    /** 받는 종류만 「모든 파일」로 바꾼 고르기 설정 */
    private static final class AnyFile extends FileChooserParams {
        private final FileChooserParams base;
        AnyFile(FileChooserParams base) { this.base = base; }
        @Override public int getMode() { return base.getMode(); }
        @Override public String[] getAcceptTypes() { return new String[] { "*/*" }; }
        @Override public boolean isCaptureEnabled() { return false; }
        @Override public CharSequence getTitle() { return base.getTitle(); }
        @Override public String getFilenameHint() { return base.getFilenameHint(); }
        @Override public Intent createIntent() {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            return i;
        }
    }
}
