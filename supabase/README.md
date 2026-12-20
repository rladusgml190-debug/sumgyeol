# 숨결 서버 쪽 (Supabase: prototype-store 프로젝트)

2026-12-20부터 숨결 데이터는 무료 프로젝트 개수 제한 때문에 `prototype-store` 프로젝트 안의 `sg_` 표로 옮겼어요.

- `sg_sea`: 바다가 데려간 근심 누적 숫자 (실시간)
- `sg_events`: 방문·호흡·설치·알림 통계 (익명 번호와 행동 종류만)
- `sg_push`: 알림 구독 (기기 주소와 알림 시각만, 아무도 직접 읽을 수 없음)
- `sg_config`: VAPID 키와 예약 호출 비밀값 (서비스 키로만 읽힘, 저장소에는 넣지 않음)
- `functions/sumgyeol-push`: 5분마다 pg_cron(`sumgyeol-push-every-5min` → `sg_push_tick()`)이 불러서, 정한 시각이 된 기기에 "숨 고를 시간이에요" 알림을 보내요.
