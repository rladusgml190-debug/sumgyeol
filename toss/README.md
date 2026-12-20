# 숨결 토스 미니앱 (앱인토스 WebView)

웹 숨결(`../index.html`) 한 파일을 그대로 묶어서 토스 미니앱으로 올려요.

```bash
cd toss
npm install
AIT_APP_NAME=<콘솔에 등록한 앱 이름> npm run build   # → <appName>.ait
npx ait deploy --api-key <콘솔에서 발급한 키>      # 테스트 스킴/QR이 나와요
```

- 토스 안에서는 홈 화면 설치·웹 알림 UI가 꺼져요(`window.__SG_TOSS`).
- 사용자 구분: `sgToss.login()`(토스 로그인 → 서버에서 userKey) 또는 `sgToss.anonKey()`.
- 숨 고를 시간 알림: 토스 메시지 API(템플릿 검수 필요) + 기존 5분 예약 호출로 보낼 예정.
