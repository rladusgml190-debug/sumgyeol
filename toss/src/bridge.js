// 숨결 ↔ 토스 앱 연결. 웹 숨결(index.html)은 window.sgToss가 있으면 토스 안에서 도는 걸로 알아요.
import { appLogin, User, requestNotificationAgreement, getTossShareLink, share, getOperationalEnvironment } from '@apps-in-toss/web-framework';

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
  async share(text) {
    try { const link = await getTossShareLink('intoss://sumgyeol-sea'); await share({ message: text + '\n' + link }); } catch (e) {}
  },
};
