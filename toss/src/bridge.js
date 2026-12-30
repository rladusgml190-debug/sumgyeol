// 숨결 ↔ 토스 앱 연결. 웹 숨결(index.html)은 window.sgToss가 있으면 토스 안에서 도는 걸로 알아요.
import { appLogin, User, requestNotificationAgreement, Share, File as TossFile, getOperationalEnvironment } from '@apps-in-toss/web-framework';

window.__SG_TOSS = true;
window.sgToss = {
  env: () => { try { return getOperationalEnvironment(); } catch (e) { return 'unknown'; } },
  // 로그인 없이도 이 미니앱 안에서 같은 사람을 알아보는 키
  async anonKey() {
    try { const r = await User.getAnonymousKey(); return r && r.hash ? r.hash : null; } catch (e) { return null; }
  },
  // 토스 로그인: 인가 코드를 받아 서버(Supabase 함수)에서 userKey로 바꿔요
  async login() {
    const { authorizationCode, referrer } = await appLogin();
    return { authorizationCode, referrer };
  },
  async notifyAgree() {
    try { return await requestNotificationAgreement(); } catch (e) { return null; }
  },
  // 내 바다 사진을 사진첩에 저장해요 (data:image/png;base64,...)
  async savePhoto(dataUrl) {
    try {
      if (TossFile.saveBase64.isSupported && !TossFile.saveBase64.isSupported()) return false;
      await TossFile.saveBase64({ data: dataUrl.split(',')[1], fileName: 'sumgyeol-sea.png', mimeType: 'image/png' });
      return true;
    } catch (e) { return false; }
  },
  async share(text) {
    try {
      let link = '';
      try { link = await Share.createLink({ path: 'intoss://sumgyeol-sea', ogImageUrl: 'https://rladusgml190-debug.github.io/sumgyeol/og.png' }); } catch (e) {}
      await Share.sendMessage({ message: link ? text + '\n' + link : text });
    } catch (e) {}
  },
};
