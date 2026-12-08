/**
 * "Bố mẹ cùng học", phần 1: câu nói hằng ngày giữa bố mẹ và con.
 * Định dạng: `## id | emoji | màu nền | tiêu đề 4 cột`, rồi mỗi dòng `P|C | en ~ ja ~ romaji ~ vi`
 * (P = bố mẹ nói, C = con nói).
 */
export const PHRASES_A = `
## morning | 🌅 | #FFF1D6 | Good Morning ~ おはよう ~ ohayō ~ Buổi sáng
P | Good morning, sweetie! ~ おはよう、かわいい こ！ ~ ohayō, kawaii ko! ~ Chào buổi sáng, con yêu!
C | Good morning, Mom! ~ ママ、おはよう！ ~ mama, ohayō! ~ Con chào mẹ buổi sáng!
C | Good morning, Dad! ~ パパ、おはよう！ ~ papa, ohayō! ~ Con chào bố buổi sáng!
P | Time to wake up. ~ おきる じかんだよ。 ~ okiru jikan da yo. ~ Đến giờ dậy rồi.
P | Did you sleep well? ~ よく ねむれた？ ~ yoku nemureta? ~ Con ngủ có ngon không?
C | I slept well. ~ よく ねたよ。 ~ yoku neta yo. ~ Con ngủ ngon ạ.
C | I'm still sleepy. ~ まだ ねむい。 ~ mada nemui. ~ Con vẫn còn buồn ngủ.
P | Five more minutes. ~ あと ごふんね。 ~ ato gofun ne. ~ Thêm năm phút nữa thôi nhé.
P | Let's open the curtains. ~ カーテンを あけよう。 ~ kāten o akeyō. ~ Mình kéo rèm ra nào.
P | It's a sunny day! ~ いい てんきだね！ ~ ii tenki da ne! ~ Hôm nay trời nắng đẹp!
P | Go to the bathroom first. ~ さきに トイレに いってね。 ~ saki ni toire ni itte ne. ~ Con đi vệ sinh trước nhé.
P | Wash your face. ~ かおを あらって。 ~ kao o aratte. ~ Con rửa mặt đi.
P | Brush your teeth. ~ はを みがいて。 ~ ha o migaite. ~ Con đánh răng đi.
P | Let's comb your hair. ~ かみを とかそうね。 ~ kami o tokasō ne. ~ Để mẹ chải tóc cho con nhé.
P | Breakfast is ready. ~ あさごはん できたよ。 ~ asagohan dekita yo. ~ Bữa sáng xong rồi.
C | What's for breakfast? ~ あさごはん なに？ ~ asagohan nani? ~ Bữa sáng có gì ạ?
P | Drink some water. ~ おみずを のんでね。 ~ omizu o nonde ne. ~ Con uống chút nước nhé.
P | Put on your shoes. ~ くつを はいて。 ~ kutsu o haite. ~ Con đi giày vào.
P | Don't forget your bag. ~ かばんを わすれないでね。 ~ kaban o wasurenaide ne. ~ Đừng quên cặp nhé.
P | Hurry up, please. ~ いそいでね。 ~ isoide ne. ~ Con nhanh lên nhé.
P | We're going to be late. ~ おくれちゃうよ。 ~ okurechau yo. ~ Mình sắp muộn rồi.
C | I'm ready! ~ じゅんび できた！ ~ junbi dekita! ~ Con xong rồi!
P | Have a nice day. ~ いってらっしゃい。 ~ itterasshai. ~ Đi học vui nhé.
C | I'm leaving! ~ いってきます！ ~ ittekimasu! ~ Con đi đây ạ!
P | You woke up by yourself! ~ ひとりで おきられたね！ ~ hitori de okirareta ne! ~ Con tự dậy được rồi kìa!

## meals | 🍚 | #FFE9D6 | Mealtime ~ ごはんの じかん ~ gohan no jikan ~ Giờ ăn
P | Time to eat! ~ ごはんだよ！ ~ gohan da yo! ~ Ăn cơm thôi!
P | Wash your hands first. ~ さきに てを あらってね。 ~ saki ni te o aratte ne. ~ Rửa tay trước đã nhé.
P | Come and sit down. ~ すわってね。 ~ suwatte ne. ~ Lại đây ngồi nào.
C | Let's eat! ~ いただきます！ ~ itadakimasu! ~ Con mời cả nhà ăn cơm!
C | I'm hungry. ~ おなか すいた。 ~ onaka suita. ~ Con đói bụng.
C | I'm thirsty. ~ のどが かわいた。 ~ nodo ga kawaita. ~ Con khát nước.
P | Is it yummy? ~ おいしい？ ~ oishii? ~ Có ngon không con?
C | It's yummy! ~ おいしい！ ~ oishii! ~ Ngon quá!
C | It's too hot. ~ あつすぎる。 ~ atsusugiru. ~ Nóng quá ạ.
P | Blow on it. ~ ふーふー してね。 ~ fūfū shite ne. ~ Con thổi cho nguội nhé.
P | Take a small bite. ~ ちいさく かじってね。 ~ chiisaku kajitte ne. ~ Cắn miếng nhỏ thôi.
P | Chew it well. ~ よく かんでね。 ~ yoku kande ne. ~ Nhai kỹ nhé.
P | Try one bite. ~ ひとくち たべて みて。 ~ hitokuchi tabete mite. ~ Con ăn thử một miếng nhé.
C | I don't like this. ~ これ すきじゃない。 ~ kore suki ja nai. ~ Con không thích món này.
C | Can I have more? ~ おかわり いい？ ~ okawari ii? ~ Con ăn thêm được không?
P | Use your spoon. ~ スプーンを つかってね。 ~ supūn o tsukatte ne. ~ Con dùng thìa nhé.
P | Hold your chopsticks like this. ~ おはしは こう もってね。 ~ ohashi wa kō motte ne. ~ Cầm đũa thế này con nhé.
P | Sit nicely, please. ~ ちゃんと すわってね。 ~ chanto suwatte ne. ~ Con ngồi ngay ngắn nhé.
P | No toys at the table. ~ テーブルで おもちゃは だめ。 ~ tēburu de omocha wa dame. ~ Không chơi đồ chơi ở bàn ăn.
P | Eat your vegetables. ~ やさいも たべてね。 ~ yasai mo tabete ne. ~ Con ăn cả rau nhé.
C | I'm full. ~ おなか いっぱい。 ~ onaka ippai. ~ Con no rồi.
C | Thank you for the meal. ~ ごちそうさまでした。 ~ gochisōsama deshita. ~ Con cảm ơn bữa cơm ạ.
P | You ate everything! ~ ぜんぶ たべたね！ ~ zenbu tabeta ne! ~ Con ăn hết rồi, giỏi quá!
P | Wipe your mouth. ~ くちを ふいてね。 ~ kuchi o fuite ne. ~ Con lau miệng đi.
P | Put your plate in the sink. ~ おさらを ながしに おいてね。 ~ osara o nagashi ni oite ne. ~ Con để đĩa vào bồn rửa nhé.
C | Can I help cook? ~ りょうり てつだって いい？ ~ ryōri tetsudatte ii? ~ Con giúp nấu ăn được không?

## bath | 🛁 | #DCEFFF | Bath and Clean ~ おふろと せいけつ ~ ofuro to seiketsu ~ Tắm rửa, vệ sinh
P | Bath time! ~ おふろの じかんだよ！ ~ ofuro no jikan da yo! ~ Đến giờ tắm rồi!
P | Take off your clothes. ~ ふくを ぬいでね。 ~ fuku o nuide ne. ~ Con cởi quần áo ra nhé.
P | Is the water OK? ~ おゆ だいじょうぶ？ ~ oyu daijōbu? ~ Nước có vừa không con?
C | It's too hot! ~ あつい！ ~ atsui! ~ Nóng quá!
C | It's cold! ~ つめたい！ ~ tsumetai! ~ Lạnh quá!
P | Let's wash your hair. ~ かみを あらおうね。 ~ kami o araō ne. ~ Mình gội đầu nhé.
P | Close your eyes. ~ めを つぶって。 ~ me o tsubutte. ~ Con nhắm mắt lại.
C | Soap in my eyes! ~ めに せっけんが はいった！ ~ me ni sekken ga haitta! ~ Xà phòng vào mắt con rồi!
P | Rinse it off. ~ ながそうね。 ~ nagasō ne. ~ Mình xả nước nhé.
P | Scrub your tummy. ~ おなかを ごしごし してね。 ~ onaka o goshigoshi shite ne. ~ Con kỳ bụng đi.
P | Wash behind your ears. ~ みみの うしろも あらってね。 ~ mimi no ushiro mo aratte ne. ~ Rửa cả sau tai nhé.
P | Let's count to ten. ~ じゅうまで かぞえよう。 ~ jū made kazoeyō. ~ Mình đếm đến mười nhé.
C | Can I play with bubbles? ~ あわで あそんで いい？ ~ awa de asonde ii? ~ Con chơi bong bóng được không?
P | Time to get out. ~ でる じかんだよ。 ~ deru jikan da yo. ~ Ra thôi con.
P | Dry yourself with the towel. ~ タオルで ふいてね。 ~ taoru de fuite ne. ~ Con lấy khăn lau người nhé.
P | Let's dry your hair. ~ かみを かわかそうね。 ~ kami o kawakasō ne. ~ Mình sấy tóc nhé.
P | Put on your pajamas. ~ パジャマを きてね。 ~ pajama o kite ne. ~ Con mặc đồ ngủ vào.
P | Let's cut your nails. ~ つめを きろうね。 ~ tsume o kirō ne. ~ Mình cắt móng tay nhé.
C | I need to go potty. ~ トイレ いきたい。 ~ toire ikitai. ~ Con muốn đi vệ sinh.
P | Flush the toilet. ~ トイレを ながしてね。 ~ toire o nagashite ne. ~ Con giật nước nhé.
P | Wash your hands with soap. ~ せっけんで てを あらってね。 ~ sekken de te o aratte ne. ~ Rửa tay bằng xà phòng nhé.
P | Cover your mouth when you cough. ~ せきを する ときは くちを おさえてね。 ~ seki o suru toki wa kuchi o osaete ne. ~ Khi ho con che miệng lại nhé.
P | Blow your nose. ~ はなを かんでね。 ~ hana o kande ne. ~ Con xì mũi đi.
C | I did it by myself! ~ じぶんで できた！ ~ jibun de dekita! ~ Con tự làm được rồi!
P | You smell so nice! ~ いい においだね！ ~ ii nioi da ne! ~ Con thơm quá!

## dressing | 👕 | #EFE3FA | Getting Dressed ~ きがえ ~ kigae ~ Mặc quần áo
P | Let's get dressed. ~ きがえようね。 ~ kigaeyō ne. ~ Mình thay quần áo nhé.
P | What do you want to wear? ~ なにを きたい？ ~ nani o kitai? ~ Con muốn mặc gì?
C | I want to wear this. ~ これが きたい。 ~ kore ga kitai. ~ Con muốn mặc cái này.
P | Arms up! ~ ばんざい して！ ~ banzai shite! ~ Giơ tay lên nào!
P | Put your arm in here. ~ ここに うでを いれて。 ~ koko ni ude o irete. ~ Con xỏ tay vào đây.
P | Put your leg in. ~ あしを いれて。 ~ ashi o irete. ~ Con xỏ chân vào.
P | It's on backwards. ~ うしろまえだよ。 ~ ushiromae da yo. ~ Con mặc ngược rồi.
P | It's inside out. ~ うらがえしだよ。 ~ uragaeshi da yo. ~ Con mặc trái mặt rồi.
P | Can you do the buttons? ~ ボタン できる？ ~ botan dekiru? ~ Con cài cúc được không?
C | Help me, please. ~ てつだって。 ~ tetsudatte. ~ Giúp con với.
C | I can do it myself. ~ じぶんで できる。 ~ jibun de dekiru. ~ Con tự làm được.
P | Zip up your jacket. ~ ジャケットの チャックを しめてね。 ~ jaketto no chakku o shimete ne. ~ Con kéo khóa áo khoác lên nhé.
P | Put on your socks. ~ くつしたを はいてね。 ~ kutsushita o haite ne. ~ Con đi tất vào.
P | Wrong foot! ~ はんたいの あしだよ！ ~ hantai no ashi da yo! ~ Nhầm chân rồi con!
P | Tie your shoes. ~ くつの ひもを むすんでね。 ~ kutsu no himo o musunde ne. ~ Con buộc dây giày đi.
P | Wear a hat. It's sunny. ~ ぼうしを かぶって。ひざしが つよいよ。 ~ bōshi o kabutte. hizashi ga tsuyoi yo. ~ Đội mũ vào, trời nắng đấy.
P | It's cold. Wear a jacket. ~ さむいから ジャケットを きてね。 ~ samui kara jaketto o kite ne. ~ Trời lạnh, con mặc áo khoác nhé.
P | Take off your shoes. ~ くつを ぬいでね。 ~ kutsu o nuide ne. ~ Con cởi giày ra nhé.
P | Hang up your jacket. ~ ジャケットを かけてね。 ~ jaketto o kakete ne. ~ Con treo áo khoác lên nhé.
P | Put dirty clothes in the basket. ~ よごれた ふくは かごに いれてね。 ~ yogoreta fuku wa kago ni irete ne. ~ Quần áo bẩn bỏ vào giỏ nhé.
C | This is too small. ~ これ ちいさい。 ~ kore chiisai. ~ Cái này chật quá.
C | It's itchy. ~ チクチクする。 ~ chikuchiku suru. ~ Cái này ngứa quá.
P | You look great! ~ にあってるね！ ~ niatteru ne! ~ Con mặc đẹp quá!
P | You dressed yourself! ~ じぶんで きられたね！ ~ jibun de kirareta ne! ~ Con tự mặc được rồi!

## bedtime | 🌙 | #EFE3FA | Bedtime ~ ねる まえ ~ neru mae ~ Giờ đi ngủ
P | It's time for bed. ~ ねる じかんだよ。 ~ neru jikan da yo. ~ Đến giờ đi ngủ rồi.
C | I'm not sleepy. ~ まだ ねむくない。 ~ mada nemukunai. ~ Con chưa buồn ngủ.
C | Five more minutes, please. ~ あと ごふんだけ。 ~ ato gofun dake. ~ Thêm năm phút nữa thôi ạ.
P | Let's tidy up the toys. ~ おもちゃを かたづけよう。 ~ omocha o katazukeyō. ~ Mình dọn đồ chơi nào.
P | Did you brush your teeth? ~ はを みがいた？ ~ ha o migaita? ~ Con đánh răng chưa?
P | Go to the bathroom before bed. ~ ねる まえに トイレに いってね。 ~ neru mae ni toire ni itte ne. ~ Đi vệ sinh trước khi ngủ nhé.
P | Which book shall we read? ~ どの えほんを よむ？ ~ dono ehon o yomu? ~ Mình đọc sách nào?
C | Read me a story. ~ おはなし よんで。 ~ ohanashi yonde. ~ Mẹ đọc truyện cho con đi.
C | One more story! ~ もう いっさつ！ ~ mō issatsu! ~ Thêm một truyện nữa!
P | Just one more. ~ あと いっさつだけね。 ~ ato issatsu dake ne. ~ Một truyện nữa thôi nhé.
P | Get into bed. ~ ベッドに はいって。 ~ beddo ni haitte. ~ Con lên giường đi.
P | Let me tuck you in. ~ ふとんを かけて あげるね。 ~ futon o kakete ageru ne. ~ Để mẹ đắp chăn cho con.
P | Close your eyes. ~ めを とじてね。 ~ me o tojite ne. ~ Con nhắm mắt lại nhé.
P | I'll turn off the light. ~ でんきを けすね。 ~ denki o kesu ne. ~ Mẹ tắt đèn nhé.
C | Leave the light on, please. ~ でんき つけて おいて。 ~ denki tsukete oite. ~ Mẹ để đèn cho con nhé.
C | I'm scared of the dark. ~ くらいのが こわい。 ~ kurai no ga kowai. ~ Con sợ tối.
P | I'm right here. ~ ここに いるよ。 ~ koko ni iru yo. ~ Mẹ ở ngay đây mà.
C | Can you stay with me? ~ そばに いて くれる？ ~ soba ni ite kureru? ~ Mẹ ở cạnh con được không?
P | What was the best part of today? ~ きょう いちばん たのしかったのは なに？ ~ kyō ichiban tanoshikatta no wa nani? ~ Hôm nay điều gì vui nhất?
P | Sweet dreams. ~ いい ゆめを みてね。 ~ ii yume o mite ne. ~ Chúc con mơ đẹp.
C | Good night, Mom. ~ ママ、おやすみ。 ~ mama, oyasumi. ~ Con chúc mẹ ngủ ngon.
P | Good night. I love you. ~ おやすみ。だいすきだよ。 ~ oyasumi. daisuki da yo. ~ Ngủ ngon nhé. Mẹ yêu con.
C | I love you too. ~ ぼくも だいすき。 ~ boku mo daisuki. ~ Con cũng yêu mẹ.
C | I had a bad dream. ~ こわい ゆめを みた。 ~ kowai yume o mita. ~ Con gặp ác mộng.
P | It was just a dream. ~ ただの ゆめだよ。 ~ tada no yume da yo. ~ Chỉ là mơ thôi con.

## praise | 🌟 | #FFF1D6 | Praise ~ ほめる ~ homeru ~ Khen ngợi
P | Well done! ~ よく できたね！ ~ yoku dekita ne! ~ Giỏi lắm!
P | Great job! ~ すごいね！ ~ sugoi ne! ~ Tuyệt quá!
P | I'm proud of you. ~ ほこりに おもうよ。 ~ hokori ni omou yo. ~ Bố mẹ tự hào về con.
P | You tried really hard. ~ すごく がんばったね。 ~ sugoku ganbatta ne. ~ Con đã cố gắng rất nhiều.
P | You did it by yourself! ~ じぶんで できたね！ ~ jibun de dekita ne! ~ Con tự làm được rồi!
P | You're getting better and better. ~ どんどん じょうずに なってるね。 ~ dondon jōzu ni natteru ne. ~ Con ngày càng giỏi hơn.
P | What a good idea! ~ いい アイデアだね！ ~ ii aidea da ne! ~ Ý hay quá!
P | Thank you for helping. ~ てつだって くれて ありがとう。 ~ tetsudatte kurete arigatō. ~ Cảm ơn con đã giúp.
P | That was very kind. ~ とても やさしいね。 ~ totemo yasashii ne. ~ Con thật tốt bụng.
P | Thank you for sharing. ~ わけて くれて ありがとう。 ~ wakete kurete arigatō. ~ Cảm ơn con đã chia sẻ.
P | You waited so nicely. ~ じょうずに まてたね。 ~ jōzu ni mateta ne. ~ Con chờ ngoan quá.
P | You were very brave. ~ とても ゆうきが あったね。 ~ totemo yūki ga atta ne. ~ Con rất dũng cảm.
P | You told the truth. Thank you. ~ ほんとうの ことを いって くれて ありがとう。 ~ hontō no koto o itte kurete arigatō. ~ Cảm ơn con đã nói thật.
P | Beautiful drawing! ~ すてきな えだね！ ~ suteki na e da ne! ~ Bức tranh đẹp quá!
P | Tell me about your picture. ~ この えの こと おしえて。 ~ kono e no koto oshiete. ~ Kể cho mẹ nghe về bức tranh đi.
P | You listened very well. ~ よく きいて いたね。 ~ yoku kiite ita ne. ~ Con nghe lời giỏi lắm.
P | You remembered! ~ おぼえて いたね！ ~ oboete ita ne! ~ Con nhớ rồi kìa!
P | You didn't give up. ~ あきらめなかったね。 ~ akiramenakatta ne. ~ Con không bỏ cuộc.
P | High five! ~ ハイタッチ！ ~ haitatchi! ~ Đập tay nào!
P | Give me a hug! ~ ぎゅって しよう！ ~ gyutte shiyō! ~ Ôm mẹ một cái nào!
P | That's the way! ~ その ちょうし！ ~ sono chōshi! ~ Đúng rồi, cứ thế!
P | You're such a good helper. ~ たよりに なるね。 ~ tayori ni naru ne. ~ Con là người giúp việc giỏi quá.
C | Look what I made! ~ みて、つくったよ！ ~ mite, tsukutta yo! ~ Mẹ xem con làm này!
C | I did my best! ~ がんばったよ！ ~ ganbatta yo! ~ Con đã cố hết sức!
C | Did I do a good job? ~ じょうずに できた？ ~ jōzu ni dekita? ~ Con làm có giỏi không?

## comfort | 🤗 | #FFE1EA | Comfort and Encourage ~ はげます ~ hagemasu ~ Vỗ về, động viên
P | Are you OK? ~ だいじょうぶ？ ~ daijōbu? ~ Con có sao không?
P | It's OK to cry. ~ ないても いいんだよ。 ~ naite mo ii n da yo. ~ Khóc cũng không sao đâu.
P | I'm here for you. ~ ママが そばに いるよ。 ~ mama ga soba ni iru yo. ~ Mẹ luôn ở bên con.
P | Come here. Let me hug you. ~ おいで。ぎゅって してあげる。 ~ oide. gyutte shite ageru. ~ Lại đây mẹ ôm nào.
P | Where does it hurt? ~ どこが いたい？ ~ doko ga itai? ~ Con đau ở đâu?
C | It hurts here. ~ ここが いたい。 ~ koko ga itai. ~ Con đau ở đây.
P | Pain, pain, go away! ~ いたいの いたいの とんでいけ！ ~ itai no itai no tonde ike! ~ Đau đau bay đi nào!
P | Take a deep breath. ~ しんこきゅう しよう。 ~ shinkokyū shiyō. ~ Con hít thở sâu nào.
P | Breathe in, breathe out. ~ すって、はいて。 ~ sutte, haite. ~ Hít vào, thở ra.
P | It's OK to make mistakes. ~ まちがえても だいじょうぶ。 ~ machigaete mo daijōbu. ~ Sai cũng không sao đâu.
P | Let's try again together. ~ いっしょに もう いちど やろう。 ~ issho ni mō ichido yarō. ~ Mình cùng thử lại nhé.
P | You can do it! ~ きみなら できるよ！ ~ kimi nara dekiru yo! ~ Con làm được mà!
P | Don't give up. ~ あきらめないで。 ~ akiramenaide. ~ Đừng bỏ cuộc nhé.
P | Little by little. ~ すこしずつで いいよ。 ~ sukoshi zutsu de ii yo. ~ Từ từ từng chút một thôi.
P | Everyone feels scared sometimes. ~ だれでも こわい ときは あるよ。 ~ dare demo kowai toki wa aru yo. ~ Ai cũng có lúc sợ mà.
P | You are safe. ~ もう あんしんだよ。 ~ mō anshin da yo. ~ Con an toàn rồi.
P | Tell me what happened. ~ なにが あったか おしえて。 ~ nani ga atta ka oshiete. ~ Kể mẹ nghe chuyện gì đã xảy ra.
P | I understand how you feel. ~ きもち わかるよ。 ~ kimochi wakaru yo. ~ Mẹ hiểu cảm giác của con.
P | It wasn't your fault. ~ きみの せいじゃ ないよ。 ~ kimi no sei ja nai yo. ~ Không phải lỗi của con đâu.
P | I love you no matter what. ~ なにが あっても だいすきだよ。 ~ nani ga atte mo daisuki da yo. ~ Dù thế nào mẹ vẫn yêu con.
P | Let's rest a little. ~ すこし やすもう。 ~ sukoshi yasumō. ~ Mình nghỉ một chút nhé.
C | I'm scared. ~ こわい。 ~ kowai. ~ Con sợ.
C | I can't do it. ~ できない。 ~ dekinai. ~ Con không làm được.
C | I feel better now. ~ もう だいじょうぶ。 ~ mō daijōbu. ~ Con đỡ rồi ạ.
P | I believe in you. ~ しんじてるよ。 ~ shinjiteru yo. ~ Mẹ tin con.

## manners | 🙇 | #DFF3D8 | Good Manners ~ マナー ~ manā ~ Phép lịch sự
P | What do you say? ~ なんて いうの？ ~ nante iu no? ~ Con nói gì nào?
C | Thank you. ~ ありがとう。 ~ arigatō. ~ Con cảm ơn.
C | Please. ~ おねがいします。 ~ onegai shimasu. ~ Làm ơn ạ.
C | I'm sorry. ~ ごめんなさい。 ~ gomen nasai. ~ Con xin lỗi.
C | Excuse me. ~ すみません。 ~ sumimasen. ~ Xin lỗi ạ.
P | Say hello to grandma. ~ おばあちゃんに あいさつ してね。 ~ obāchan ni aisatsu shite ne. ~ Con chào bà đi.
C | Hello, Grandma! ~ おばあちゃん、こんにちは！ ~ obāchan, konnichiwa! ~ Con chào bà ạ!
P | Say goodbye. ~ バイバイ してね。 ~ baibai shite ne. ~ Con chào tạm biệt đi.
P | Wait for your turn. ~ じゅんばんを まってね。 ~ junban o matte ne. ~ Con chờ đến lượt nhé.
P | Don't interrupt, please. ~ はなしの とちゅうで はいらないでね。 ~ hanashi no tochū de hairanaide ne. ~ Đừng ngắt lời người khác nhé.
P | Use your inside voice. ~ ちいさい こえで はなそうね。 ~ chiisai koe de hanasō ne. ~ Ở trong nhà nói nhỏ thôi con.
P | Knock before you come in. ~ はいる まえに ノックしてね。 ~ hairu mae ni nokku shite ne. ~ Gõ cửa trước khi vào nhé.
P | Look at me when I talk. ~ はなす ときは こっちを みてね。 ~ hanasu toki wa kotchi o mite ne. ~ Khi nói chuyện con nhìn mẹ nhé.
P | Ask before you take it. ~ とる まえに きいてね。 ~ toru mae ni kiite ne. ~ Hỏi trước rồi hãy lấy nhé.
C | May I have this? ~ これ もらって いい？ ~ kore moratte ii? ~ Con lấy cái này được không ạ?
C | Can I borrow this? ~ これ かして くれる？ ~ kore kashite kureru? ~ Cho con mượn cái này được không?
C | You go first. ~ おさきに どうぞ。 ~ osaki ni dōzo. ~ Bạn đi trước đi.
P | Hold the door for them. ~ ドアを おさえて あげてね。 ~ doa o osaete agete ne. ~ Con giữ cửa cho người ta nhé.
P | Cover your mouth when you sneeze. ~ くしゃみの ときは くちを おさえてね。 ~ kushami no toki wa kuchi o osaete ne. ~ Hắt hơi thì che miệng nhé.
P | Be gentle with the cat. ~ ねこに やさしくね。 ~ neko ni yasashiku ne. ~ Nhẹ nhàng với mèo nhé.
C | It's OK. ~ いいよ。 ~ ii yo. ~ Không sao đâu.
C | Here you are. ~ はい、どうぞ。 ~ hai, dōzo. ~ Của bạn đây.
P | Say sorry to your friend. ~ おともだちに ごめんねって いおうね。 ~ otomodachi ni gomen ne tte iō ne. ~ Con xin lỗi bạn đi.
C | Are you OK? I'm sorry. ~ だいじょうぶ？ ごめんね。 ~ daijōbu? gomen ne. ~ Bạn có sao không? Mình xin lỗi.

## safety | ⚠️ | #FFE9D6 | Safety ~ あんぜん ~ anzen ~ An toàn
P | Stop! ~ とまって！ ~ tomatte! ~ Dừng lại!
P | Be careful! ~ きを つけて！ ~ ki o tsukete! ~ Cẩn thận!
P | Hold my hand. ~ てを つないで。 ~ te o tsunaide. ~ Nắm tay mẹ nhé.
P | Stay close to me. ~ ママの そばに いてね。 ~ mama no soba ni ite ne. ~ Ở gần mẹ nhé.
P | Don't run on the road. ~ みちで はしらないで。 ~ michi de hashiranaide. ~ Không chạy ngoài đường.
P | Look left and right. ~ みぎと ひだりを みてね。 ~ migi to hidari o mite ne. ~ Nhìn trái, nhìn phải nhé.
P | Wait for the green light. ~ あおに なるまで まってね。 ~ ao ni naru made matte ne. ~ Đợi đèn xanh nhé.
P | Put on your seatbelt. ~ シートベルトを してね。 ~ shītoberuto o shite ne. ~ Con thắt dây an toàn nhé.
P | Wear your helmet. ~ ヘルメットを かぶってね。 ~ herumetto o kabutte ne. ~ Con đội mũ bảo hiểm nhé.
P | Hot! Don't touch. ~ あつい！ さわらないで。 ~ atsui! sawaranaide. ~ Nóng đấy! Đừng chạm vào.
P | Knives are sharp. ~ ナイフは あぶないよ。 ~ naifu wa abunai yo. ~ Dao sắc nguy hiểm lắm.
P | Don't touch the plug. ~ コンセントに さわらないで。 ~ konsento ni sawaranaide. ~ Đừng chạm vào ổ điện.
P | Not in your mouth. ~ くちに いれないで。 ~ kuchi ni irenaide. ~ Không cho vào miệng.
P | Don't climb up there. ~ そこに のぼらないで。 ~ soko ni noboranaide. ~ Đừng trèo lên đó.
P | Walk, don't run. ~ はしらないで あるいてね。 ~ hashiranaide aruite ne. ~ Đi bộ thôi, đừng chạy.
P | Don't go near the water alone. ~ ひとりで みずに ちかづかないで。 ~ hitori de mizu ni chikazukanaide. ~ Đừng tự ra gần nước một mình.
P | Don't go with strangers. ~ しらない ひとに ついて いかないで。 ~ shiranai hito ni tsuite ikanaide. ~ Không đi theo người lạ.
P | If you get lost, stay where you are. ~ まいごに なったら そこで まっててね。 ~ maigo ni nattara soko de mattete ne. ~ Nếu bị lạc, con đứng yên ở đó nhé.
P | Tell a grown-up if you need help. ~ こまったら おとなに いってね。 ~ komattara otona ni itte ne. ~ Cần giúp thì con nói với người lớn nhé.
P | Your body belongs to you. ~ きみの からだは きみの もの。 ~ kimi no karada wa kimi no mono. ~ Cơ thể con là của con.
P | You can say no. ~ いやって いって いいんだよ。 ~ iya tte itte ii n da yo. ~ Con có quyền nói không.
P | No secrets from Mom and Dad. ~ パパと ママには ひみつに しないでね。 ~ papa to mama ni wa himitsu ni shinaide ne. ~ Đừng giữ bí mật với bố mẹ nhé.
C | Help! ~ たすけて！ ~ tasukete! ~ Cứu con với!
C | I'm lost. ~ まいごに なった。 ~ maigo ni natta. ~ Con bị lạc.
C | My name is… ~ ぼくの なまえは… ~ boku no namae wa… ~ Tên con là…

## going-out | 🚗 | #DCEFFF | Going Out ~ おでかけ ~ odekake ~ Đi ra ngoài
P | Let's go out! ~ おでかけ しよう！ ~ odekake shiyō! ~ Mình đi chơi nào!
C | Where are we going? ~ どこに いくの？ ~ doko ni iku no? ~ Mình đi đâu ạ?
P | We're going to the park. ~ こうえんに いくよ。 ~ kōen ni iku yo. ~ Mình đi công viên.
P | We're going to Grandma's house. ~ おばあちゃんの いえに いくよ。 ~ obāchan no ie ni iku yo. ~ Mình sang nhà bà.
P | Get your shoes on. ~ くつを はいてね。 ~ kutsu o haite ne. ~ Con đi giày vào nhé.
P | Did you go to the toilet? ~ トイレに いった？ ~ toire ni itta? ~ Con đi vệ sinh chưa?
P | Get in the car. ~ くるまに のって。 ~ kuruma ni notte. ~ Con lên xe đi.
C | Are we there yet? ~ まだ つかないの？ ~ mada tsukanai no? ~ Sắp đến chưa ạ?
P | Almost there. ~ もうすぐ つくよ。 ~ mōsugu tsuku yo. ~ Sắp đến rồi.
P | We're here! ~ ついたよ！ ~ tsuita yo! ~ Đến nơi rồi!
P | Let's take the bus. ~ バスに のろう。 ~ basu ni norō. ~ Mình đi xe buýt nhé.
P | Press the button. ~ ボタンを おしてね。 ~ botan o oshite ne. ~ Con bấm nút đi.
P | Sit down on the train. ~ でんしゃでは すわってね。 ~ densha de wa suwatte ne. ~ Lên tàu thì ngồi xuống nhé.
C | Look, a fire truck! ~ みて、しょうぼうしゃ！ ~ mite, shōbōsha! ~ Nhìn kìa, xe cứu hỏa!
C | I'm tired. Carry me. ~ つかれた。だっこ。 ~ tsukareta. dakko. ~ Con mệt, bế con đi.
P | Can you walk a little more? ~ もう すこし あるける？ ~ mō sukoshi arukeru? ~ Con đi thêm chút nữa được không?
C | I want to go home. ~ おうちに かえりたい。 ~ ouchi ni kaeritai. ~ Con muốn về nhà.
P | Time to go home. ~ かえる じかんだよ。 ~ kaeru jikan da yo. ~ Đến giờ về rồi.
C | I don't want to go yet. ~ まだ かえりたくない。 ~ mada kaeritakunai. ~ Con chưa muốn về.
P | Let's come again. ~ また こようね。 ~ mata kyō ne. ~ Mình lại đến lần sau nhé.
C | I'm home! ~ ただいま！ ~ tadaima! ~ Con về rồi!
P | Welcome home! ~ おかえり！ ~ okaeri! ~ Con về rồi đấy à!
P | Did you have fun? ~ たのしかった？ ~ tanoshikatta? ~ Con có vui không?
C | That was so much fun! ~ すごく たのしかった！ ~ sugoku tanoshikatta! ~ Vui quá đi!

## playtime | 🧸 | #FFF1D6 | Playtime ~ あそびの じかん ~ asobi no jikan ~ Giờ chơi
C | Let's play! ~ あそぼう！ ~ asobō! ~ Mình chơi đi!
C | Play with me! ~ いっしょに あそんで！ ~ issho ni asonde! ~ Chơi với con đi!
P | What do you want to play? ~ なにして あそぶ？ ~ nani shite asobu? ~ Con muốn chơi gì?
C | Let's play hide-and-seek. ~ かくれんぼ しよう。 ~ kakurenbo shiyō. ~ Mình chơi trốn tìm đi.
P | Ready or not, here I come! ~ もう いいかい？ さがすよ！ ~ mō ii kai? sagasu yo! ~ Xong chưa? Mẹ đi tìm đây!
C | Not yet! ~ まあだだよ！ ~ mā da da yo! ~ Chưa xong!
C | Ready! ~ もう いいよ！ ~ mō ii yo! ~ Xong rồi!
P | Found you! ~ みーつけた！ ~ mī tsuketa! ~ Tìm thấy rồi!
C | It's my turn. ~ ぼくの ばん。 ~ boku no ban. ~ Đến lượt con.
P | Now it's your turn. ~ つぎは きみの ばんだよ。 ~ tsugi wa kimi no ban da yo. ~ Giờ đến lượt con.
P | Let's build a tower. ~ タワーを つくろう。 ~ tawā o tsukurō. ~ Mình xây tháp nào.
C | It fell down! ~ たおれちゃった！ ~ taorechatta! ~ Đổ mất rồi!
P | Let's build it again. ~ もう いちど つくろう。 ~ mō ichido tsukurō. ~ Mình xây lại nhé.
P | Roll the ball to me. ~ ボールを ころがして。 ~ bōru o korogashite. ~ Con lăn bóng cho mẹ đi.
P | Catch! ~ キャッチ！ ~ kyatchi! ~ Bắt nè!
C | Let's play pretend. ~ ごっこあそび しよう。 ~ gokko asobi shiyō. ~ Mình chơi đóng vai đi.
C | I'll be the doctor. ~ ぼく おいしゃさん やる。 ~ boku oishasan yaru. ~ Con làm bác sĩ.
P | Let's draw together. ~ いっしょに えを かこう。 ~ issho ni e o kakō. ~ Mình cùng vẽ nhé.
P | What are you making? ~ なにを つくってるの？ ~ nani o tsukutteru no? ~ Con đang làm gì đấy?
P | Let's sing a song. ~ うたを うたおう。 ~ uta o utaō. ~ Mình hát một bài nhé.
P | Let's dance! ~ おどろう！ ~ odorō! ~ Mình nhảy nào!
P | Share with your sister. ~ いもうとと わけてね。 ~ imōto to wakete ne. ~ Chia cho em gái với nhé.
C | Can I play with you? ~ いれて！ ~ irete! ~ Cho tớ chơi với!
C | Sure, come and play! ~ いいよ、いっしょに あそぼう！ ~ ii yo, issho ni asobō! ~ Được, chơi cùng nhé!
P | Five more minutes of play. ~ あと ごふん あそんだら おわりね。 ~ ato gofun asondara owari ne. ~ Chơi thêm năm phút nữa thôi nhé.
`;
