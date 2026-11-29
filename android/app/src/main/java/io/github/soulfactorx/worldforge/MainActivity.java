package io.github.soulfactorx.worldforge;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 앱 안의 플러그인은 브리지를 만들기 전에 등록한다
        registerPlugin(KeepAlivePlugin.class);
        super.onCreate(savedInstanceState);
        // .charx·.risum 같은 확장자 파일도 고를 수 있게
        bridge.getWebView().setWebChromeClient(new FilePickerChromeClient(bridge));
    }

    @Override
    public void onResume() {
        super.onResume();
        KeepAlivePlugin.setForeground(true);
    }

    @Override
    public void onPause() {
        super.onPause();
        KeepAlivePlugin.setForeground(false);
    }
}
