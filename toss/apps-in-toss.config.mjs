import { defineConfig } from '@apps-in-toss/web-framework/config';

// appName은 앱인토스 콘솔에 등록한 미니앱 이름(영문 아이디)과 똑같아야 업로드돼요.
export default defineConfig({
  appName: process.env.AIT_APP_NAME || 'sumgyeol-sea',
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: true, withTitle: true, transparentBackground: true, theme: 'light' },
  webView: { allowsInlineMediaPlayback: true, bounces: false, pullToRefreshEnabled: false, overScrollMode: 'never', mediaPlaybackRequiresUserAction: false },
  webBundleDir: 'dist',
});
