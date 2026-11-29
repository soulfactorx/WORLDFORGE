package io.github.soulfactorx.worldforge;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.getcapacitor.CapacitorWebView;
import java.lang.ref.WeakReference;

/**
 * AI 작업 중에는 앱이 뒤로 가도 웹 페이지가 "보이는 중"으로 남게 한다.
 * 웹뷰는 창이 숨으면 페이지를 숨김 상태로 바꿔 타이머를 늦춘다 — 작업 중에만 그것을 막고, 끝나면 실제 상태로 돌린다.
 */
public class KeepAliveWebView extends CapacitorWebView {

    private static WeakReference<KeepAliveWebView> current = new WeakReference<>(null);
    private static volatile boolean keepVisible = false;
    private int actual = View.VISIBLE;

    public KeepAliveWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
        current = new WeakReference<>(this);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        actual = visibility;
        super.onWindowVisibilityChanged(keepVisible ? View.VISIBLE : visibility);
    }

    /** 작업 시작·끝에 부른다 (UI 스레드가 아니어도 된다) */
    static void setKeepVisible(boolean on) {
        keepVisible = on;
        KeepAliveWebView v = current.get();
        if (v == null) return;
        v.post(() -> v.applyVisibility());
    }

    private void applyVisibility() {
        super.onWindowVisibilityChanged(keepVisible ? View.VISIBLE : actual);
    }
}
