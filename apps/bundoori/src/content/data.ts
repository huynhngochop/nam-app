/**
 * Kho nội dung có sẵn trong app, viết dạng văn bản gọn (docs/lean-app.md mục 8): mỗi dòng một mục,
 * các trường cách nhau bằng " | " (có khoảng trắng hai bên). Furigana viết `{漢字|かんじ}`.
 *
 * Bản đầu: Nhập môn + N5 do Bundoori tự soạn. Các cấp sau nạp từ kho mở (Tatoeba CC BY 2.0 FR,
 * JMdict/KANJIDIC2 CC BY-SA của EDRDG) qua scripts/, ghi nguồn ở màn Giới thiệu.
 */

/** cấp | bài | tên bài (vi) | tên bài (en) | icon Feather minh họa */
export const UNITS = `
N0 | 1 | Chào hỏi | Greetings | sun
N0 | 2 | Cảm ơn và xin lỗi | Thanks and apologies | heart
N0 | 3 | Số đếm và giờ | Numbers and time | clock
N0 | 4 | Giới thiệu bản thân | Introducing yourself | user
N5 | 1 | Mua sắm | Shopping | shopping-bag
N5 | 2 | Ăn uống | Eating out | coffee
N5 | 3 | Gia đình | Family | users
N5 | 4 | Thời gian và thói quen | Daily routine | calendar
N5 | 5 | Hỏi đường | Asking the way | map-pin
`;

/** id | cấp | bài | câu (furigana) | romaji | nghĩa vi | nghĩa en | từ vựng | ngữ pháp */
export const SENTENCES = `
n0-1-1 | N0 | 1 | おはようございます。 | Ohayō gozaimasu. | Chào buổi sáng. | Good morning. |  |
n0-1-2 | N0 | 1 | こんにちは。 | Konnichiwa. | Xin chào (ban ngày). | Hello. |  |
n0-1-3 | N0 | 1 | こんばんは。 | Konbanwa. | Chào buổi tối. | Good evening. |  |
n0-1-4 | N0 | 1 | おやすみなさい。 | Oyasuminasai. | Chúc ngủ ngon. | Good night. |  |
n0-1-5 | N0 | 1 | {失礼|しつれい}します。 | Shitsurei shimasu. | Tôi xin phép (khi vào hoặc ra về). | Excuse me (entering or leaving). |  |
n0-2-1 | N0 | 2 | ありがとうございます。 | Arigatō gozaimasu. | Cảm ơn ạ. | Thank you. |  |
n0-2-2 | N0 | 2 | どういたしまして。 | Dō itashimashite. | Không có gì ạ. | You're welcome. |  |
n0-2-3 | N0 | 2 | すみません。 | Sumimasen. | Xin lỗi, làm ơn cho hỏi. | Excuse me. / I'm sorry. |  |
n0-2-4 | N0 | 2 | ごめんなさい。 | Gomen nasai. | Xin lỗi (thân mật). | I'm sorry. |  |
n0-2-5 | N0 | 2 | {大丈夫|だいじょうぶ}です。 | Daijōbu desu. | Không sao đâu. | It's okay. | daijoubu | adj-desu
n0-3-1 | N0 | 3 | {今|いま}、{何時|なんじ}ですか。 | Ima, nanji desu ka. | Bây giờ là mấy giờ? | What time is it now? | ima,nanji | desu
n0-3-2 | N0 | 3 | {三時|さんじ}です。 | Sanji desu. | Ba giờ. | It's three o'clock. |  | desu
n0-3-3 | N0 | 3 | {電話番号|でんわばんごう}は{何番|なんばん}ですか。 | Denwa bangō wa nanban desu ka. | Số điện thoại là số mấy? | What's the phone number? | denwabangou | desu
n0-3-4 | N0 | 3 | {七時半|しちじはん}に{起|お}きます。 | Shichiji han ni okimasu. | Tôi dậy lúc bảy giờ rưỡi. | I get up at seven thirty. | okiru | ni-time
n0-3-5 | N0 | 3 | {一|ひと}つください。 | Hitotsu kudasai. | Cho tôi một cái. | One, please. |  | kudasai
n0-4-1 | N0 | 4 | はじめまして。 | Hajimemashite. | Rất vui được gặp bạn lần đầu. | Nice to meet you. |  |
n0-4-2 | N0 | 4 | {私|わたし}はリンです。 | Watashi wa Rin desu. | Tôi là Linh. | I'm Linh. |  | desu
n0-4-3 | N0 | 4 | ベトナムから{来|き}ました。 | Betonamu kara kimashita. | Tôi đến từ Việt Nam. | I'm from Vietnam. |  |
n0-4-4 | N0 | 4 | {学生|がくせい}です。 | Gakusei desu. | Tôi là sinh viên. | I'm a student. | gakusei | desu
n0-4-5 | N0 | 4 | よろしくお{願|ねが}いします。 | Yoroshiku onegai shimasu. | Rất mong được giúp đỡ. | Nice to meet you (please treat me well). |  |
n5-1-1 | N5 | 1 | これはいくらですか。 | Kore wa ikura desu ka. | Cái này bao nhiêu tiền? | How much is this? |  | desu
n5-1-2 | N5 | 1 | もう{少|すこ}し{安|やす}いのはありますか。 | Mō sukoshi yasui no wa arimasu ka. | Có cái nào rẻ hơn chút không? | Do you have a slightly cheaper one? | yasui | masuka
n5-1-3 | N5 | 1 | {赤|あか}いのを{見|み}せてください。 | Akai no o misete kudasai. | Cho tôi xem cái màu đỏ. | Please show me the red one. | akai | tekudasai
n5-1-4 | N5 | 1 | これをください。 | Kore o kudasai. | Cho tôi cái này. | I'll take this. |  | kudasai
n5-1-5 | N5 | 1 | カードで{払|はら}えますか。 | Kādo de haraemasu ka. | Trả bằng thẻ được không? | Can I pay by card? | harau | masuka
n5-2-1 | N5 | 2 | コーヒーをください。 | Kōhī o kudasai. | Cho tôi cà phê. | Coffee, please. |  | kudasai
n5-2-2 | N5 | 2 | メニューをお{願|ねが}いします。 | Menyū o onegai shimasu. | Cho tôi xem thực đơn. | The menu, please. |  | onegai
n5-2-3 | N5 | 2 | おすすめは{何|なん}ですか。 | Osusume wa nan desu ka. | Món nào được gợi ý ạ? | What do you recommend? |  | desu
n5-2-4 | N5 | 2 | とてもおいしいです。 | Totemo oishii desu. | Rất ngon. | It's very delicious. | oishii | adj-desu
n5-2-5 | N5 | 2 | お{会計|かいけい}をお{願|ねが}いします。 | Okaikei o onegai shimasu. | Cho tôi thanh toán. | The check, please. | kaikei | onegai
n5-3-1 | N5 | 3 | {兄|あに}が{二人|ふたり}います。 | Ani ga futari imasu. | Tôi có hai anh trai. | I have two older brothers. | ani |
n5-3-2 | N5 | 3 | {父|ちち}は{会社員|かいしゃいん}です。 | Chichi wa kaishain desu. | Bố tôi là nhân viên công ty. | My father is an office worker. | chichi | desu
n5-3-3 | N5 | 3 | {母|はは}は{料理|りょうり}が{上手|じょうず}です。 | Haha wa ryōri ga jōzu desu. | Mẹ tôi nấu ăn giỏi. | My mother is good at cooking. | haha,ryouri,jouzu | desu
n5-3-4 | N5 | 3 | {何人家族|なんにんかぞく}ですか。 | Nannin kazoku desu ka. | Gia đình bạn có mấy người? | How many people are in your family? | kazoku | desu
n5-3-5 | N5 | 3 | {四人家族|よにんかぞく}です。 | Yonin kazoku desu. | Gia đình tôi có bốn người. | There are four of us. | kazoku | desu
n5-4-1 | N5 | 4 | {毎朝|まいあさ}{七時|しちじ}に{起|お}きます。 | Maiasa shichiji ni okimasu. | Sáng nào tôi cũng dậy lúc bảy giờ. | I get up at seven every morning. | okiru | ni-time
n5-4-2 | N5 | 4 | {電車|でんしゃ}で{会社|かいしゃ}へ{行|い}きます。 | Densha de kaisha e ikimasu. | Tôi đi làm bằng tàu điện. | I go to work by train. | densha,kaisha,iku |
n5-4-3 | N5 | 4 | {昨日|きのう}は{何|なに}をしましたか。 | Kinō wa nani o shimashita ka. | Hôm qua bạn đã làm gì? | What did you do yesterday? | kinou |
n5-4-4 | N5 | 4 | {週末|しゅうまつ}は{映画|えいが}を{見|み}ます。 | Shūmatsu wa eiga o mimasu. | Cuối tuần tôi xem phim. | I watch movies on weekends. | shuumatsu,eiga,miru |
n5-4-5 | N5 | 4 | {日本語|にほんご}を{毎日|まいにち}{勉強|べんきょう}しています。 | Nihongo o mainichi benkyō shite imasu. | Tôi học tiếng Nhật mỗi ngày. | I study Japanese every day. | mainichi,benkyou |
n5-5-1 | N5 | 5 | {駅|えき}はどこですか。 | Eki wa doko desu ka. | Nhà ga ở đâu? | Where is the station? | eki | desu
n5-5-2 | N5 | 5 | {駅|えき}までどうやって{行|い}きますか。 | Eki made dō yatte ikimasu ka. | Đến ga thì đi bằng cách nào ạ? | How do I get to the station? | eki,iku | masuka
n5-5-3 | N5 | 5 | まっすぐ{行|い}ってください。 | Massugu itte kudasai. | Hãy đi thẳng. | Please go straight. | iku | tekudasai
n5-5-4 | N5 | 5 | {二|ふた}つ{目|め}の{角|かど}を{右|みぎ}に{曲|ま}がってください。 | Futatsume no kado o migi ni magatte kudasai. | Rẽ phải ở góc phố thứ hai. | Turn right at the second corner. | kado,migi | tekudasai
n5-5-5 | N5 | 5 | ここから{遠|とお}いですか。 | Koko kara tōi desu ka. | Từ đây có xa không? | Is it far from here? | tooi | adj-desu
`;

/** id | cấp | từ (furigana) | nghĩa vi | nghĩa en | câu ví dụ | mẹo nhớ (có thể trống) */
export const WORDS = `
eki | N5 | {駅|えき} | nhà ga | station | n5-5-1 | Chữ 駅 có bộ 馬 (ngựa): xưa là trạm đổi ngựa.
densha | N5 | {電車|でんしゃ} | tàu điện | train | n5-4-2 | 電 là điện, 車 là xe: xe chạy bằng điện.
kaisha | N5 | {会社|かいしゃ} | công ty | company | n5-4-2 |
iku | N5 | {行|い}く | đi | to go | n5-4-2 |
okiru | N5 | {起|お}きる | thức dậy | to get up | n5-4-1 |
miru | N5 | {見|み}る | xem, nhìn | to see, to watch | n5-4-4 | Chữ 見 có con mắt 目 đặt trên đôi chân: đi để nhìn.
eiga | N5 | {映画|えいが} | phim | movie | n5-4-4 |
shuumatsu | N5 | {週末|しゅうまつ} | cuối tuần | weekend | n5-4-4 |
mainichi | N5 | {毎日|まいにち} | mỗi ngày | every day | n5-4-5 |
benkyou | N5 | {勉強|べんきょう} | việc học | study | n5-4-5 |
kinou | N5 | {昨日|きのう} | hôm qua | yesterday | n5-4-3 |
chichi | N5 | {父|ちち} | bố (của mình) | (my) father | n5-3-2 |
haha | N5 | {母|はは} | mẹ (của mình) | (my) mother | n5-3-3 |
ani | N5 | {兄|あに} | anh trai (của mình) | (my) older brother | n5-3-1 |
ryouri | N5 | {料理|りょうり} | món ăn, nấu ăn | cooking, dish | n5-3-3 |
jouzu | N5 | {上手|じょうず} | giỏi | good at | n5-3-3 |
kazoku | N5 | {家族|かぞく} | gia đình | family | n5-3-4 | 家 là mái nhà: những người chung một mái nhà.
yasui | N5 | {安|やす}い | rẻ | cheap | n5-1-2 |
akai | N5 | {赤|あか}い | màu đỏ | red | n5-1-3 |
harau | N5 | {払|はら}う | trả tiền | to pay | n5-1-5 |
oishii | N5 | おいしい | ngon | delicious | n5-2-4 |
kaikei | N5 | {会計|かいけい} | thanh toán | bill, check | n5-2-5 |
kado | N5 | {角|かど} | góc phố | corner | n5-5-4 |
migi | N5 | {右|みぎ} | bên phải | right | n5-5-4 |
tooi | N5 | {遠|とお}い | xa | far | n5-5-5 |
gakusei | N5 | {学生|がくせい} | học sinh, sinh viên | student | n0-4-4 |
daijoubu | N5 | {大丈夫|だいじょうぶ} | không sao | okay, all right | n0-2-5 |
ima | N5 | {今|いま} | bây giờ | now | n0-3-1 |
nanji | N5 | {何時|なんじ} | mấy giờ | what time | n0-3-1 |
denwabangou | N5 | {電話番号|でんわばんごう} | số điện thoại | phone number | n0-3-3 |
`;

/** id | cấp | mẫu | công thức | nghĩa vi | nghĩa en | ghi chú vi */
export const GRAMMAR = `
desu | N5 | 〜は〜です | N1 は N2 です | N1 là N2 | N1 is N2 | です làm câu lịch sự. Hỏi thì thêm か ở cuối.
kudasai | N5 | 〜をください | N をください | Cho tôi … | … please (asking for something) | Dùng khi mua hàng, gọi món. Có thể bỏ を khi nói nhanh.
masuka | N5 | 〜ますか | V-ます + か | Câu hỏi lịch sự | Polite question | Thêm か vào cuối câu là thành câu hỏi, không cần đảo từ.
tekudasai | N5 | 〜てください | V-て + ください | Hãy … / Làm ơn … | Please do … | Nhờ hoặc chỉ dẫn người khác làm gì đó một cách lịch sự.
onegai | N5 | 〜をお願いします | N をお願いします | Làm ơn cho tôi … | … please | Lịch sự hơn ください một chút, dùng nhiều ở nhà hàng, cửa hàng.
ni-time | N5 | 〜に (thời điểm) | Giờ / ngày + に + V | Vào lúc … | At (a time) | Dùng với giờ, ngày cụ thể. Không dùng với 毎朝, 今日, 昨日.
adj-desu | N5 | Tính từ + です | A-い + です | … (miêu tả) | … (describing) | Tính từ đuôi い đứng trước です để nói lịch sự.
`;

/** chữ | âm On | âm Kun | Hán Việt | nghĩa */
export const KANJI = `
日 | ニチ・ジツ | ひ・か | Nhật | mặt trời, ngày
月 | ゲツ・ガツ | つき | Nguyệt | mặt trăng, tháng
火 | カ | ひ | Hỏa | lửa
水 | スイ | みず | Thủy | nước
木 | モク・ボク | き | Mộc | cây
金 | キン | かね | Kim | vàng, tiền
土 | ド | つち | Thổ | đất
山 | サン | やま | Sơn | núi
川 | セン | かわ | Xuyên | sông
人 | ジン・ニン | ひと | Nhân | người
口 | コウ | くち | Khẩu | miệng
目 | モク | め | Mục | mắt
手 | シュ | て | Thủ | tay
上 | ジョウ | うえ | Thượng | trên
下 | カ・ゲ | した | Hạ | dưới
中 | チュウ | なか | Trung | giữa, trong
大 | ダイ・タイ | おお | Đại | to lớn
小 | ショウ | ちい・こ | Tiểu | nhỏ
一 | イチ | ひと | Nhất | một
二 | ニ | ふた | Nhị | hai
三 | サン | み | Tam | ba
四 | シ | よ・よん | Tứ | bốn
五 | ゴ | いつ | Ngũ | năm
六 | ロク | む | Lục | sáu
七 | シチ | なな | Thất | bảy
八 | ハチ | や | Bát | tám
九 | キュウ・ク | ここの | Cửu | chín
十 | ジュウ | とお | Thập | mười
百 | ヒャク |  | Bách | trăm
千 | セン | ち | Thiên | nghìn
円 | エン | まる | Viên | yên (tiền Nhật), tròn
年 | ネン | とし | Niên | năm
学 | ガク | まな | Học | học
生 | セイ・ショウ | い・う | Sinh | sống, sinh ra
先 | セン | さき | Tiên | trước
行 | コウ | い | Hành | đi
来 | ライ | く | Lai | đến
見 | ケン | み | Kiến | nhìn
食 | ショク | た | Thực | ăn
駅 | エキ |  | Dịch | nhà ga
`;

/** id | nhóm (daily/work) | cấp | tên vi | tên en | kính ngữ | bối cảnh vi */
export const TEMPLATES = `
order | daily | N5 | Gọi món ở nhà hàng | Ordering at a restaurant | 丁寧語 | Nói chuyện với nhân viên phục vụ
way | daily | N5 | Hỏi đường | Asking for directions | 丁寧語 | Hỏi người đi đường
late | work | N4 | Báo đi làm trễ | Calling in late | 丁寧語・謙譲語 | Gọi điện hoặc nhắn cho công ty buổi sáng
leave | work | N3 | Nhắn sếp xin nghỉ phép | Asking the boss for a day off | 丁寧語・謙譲語 | Tin nhắn hoặc email cho cấp trên
phone | work | N3 | Nghe điện thoại công ty | Answering the office phone | 尊敬語・謙譲語 | Khách gọi đến, bạn nhấc máy
`;

/** mẫu | người nói (A/B) | câu (furigana) | nghĩa vi | nghĩa en */
export const TEMPLATE_LINES = `
order | A | すみません、メニューをお{願|ねが}いします。 | Xin lỗi, cho tôi xem thực đơn. | Excuse me, the menu please.
order | B | はい、どうぞ。 | Vâng, mời anh chị. | Here you are.
order | A | おすすめは{何|なん}ですか。 | Món nào được gợi ý ạ? | What do you recommend?
order | B | {今日|きょう}はラーメンがおすすめです。 | Hôm nay món ramen được gợi ý ạ. | Today we recommend the ramen.
order | A | じゃあ、それを{一|ひと}つください。 | Vậy cho tôi một phần. | Then one of those, please.
way | A | すみません、{駅|えき}はどこですか。 | Xin lỗi, nhà ga ở đâu ạ? | Excuse me, where is the station?
way | B | まっすぐ{行|い}って、{二|ふた}つ{目|め}の{角|かど}を{右|みぎ}です。 | Đi thẳng, đến góc thứ hai thì rẽ phải. | Go straight and turn right at the second corner.
way | A | ここから{遠|とお}いですか。 | Từ đây có xa không ạ? | Is it far from here?
way | B | いいえ、{歩|ある}いて{五分|ごふん}ぐらいです。 | Không, đi bộ khoảng năm phút. | No, about five minutes on foot.
way | A | ありがとうございます。 | Cảm ơn ạ. | Thank you.
late | A | おはようございます。{営業部|えいぎょうぶ}のリンです。 | Chào buổi sáng, tôi là Linh phòng kinh doanh. | Good morning, this is Linh from Sales.
late | A | {電車|でんしゃ}が{遅|おく}れていて、{十五分|じゅうごふん}ほど{遅|おく}れそうです。 | Tàu bị trễ nên tôi có thể đến muộn khoảng mười lăm phút. | My train is delayed, so I'll be about fifteen minutes late.
late | A | {申|もう}し{訳|わけ}ありません。 | Tôi thành thật xin lỗi. | I'm very sorry.
late | A | {着|つ}いたらすぐにご{連絡|れんらく}します。 | Đến nơi tôi sẽ liên lạc ngay. | I'll contact you as soon as I arrive.
leave | A | {課長|かちょう}、お{疲|つか}れ{様|さま}です。 | Chào trưởng phòng ạ. | Hello, section chief.
leave | A | {来週|らいしゅう}の{金曜日|きんようび}に{有給休暇|ゆうきゅうきゅうか}をいただきたいのですが、よろしいでしょうか。 | Em muốn xin nghỉ phép có lương thứ Sáu tuần sau, được không ạ? | I'd like to take paid leave next Friday. Would that be all right?
leave | A | {急|いそ}ぎの{仕事|しごと}は{木曜日|もくようび}までに{終|お}わらせておきます。 | Việc gấp em sẽ làm xong trước thứ Năm. | I'll finish any urgent work by Thursday.
leave | A | ご{検討|けんとう}のほど、よろしくお{願|ねが}いいたします。 | Mong anh chị xem xét giúp em ạ. | Thank you for considering it.
phone | A | お{電話|でんわ}ありがとうございます。ナム{商事|しょうじ}でございます。 | Cảm ơn quý khách đã gọi, công ty Nam xin nghe. | Thank you for calling, Nam Trading speaking.
phone | A | {恐|おそ}れ{入|い}りますが、お{名前|なまえ}を{伺|うかが}ってもよろしいでしょうか。 | Xin phép cho tôi hỏi quý danh ạ. | Excuse me, may I have your name?
phone | A | {少々|しょうしょう}お{待|ま}ちください。 | Xin vui lòng đợi một chút. | One moment, please.
phone | A | ただいま{担当者|たんとうしゃ}に{代|か}わります。 | Tôi xin chuyển máy cho người phụ trách ngay. | I'll put you through to the person in charge.
`;
