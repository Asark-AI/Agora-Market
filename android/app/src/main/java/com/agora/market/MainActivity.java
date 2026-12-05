package com.agora.market;

import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
	private FrameLayout appSplash;
	private WebView appWebView;
	private boolean splashVisible = true;
	private View splashProgressTrack;
	private TextView splashMessage;

	private void showExactSplash() {
		appSplash = new FrameLayout(this);
		appSplash.setLayoutParams(new FrameLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.MATCH_PARENT
		));
		appSplash.setBackgroundColor(Color.BLACK);

		ImageView artwork = new ImageView(this);
		artwork.setLayoutParams(new FrameLayout.LayoutParams(
			ViewGroup.LayoutParams.MATCH_PARENT,
			ViewGroup.LayoutParams.MATCH_PARENT
		));
		artwork.setScaleType(ImageView.ScaleType.FIT_CENTER);
		artwork.setAdjustViewBounds(true);
		artwork.setImageResource(R.drawable.agora_splash);
		appSplash.addView(artwork);

		splashProgressTrack = new View(this);
		GradientDrawable trackBackground = new GradientDrawable();
		trackBackground.setColor(Color.rgb(42, 28, 10));
		trackBackground.setCornerRadius(24f);
		splashProgressTrack.setBackground(trackBackground);
		appSplash.addView(splashProgressTrack);

		splashMessage = new TextView(this);
		splashMessage.setText("Connecting to Agora...");
		splashMessage.setTextColor(Color.rgb(240, 223, 195));
		splashMessage.setTextSize(14f);
		splashMessage.setGravity(Gravity.CENTER);
		splashMessage.setBackgroundColor(Color.rgb(5, 3, 1));
		appSplash.addView(splashMessage);

		((ViewGroup) getWindow().getDecorView()).addView(appSplash);
		appSplash.bringToFront();
		appSplash.post(this::layoutSplashControls);
	}

	private void layoutSplashControls() {
		if (appSplash == null || appSplash.getWidth() == 0 || appSplash.getHeight() == 0) {
			return;
		}
		float scale = Math.min(appSplash.getWidth() / 691f, appSplash.getHeight() / 1536f);
		int artworkWidth = Math.round(691f * scale);
		int artworkHeight = Math.round(1536f * scale);
		int offsetX = (appSplash.getWidth() - artworkWidth) / 2;
		int offsetY = (appSplash.getHeight() - artworkHeight) / 2;

		FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
			Math.round(349f * scale),
			Math.max(3, Math.round(13f * scale)),
			Gravity.TOP | Gravity.LEFT
		);
		progressParams.leftMargin = offsetX + Math.round(171f * scale);
		progressParams.topMargin = offsetY + Math.round(925f * scale);
		splashProgressTrack.setLayoutParams(progressParams);

		FrameLayout.LayoutParams messageParams = new FrameLayout.LayoutParams(
			Math.round(553f * scale),
			Math.max(12, Math.round(34f * scale)),
			Gravity.TOP | Gravity.LEFT
		);
		messageParams.leftMargin = offsetX + Math.round(69f * scale);
		messageParams.topMargin = offsetY + Math.round(956f * scale);
		splashMessage.setLayoutParams(messageParams);
	}

	private void hideExactSplash() {
		if (!splashVisible || appSplash == null) {
			return;
		}
		splashVisible = false;
		appSplash.animate()
			.alpha(0f)
			.setDuration(180)
			.withEndAction(() -> {
				ViewGroup parent = (ViewGroup) appSplash.getParent();
				if (parent != null) {
					parent.removeView(appSplash);
				}
				appSplash = null;
				if (appWebView != null) {
					appWebView.setAlpha(1f);
				}
			})
			.start();
	}

	private void hideSystemBars() {
		getWindow().setStatusBarColor(Color.TRANSPARENT);
		getWindow().setNavigationBarColor(Color.TRANSPARENT);
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
			getWindow().setStatusBarContrastEnforced(false);
			getWindow().setNavigationBarContrastEnforced(false);
		}

		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
			WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
			getWindow().getDecorView().setSystemUiVisibility(
				View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
				View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
				View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
			);
			android.view.WindowInsetsController controller = getWindow().getInsetsController();
			if (controller != null) {
				controller.show(WindowInsets.Type.statusBars());
				controller.hide(WindowInsets.Type.navigationBars());
				controller.setSystemBarsAppearance(
					0,
					android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
				);
				controller.setSystemBarsBehavior(
					android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
				);
			}
		} else {
			getWindow().getDecorView().setSystemUiVisibility(
				View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
				View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
				View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
				View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
				View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
			);
		}
	}

	private boolean isNetworkAvailable() {
		ConnectivityManager connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
		if (connectivityManager == null) {
			return true;
		}

		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
			Network network = connectivityManager.getActiveNetwork();
			if (network == null) {
				return false;
			}
			NetworkCapabilities capabilities = connectivityManager.getNetworkCapabilities(network);
			return capabilities != null &&
				capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
				capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
		}

		NetworkInfo networkInfo = connectivityManager.getActiveNetworkInfo();
		return networkInfo != null && networkInfo.isConnected();
	}

	@Override
	public void onCreate(Bundle savedInstanceState) {
		super.onCreate(savedInstanceState);
		hideSystemBars();

		appWebView = getBridge().getWebView();
		showExactSplash();
		appWebView.setAlpha(0f);

		WebSettings settings = appWebView.getSettings();
		settings.setDomStorageEnabled(true);
		settings.setDatabaseEnabled(true);
		settings.setJavaScriptEnabled(true);
		appWebView.setVerticalScrollBarEnabled(false);
		appWebView.setHorizontalScrollBarEnabled(false);
		appWebView.setOverScrollMode(View.OVER_SCROLL_NEVER);

		CookieManager cookieManager = CookieManager.getInstance();
		cookieManager.setAcceptCookie(true);
		cookieManager.setAcceptThirdPartyCookies(appWebView, true);

		getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
			@Override
			public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
				Uri url = request.getUrl();
				if ("https".equals(url.getScheme()) && "agora-market-7s2m.vercel.app".equals(url.getHost())) {
					return false;
				}
				return super.shouldOverrideUrlLoading(view, request);
			}

			@Override
			public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
				super.onReceivedError(view, request, error);
				if (request != null && request.isForMainFrame() && !isNetworkAvailable()) {
					view.loadUrl(getBridge().getLocalUrl() + "/offline.html");
				}
			}

			@Override
			public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
				super.onReceivedHttpError(view, request, errorResponse);
				if (request != null && request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 500 && !isNetworkAvailable()) {
					view.loadUrl(getBridge().getLocalUrl() + "/offline.html");
				}
			}

			@Override
			public void onPageFinished(WebView view, String url) {
				super.onPageFinished(view, url);
				hideExactSplash();
			}
		});
	}

	@Override
	public void onWindowFocusChanged(boolean hasFocus) {
		super.onWindowFocusChanged(hasFocus);
		if (hasFocus) {
			hideSystemBars();
		}
	}
}
