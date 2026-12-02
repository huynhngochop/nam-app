#!/usr/bin/env bash
# Xuan English · thử một buổi nói thật với giám khảo AI trên project Supabase đang chạy.
# Giọng nói được tạo bằng espeak-ng (giọng máy, có lỗi ngữ pháp cố ý) → m4a mono 16 kHz giống app.
# Kiểm tra: Whisper nghe được, giám khảo trả câu hỏi, bắt được lỗi, chấm band, bước Sửa ngay.
# Cần: URL, ANON, TOKEN (access token của người dùng ẩn danh).
set -euo pipefail

work=$(mktemp -d)
say() { # say <file> <câu>
  espeak-ng -v en-us -s 140 -w "$work/$1.wav" "$2"
  ffmpeg -loglevel error -y -i "$work/$1.wav" -ac 1 -ar 16000 -c:a aac -b:a 32k "$work/$1.m4a"
}
call() { # call <function> <curl args...>
  local fn=$1
  shift
  curl -sS -m 60 -X POST "$URL/functions/v1/$fn" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN" "$@"
}
fail() {
  echo "::error title=Xuan English AI::$1"
  exit 1
}

say t1 "My city change a lot in recent years. There are many building now and the traffic is very crowded."
say t2 "Last year I go to Da Lat with my family. We visit many place and the weather was very good."
say t3 "If I have more time, I will learn to play the guitar because music make me relax after work."

start=$(call talk -F kind=part1 -F mode=practice -F 'first=Let us talk about your hometown. Has it changed much?' -F topic_title=Hometown)
sid=$(echo "$start" | jq -r '.session_id // empty')
[ -n "$sid" ] || fail "Không mở được buổi nói: $start"

err_id=""
for t in t1 t2 t3; do
  res=$(call talk -F session_id="$sid" -F "audio=@$work/$t.m4a;type=audio/m4a")
  echo "--- $t"
  echo "$res" | jq -c '{transcript, reply, corrections: [.corrections[]? | {wrong, right, code}], turns_left}' || true
  if echo "$res" | jq -e '.error' > /dev/null; then
    case $(echo "$res" | jq -r .error) in
      ai_unavailable) fail "Giám khảo AI chưa chạy: kiểm tra GROQ_API_KEY / GEMINI_API_KEY trong Edge Functions › Secrets (xem Logs của function talk)." ;;
      *) fail "Lượt $t lỗi: $res" ;;
    esac
  fi
  [ -n "$(echo "$res" | jq -r '.transcript // empty')" ] || fail "Whisper không nghe được câu $t"
  [ -n "$(echo "$res" | jq -r '.reply // empty')" ] || fail "Giám khảo không trả câu hỏi ở lượt $t"
  [ -n "$err_id" ] || err_id=$(echo "$res" | jq -r '.corrections[0].id // empty')
done
echo "::notice title=Xuan English AI::Whisper nghe được 3 lượt, giám khảo trả câu hỏi tiếp theo"

grade=$(call grade -H 'Content-Type: application/json' -d "{\"session_id\":\"$sid\"}")
echo "grade: $grade"
echo "$grade" | jq -e '.overall >= 3 and .overall <= 9' > /dev/null || fail "Chấm band lỗi: $grade"
echo "::notice title=Xuan English AI::Chấm band: $(echo "$grade" | jq -r '"\(.overall) (FC \(.fc), LR \(.lr), GRA \(.gra), P \(.p))"')"

# Bài kiểm tra đầu vào: AI chấm bài viết (có lỗi cố ý) rồi viết nhận xét tổng 4 kỹ năng
essay="Nowadays many people think children should learn foreign language at primary school. In my opinion, the advantages is more than the disadvantages. Firstly, young children can remember new words very fast and they are not shy when they speak. For example, my cousin start learning English when he was six and now he can speak very fluent. Secondly, learning a language early help children to understand other cultures. However, some people argue that children may feel stress because they have too many subject. Also, primary schools in some areas do not have good teachers. In conclusion, I believe learning a foreign language early is beneficial, but the government should train more teachers so that every children can learn effectively."
wbody=$(jq -n --arg t "$essay" '{kind:"writing", prompt:"Some people think children should start learning a foreign language at primary school rather than secondary school. Do the advantages outweigh the disadvantages?", text:$t}')
wres=$(call assess -H 'Content-Type: application/json' -d "$wbody")
echo "assess writing: $wres"
echo "$wres" | jq -e '.overall >= 1 and .overall <= 9 and (.fixes | length) >= 1' > /dev/null || fail "AI chấm bài viết lỗi: $wres"
echo "::notice title=Xuan English AI::Chấm bài viết: $(echo "$wres" | jq -r '"\(.overall) (TR \(.tr), CC \(.cc), LR \(.lr), GRA \(.gra)) · \(.fixes | length) lỗi được sửa"')"
sbody=$(jq -n --argjson w "$(echo "$wres" | jq .overall)" --argjson s "$(echo "$grade" | jq .overall)" '{kind:"summary", bands:{L:6, R:6.5, W:$w, S:$s}, overall:null, notes:["Listening: 8/12 correct","Reading: 9/12 correct"]}')
sres=$(call assess -H 'Content-Type: application/json' -d "$sbody")
echo "assess summary: $sres"
echo "$sres" | jq -e '(.summary_vi | length) > 20' > /dev/null || fail "AI nhận xét tổng lỗi: $sres"
echo "::notice title=Xuan English AI::Nhận xét tổng: $(echo "$sres" | jq -r .summary_vi | cut -c1-200)"

# Luyện Viết Task 2: chấm đủ bài + bản viết lại ở band mục tiêu
pbody=$(jq -n --arg t "$essay" '{kind:"writing", task:2, target:7, prompt:"Some people think children should start learning a foreign language at primary school rather than secondary school. Do the advantages outweigh the disadvantages?", text:$t}')
pres=$(call assess -H 'Content-Type: application/json' -d "$pbody")
echo "assess practice writing: $(echo "$pres" | jq -c 'del(.rewrite)')"
echo "$pres" | jq -e '.overall >= 1 and (.rewrite | length) > 200 and (.priorities_vi | length) >= 2' > /dev/null || fail "Chấm luyện Viết lỗi: $pres"
echo "::notice title=Xuan English AI::Luyện Viết: $(echo "$pres" | jq -r '.overall') · bản band 7: $(echo "$pres" | jq -r .rewrite | cut -c1-160)…"

# Gợi ý khi bí ý (nói 1:1)
hres=$(call assess -H 'Content-Type: application/json' -d '{"kind":"hint","question":"What is the most difficult part of your job?","part":1,"target":7}')
echo "assess hint: $hres"
echo "$hres" | jq -e '(.sample | length) > 40 and (.ideas_vi | length) >= 2' > /dev/null || fail "AI gợi ý lỗi: $hres"
echo "::notice title=Xuan English AI::Gợi ý: $(echo "$hres" | jq -r .sample | cut -c1-200)"

if [ -z "$err_id" ]; then
  echo "::warning title=Xuan English AI::Giám khảo không bắt được lỗi nào trong 3 câu có lỗi cố ý (prompt cần xem lại)"
  exit 0
fi
right=$(curl -sS "$URL/rest/v1/learner_errors?select=right_text&id=eq.$err_id" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN" | jq -r '.[0].right_text')
echo "Sửa ngay: nói lại \"$right\""
say fix "$right"
rep=$(call repair -F error_id="$err_id" -F target=right -F "audio=@$work/fix.m4a;type=audio/m4a")
echo "repair: $rep"
echo "$rep" | jq -e 'has("ok") and has("similarity")' > /dev/null || fail "Bước Sửa ngay lỗi: $rep"
echo "::notice title=Xuan English AI::Sửa ngay: nghe \"$(echo "$rep" | jq -r .transcript)\" · khớp $(echo "$rep" | jq -r .similarity) · qua=$(echo "$rep" | jq -r .ok)"
