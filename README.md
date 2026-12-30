# 숨결

근심은 모래에 쓰고, 파도에 숨을 실어 보내요.

스탠퍼드 연구(Balban 외, 2023)에서 효과가 확인된 한숨 호흡(cyclic sighing)을 바닷가에서 1분·3분 동안 따라 하는 웹 경험이에요.

- 쓴 글은 어디에도 저장되지 않아요.
- 함께 기능은 "바다가 데려간 근심의 누적 숫자"와 "지금 함께 있는 사람 수"만 Supabase에 기록해요.

https://rladusgml190-debug.github.io/sumgyeol/

## 대나무숲 새 버전 (bamboo/preview/, 시험 중)

외치면 메아리가 세 번 돌아오고, 외친 말을 익명으로 숲에 올리거나 영상으로 공유해요.

- 올리기를 누른 글과 목소리만 Supabase(bam_ 표, `supabase_bamboo.sql`)에 저장해요. 누르지 않으면 우리 저장소로 보내지 않아요.
- 말을 글로 바꾸는 일은 브라우저의 음성 인식이 하고, 브라우저에 따라 그 회사 서버를 거칠 수 있어요.
- 서로 다른 세 곳에서 신고하면 자동으로 숨겨요. 주소 끝에 `#k=관리열쇠`를 붙이면 모든 외침을 지울 수 있어요(열쇠는 bam_config).
- 외치기 전에 목소리(그대로, 강아지, 고양이, 다람쥐, 괴물, 로봇)를 골라요. 바꾸는 일은 모두 기기 안에서 해요.
- 아이폰은 브라우저 음성 인식과 녹음을 함께 못 써서, 글로 바꾸기는 `supabase/functions/bam-stt`(Gemini)가 맡아요. `GEMINI_API_KEY`가 없으면 직접 적어요.
- `pets.json`의 소리는 Freesound의 CC0 녹음이에요: Mewsel(208030), Ligidium(192236), aminut(177614), peridactyloptrix(214759), tuberatanka(110010).
