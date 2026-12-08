/**
 * Truyện tranh động dùng chung cho Pip English và Momo Nihongo. Định dạng: xem parse.ts.
 * Mỗi giá trị sống có 4 truyện từ dễ (Mầm 2–3) đến khó (Cây 10–12). Bản miễn phí mở 3 truyện đầu mỗi giá trị.
 */
export const STORIES_TXT = `
# share-apple | share | a
T Bear Shares His Apple ~ くまの りんご ~ kuma no ringo ~ Gấu con chia táo
@ meadow | bear:happy | apple
L Bear has three red apples. ~ くまは あかい りんごを みっつ もっています。 ~ kuma wa akai ringo o mittsu motte imasu. ~ Gấu có ba quả táo đỏ.
@ meadow | bear:happy bunny:sad | apple
L Bunny has no apples. ~ うさぎは りんごが ありません。 ~ usagi wa ringo ga arimasen. ~ Thỏ không có quả táo nào.
@ meadow | bunny:sad | -
L Bunny is hungry. ~ うさぎは おなかが すいています。 ~ usagi wa onaka ga suite imasu. ~ Thỏ đang đói bụng.
C+ Share an apple. ~ りんごを ひとつ あげる。 ~ ringo o hitotsu ageru. ~ Chia cho Thỏ một quả. >> Bunny smiles. They eat together! ~ うさぎは にっこり。いっしょに たべました！ ~ usagi wa nikkori. issho ni tabemashita! ~ Thỏ cười tươi. Hai bạn cùng ăn!
C- Keep them all. ~ ぜんぶ じぶんで たべる。 ~ zenbu jibun de taberu. ~ Giữ hết cho mình. >> Bear eats alone. He feels a little sad. ~ くまは ひとりで たべました。すこし さびしいです。 ~ kuma wa hitori de tabemashita. sukoshi sabishii desu. ~ Gấu ăn một mình, thấy hơi buồn.
= Sharing makes us happy. ~ わけあうと みんな うれしい。 ~ wakeau to minna ureshii. ~ Chia sẻ làm mọi người cùng vui.
? Hôm nay con đã chia sẻ gì với bạn? Con thấy thế nào?
M Why should Bear share? ~ どうして くまは わけるの？ ~ dōshite kuma wa wakeru no? ~ Vì sao Gấu nên chia táo?

# share-kite | share | b
T Two Friends, One Kite ~ ひとつの たこ ~ hitotsu no tako ~ Một con diều, hai người bạn
@ park | kid:happy | kite
L Mai has a new kite. ~ マイちゃんは あたらしい たこを もっています。 ~ Mai-chan wa atarashii tako o motte imasu. ~ Mai có một con diều mới.
@ park | kid:happy kid:sad | kite
L Her friend Bo wants to fly it too. ~ ともだちの ボーくんも あげたいです。 ~ tomodachi no Bō-kun mo agetai desu. ~ Bạn Bo cũng muốn thả diều.
C+ Take turns. ~ じゅんばんに あげる。 ~ junban ni ageru. ~ Thay phiên nhau thả. >> The kite flies high. Both friends laugh! ~ たこは たかく とびました。ふたりとも わらいました！ ~ tako wa takaku tobimashita. futari tomo waraimashita! ~ Diều bay thật cao. Cả hai cùng cười!
C- Say "No, it's mine!" ~ 「だめ、わたしの！」と いう。 ~ "dame, watashi no!" to iu. ~ Nói "Không, của tớ!" >> Bo walks away. Mai plays alone. ~ ボーくんは かえりました。マイちゃんは ひとりです。 ~ Bō-kun wa kaerimashita. Mai-chan wa hitori desu. ~ Bo bỏ đi. Mai chơi một mình.
= Taking turns is fun. ~ じゅんばんこは たのしい。 ~ junbanko wa tanoshii. ~ Thay phiên nhau thật vui.
? Con có đồ chơi nào muốn chơi cùng bạn không?
M What toy can you share? ~ どの おもちゃを かせる？ ~ dono omocha o kaseru? ~ Con có thể cho bạn mượn đồ chơi nào?

# share-umbrella | share | c
T The Big Umbrella ~ おおきな かさ ~ ōkina kasa ~ Chiếc ô to
@ school | frog:happy | umbrella
L After school, it starts to rain. ~ がっこうの あと、あめが ふってきました。 ~ gakkō no ato, ame ga futte kimashita. ~ Tan học, trời bắt đầu mưa.
@ school | frog:happy chick:sad | umbrella
L Frog has a big umbrella. Chick has none. ~ かえるは おおきな かさを もっています。ひよこは もっていません。 ~ kaeru wa ōkina kasa o motte imasu. hiyoko wa motte imasen. ~ Ếch có chiếc ô to. Gà con thì không có.
C+ "Come under my umbrella!" ~ 「いっしょに はいろう！」 ~ "issho ni hairō!" ~ "Vào đây che chung nhé!" >> They walk home together, dry and happy. ~ ふたりは ぬれずに、いっしょに かえりました。 ~ futari wa nurezu ni, issho ni kaerimashita. ~ Hai bạn cùng về nhà, không bị ướt.
C- Run home alone. ~ ひとりで はしって かえる。 ~ hitori de hashitte kaeru. ~ Chạy về một mình. >> Chick gets wet and catches a cold. ~ ひよこは ぬれて、かぜを ひきました。 ~ hiyoko wa nurete, kaze o hikimashita. ~ Gà con bị ướt và cảm lạnh.
= Sharing can help a friend. ~ わけあうと ともだちを たすけられる。 ~ wakeau to tomodachi o tasukerareru. ~ Chia sẻ có thể giúp bạn mình.
? Con đã bao giờ cho bạn dùng chung đồ của mình chưa?
M How did Chick feel? ~ ひよこは どんな きもちだった？ ~ hiyoko wa donna kimochi datta? ~ Gà con cảm thấy thế nào?

# share-cake | share | d
T The Last Piece of Cake ~ さいごの ケーキ ~ saigo no kēki ~ Miếng bánh cuối cùng
@ room | kid:happy pig:calm cat:calm | cake
L There is one piece of cake and three friends. ~ ケーキは ひとつ、ともだちは さんにん。 ~ kēki wa hitotsu, tomodachi wa sannin. ~ Còn một miếng bánh mà có ba người bạn.
@ room | kid:calm pig:sad cat:sad | cake
L Everyone looks at the cake, but nobody speaks. ~ みんな ケーキを みています。でも だれも はなしません。 ~ minna kēki o mite imasu. demo dare mo hanashimasen. ~ Ai cũng nhìn miếng bánh nhưng không ai nói gì.
C+ Cut it into three pieces. ~ みっつに きって わける。 ~ mittsu ni kitte wakeru. ~ Cắt làm ba phần chia đều. >> Each piece is small, but everyone smiles. ~ ちいさいけど、みんな にこにこ。 ~ chiisai kedo, minna nikoniko. ~ Miếng nhỏ thôi nhưng ai cũng tươi cười.
C- Take it quickly. ~ はやく とって たべる。 ~ hayaku totte taberu. ~ Lấy thật nhanh rồi ăn. >> The cake is sweet, but nobody talks anymore. ~ ケーキは あまいけど、みんな だまって しまいました。 ~ kēki wa amai kedo, minna damatte shimaimashita. ~ Bánh ngọt nhưng mọi người im lặng, không vui.
= Fair sharing keeps friends close. ~ こうへいに わけると、なかよく いられる。 ~ kōhei ni wakeru to, nakayoku irareru. ~ Chia công bằng giúp bạn bè luôn thân nhau.
? Khi chỉ còn một phần mà nhiều người muốn, con sẽ chia thế nào cho công bằng?
M What is a fair way to share? ~ こうへいに わけるには どうする？ ~ kōhei ni wakeru ni wa dō suru? ~ Chia thế nào là công bằng?

# self-shoes | self | a
T I Can Do It! ~ ひとりで できた！ ~ hitori de dekita! ~ Con tự làm được!
@ room | fox:calm | shoe
L Little Fox wants to go out. ~ こぎつねは そとに いきたいです。 ~ kogitsune wa soto ni ikitai desu. ~ Cáo con muốn ra ngoài chơi.
@ room | fox:sad | shoe
L The shoe is hard to put on. ~ くつを はくのが むずかしい。 ~ kutsu o haku no ga muzukashii. ~ Đi giày thật khó.
C+ Try again! ~ もういちど！ ~ mō ichido! ~ Thử lại lần nữa! >> Pull, pull… Fox did it! ~ ぎゅっ、ぎゅっ… できた！ ~ gyu, gyu… dekita! ~ Kéo, kéo… Cáo con làm được rồi!
C+ Ask Mom kindly for help. ~ 「てつだって ください」と いう。 ~ "tetsudatte kudasai" to iu. ~ Lễ phép nhờ mẹ giúp. >> Mom shows how. Next time, Fox can do it alone. ~ ママが おしえてくれました。つぎは ひとりで できます。 ~ mama ga oshiete kuremashita. tsugi wa hitori de dekimasu. ~ Mẹ chỉ cách, lần sau Cáo con tự làm được.
C- Cry and give up. ~ ないて やめる。 ~ naite yameru. ~ Khóc rồi bỏ cuộc. >> Fox stays inside. Everyone else is playing. ~ こぎつねは いえに いました。みんなは あそんでいます。 ~ kogitsune wa ie ni imashita. minna wa asonde imasu. ~ Cáo con ở trong nhà, các bạn đang chơi ngoài kia.
= I can do it by myself. ~ じぶんで できる！ ~ jibun de dekiru! ~ Con tự làm được!
? Hôm nay con đã tự làm được việc gì?
M What can you do by yourself? ~ じぶんで なにが できる？ ~ jibun de nani ga dekiru? ~ Con tự làm được việc gì?

# self-tidy | self | a
T Tidy Up, Bear! ~ おかたづけ ~ okatazuke ~ Dọn đồ chơi thôi!
@ room | bear:happy | toy
L Bear played with many toys. ~ くまは たくさんの おもちゃで あそびました。 ~ kuma wa takusan no omocha de asobimashita. ~ Gấu chơi với rất nhiều đồ chơi.
@ room | bear:calm | toy
L Now the floor is messy. ~ ゆかが ちらかっています。 ~ yuka ga chirakatte imasu. ~ Giờ sàn nhà bừa bộn quá.
C+ Put the toys back. ~ おもちゃを かたづける。 ~ omocha o katazukeru. ~ Tự cất đồ chơi về chỗ. >> The room is clean. Bear feels proud! ~ へやが きれいに なりました。くまは うれしい！ ~ heya ga kirei ni narimashita. kuma wa ureshii! ~ Phòng sạch rồi. Gấu thấy thật tự hào!
C- Leave them for Mom. ~ ママに まかせる。 ~ mama ni makaseru. ~ Để đó cho mẹ dọn. >> Mom is tired. Bear steps on a block. Ouch! ~ ママは つかれています。くまは つみきを ふんで いたい！ ~ mama wa tsukarete imasu. kuma wa tsumiki o funde itai! ~ Mẹ mệt. Gấu giẫm phải khối gỗ, đau quá!
= I clean up my own toys. ~ じぶんの おもちゃは じぶんで かたづける。 ~ jibun no omocha wa jibun de katazukeru. ~ Đồ chơi của mình, mình tự dọn.
? Con có thể tự dọn những gì trong phòng mình?
M How do you help at home? ~ いえで どんな おてつだいを する？ ~ ie de donna otetsudai o suru? ~ Con giúp việc nhà như thế nào?

# self-brush | self | b
T Brush, Brush, Brush ~ はみがき ~ hamigaki ~ Đánh răng nào
@ room | chick:calm | -
L It is bedtime for Chick. ~ ひよこの ねる じかんです。 ~ hiyoko no neru jikan desu. ~ Đến giờ đi ngủ của Gà con.
@ room | chick:sad | -
L Chick is sleepy, but her teeth are not clean. ~ ひよこは ねむいけど、はが きれいじゃない。 ~ hiyoko wa nemui kedo, ha ga kirei janai. ~ Gà con buồn ngủ nhưng răng chưa sạch.
C+ Brush her teeth. ~ はを みがく。 ~ ha o migaku. ~ Tự đánh răng. >> Shiny teeth! Chick sleeps well. ~ ピカピカの は！ぐっすり ねました。 ~ pikapika no ha! gussuri nemashita. ~ Răng sáng bóng! Gà con ngủ thật ngon.
C- Go to bed now. ~ すぐ ねる。 ~ sugu neru. ~ Đi ngủ luôn. >> In the morning, Chick has a toothache. ~ あさ、はが いたく なりました。 ~ asa, ha ga itaku narimashita. ~ Sáng ra, Gà con bị đau răng.
= Little jobs every day make me strong. ~ まいにちの ちいさな ことが だいじ。 ~ mainichi no chiisana koto ga daiji. ~ Việc nhỏ mỗi ngày giúp con lớn khỏe.
? Mỗi tối con tự làm những việc gì trước khi đi ngủ?
M What do you do before bed? ~ ねる まえに なにを する？ ~ neru mae ni nani o suru? ~ Trước khi ngủ con làm gì?

# self-errand | self | d
T My First Errand ~ はじめての おつかい ~ hajimete no otsukai ~ Lần đầu tự đi mua đồ
@ park | kid:happy | -
L Mom asks Nam to buy bread at the shop. ~ ママは ナムくんに パンを たのみました。 ~ mama wa Namu-kun ni pan o tanomimashita. ~ Mẹ nhờ Nam ra tiệm mua bánh mì.
@ park | kid:calm dog:happy | ball
L On the way, a dog wants to play with him. ~ みちで いぬが あそぼうと よっています。 ~ michi de inu ga asobō to yotte imasu. ~ Trên đường, một chú chó rủ Nam chơi.
C+ Buy the bread first, then play. ~ さきに パンを かって、それから あそぶ。 ~ saki ni pan o katte, sorekara asobu. ~ Mua bánh trước, chơi sau. >> Nam comes home with warm bread. Mom says "Great job!" ~ ナムくんは あたたかい パンを もって かえりました。「よく できたね！」 ~ Namu-kun wa atatakai pan o motte kaerimashita. "yoku dekita ne!" ~ Nam mang bánh nóng về. Mẹ khen "Con giỏi lắm!"
C- Play all afternoon. ~ ずっと あそぶ。 ~ zutto asobu. ~ Chơi cả buổi chiều. >> The shop is closed. No bread for dinner. ~ おみせは しまっていました。パンが ありません。 ~ omise wa shimatte imashita. pan ga arimasen. ~ Tiệm đóng cửa mất rồi. Bữa tối không có bánh.
= Finish my task first. ~ たのまれた ことを さきに する。 ~ tanomareta koto o saki ni suru. ~ Làm xong việc được giao trước đã.
? Nếu con được nhờ một việc, con sẽ làm thế nào để không quên?
M What is your job at home? ~ いえで あなたの しごとは なに？ ~ ie de anata no shigoto wa nani? ~ Ở nhà con được giao việc gì?

# listen-owl | listen | a
T Owl Listens ~ ふくろうは きく ~ fukurō wa kiku ~ Cú mèo biết lắng nghe
@ night | owl:calm bunny:sad | -
L Bunny is sad tonight. ~ こんや うさぎは かなしいです。 ~ kon'ya usagi wa kanashii desu. ~ Tối nay Thỏ buồn.
@ night | owl:calm bunny:sad | star
L Bunny wants to talk. ~ うさぎは はなしたいです。 ~ usagi wa hanashitai desu. ~ Thỏ muốn kể chuyện.
C+ Listen quietly. ~ しずかに きく。 ~ shizuka ni kiku. ~ Ngồi yên lắng nghe. >> Bunny feels better. "Thank you, Owl." ~ うさぎは げんきに なりました。「ありがとう」 ~ usagi wa genki ni narimashita. "arigatō" ~ Thỏ thấy khá hơn. "Cảm ơn Cú nhé."
C- Talk about yourself. ~ じぶんの はなしを する。 ~ jibun no hanashi o suru. ~ Chỉ kể chuyện của mình. >> Bunny stops talking and goes home. ~ うさぎは だまって かえりました。 ~ usagi wa damatte kaerimashita. ~ Thỏ im lặng rồi đi về.
= Good friends listen. ~ いい ともだちは よく きく。 ~ ii tomodachi wa yoku kiku. ~ Bạn tốt biết lắng nghe.
? Khi bạn buồn, con sẽ làm gì?
M Who listens to you? ~ だれが あなたの はなしを きいてくれる？ ~ dare ga anata no hanashi o kiite kureru? ~ Ai hay lắng nghe con?

# listen-baby | listen | b
T Shh, the Baby Sleeps ~ しずかに ね ~ shizuka ni ne ~ Suỵt, em bé đang ngủ
@ room | cat:happy | ball
L Kitty wants to play with the ball. ~ ねこは ボールで あそびたい。 ~ neko wa bōru de asobitai. ~ Mèo con muốn chơi bóng.
@ room | cat:calm | -
L Mom says, "Shh. The baby is sleeping." ~ ママが 「しーっ、あかちゃんが ねているよ」と いいました。 ~ mama ga "shī, akachan ga nete iru yo" to iimashita. ~ Mẹ nói: "Suỵt, em bé đang ngủ."
C+ Play quietly. ~ しずかに あそぶ。 ~ shizuka ni asobu. ~ Chơi thật khẽ. >> The baby sleeps. Mom gives Kitty a hug. ~ あかちゃんは ぐっすり。ママは ねこを ぎゅっ。 ~ akachan wa gussuri. mama wa neko o gyu. ~ Em bé ngủ ngon. Mẹ ôm Mèo con thật chặt.
C- Bounce the ball loudly. ~ ボールを ドンドン つく。 ~ bōru o dondon tsuku. ~ Đập bóng thật to. >> The baby wakes up and cries. ~ あかちゃんが おきて なきました。 ~ akachan ga okite nakimashita. ~ Em bé thức dậy và khóc.
= I listen when grown-ups ask. ~ おとなの はなしを よく きく。 ~ otona no hanashi o yoku kiku. ~ Con lắng nghe khi người lớn dặn.
? Khi mẹ dặn điều gì, con làm sao để nhớ?
M Why play quietly? ~ どうして しずかに あそぶの？ ~ dōshite shizuka ni asobu no? ~ Vì sao phải chơi khẽ?

# listen-teacher | listen | c
T Teacher Hen's Map ~ せんせいの ちず ~ sensei no chizu ~ Tấm bản đồ của cô Gà Mái
@ school | chick:calm frog:happy bunny:happy | book
L Teacher Hen explains the way to the picnic. ~ せんせいが ピクニックへの みちを はなしています。 ~ sensei ga pikunikku e no michi o hanashite imasu. ~ Cô Gà Mái chỉ đường đi dã ngoại.
@ school | frog:happy bunny:calm | -
L Frog wants to talk with Bunny. ~ かえるは うさぎと おしゃべりしたい。 ~ kaeru wa usagi to oshaberi shitai. ~ Ếch muốn nói chuyện với Thỏ.
C+ Listen to Teacher first. ~ さきに せんせいの はなしを きく。 ~ saki ni sensei no hanashi o kiku. ~ Nghe cô nói trước đã. >> Frog finds the picnic place first! ~ かえるは いちばんに ピクニックの ばしょに つきました！ ~ kaeru wa ichiban ni pikunikku no basho ni tsukimashita! ~ Ếch tìm ra chỗ dã ngoại đầu tiên!
C- Chat with Bunny. ~ うさぎと おしゃべりする。 ~ usagi to oshaberi suru. ~ Nói chuyện với Thỏ. >> Frog and Bunny get lost in the woods. ~ ふたりは もりで まいごに なりました。 ~ futari wa mori de maigo ni narimashita. ~ Ếch và Thỏ bị lạc trong rừng.
= Listening helps me know what to do. ~ よく きくと、なにを するか わかる。 ~ yoku kiku to, nani o suru ka wakaru. ~ Lắng nghe giúp con biết phải làm gì.
? Ở lớp, khi cô đang nói mà bạn rủ nói chuyện, con sẽ làm gì?
M When is it hard to listen? ~ きくのが むずかしいのは どんな とき？ ~ kiku no ga muzukashii no wa donna toki? ~ Lúc nào con thấy khó lắng nghe?

# listen-sides | listen | d
T Two Sides of the Story ~ ふたりの はなし ~ futari no hanashi ~ Hai phía câu chuyện
@ park | dog:sad cat:sad kid:calm | ball
L Dog and Cat are arguing about the ball. ~ いぬと ねこが ボールの ことで けんかしています。 ~ inu to neko ga bōru no koto de kenka shite imasu. ~ Chó và Mèo cãi nhau vì quả bóng.
@ park | dog:sad cat:sad | ball
L Both say, "It's my turn!" ~ ふたりとも 「ぼくの ばん！」と いいます。 ~ futari tomo "boku no ban!" to iimasu. ~ Cả hai đều nói: "Đến lượt tớ!"
C+ Listen to both, then decide. ~ ふたりの はなしを きいてから きめる。 ~ futari no hanashi o kiite kara kimeru. ~ Nghe cả hai bạn rồi mới quyết định. >> They agree to play together. No more fighting. ~ いっしょに あそぶことに しました。けんかは おわり。 ~ issho ni asobu koto ni shimashita. kenka wa owari. ~ Hai bạn đồng ý chơi chung. Hết cãi nhau.
C- Take your best friend's side. ~ なかよしの みかたを する。 ~ nakayoshi no mikata o suru. ~ Bênh bạn thân của mình. >> The other friend feels it is unfair and leaves. ~ もう ひとりは 「ずるい」と おもって かえりました。 ~ mō hitori wa "zurui" to omotte kaerimashita. ~ Bạn kia thấy không công bằng và bỏ về.
= Hear everyone before deciding. ~ きめる まえに みんなの はなしを きく。 ~ kimeru mae ni minna no hanashi o kiku. ~ Nghe hết mọi người rồi mới quyết định.
? Khi hai bạn cãi nhau, con làm sao để hiểu cả hai?
M How do you solve a fight? ~ けんかを どう やって なおす？ ~ kenka o dō yatte naosu? ~ Con giải quyết cãi nhau thế nào?

# good-sorry | good | a
T Sorry, Bunny ~ ごめんなさい ~ gomen nasai ~ Lời xin lỗi của Gấu
@ park | bear:happy bunny:happy | flower
L Bunny made a pretty flower garden. ~ うさぎは きれいな はなばたけを つくりました。 ~ usagi wa kirei na hanabatake o tsukurimashita. ~ Thỏ làm một vườn hoa thật đẹp.
@ park | bear:sad bunny:sad | flower
L Bear runs and steps on the flowers. ~ くまが はしって、はなを ふんで しまいました。 ~ kuma ga hashitte, hana o funde shimaimashita. ~ Gấu chạy và giẫm phải hoa.
C+ Say sorry and help fix it. ~ 「ごめんなさい」と いって なおす。 ~ "gomen nasai" to itte naosu. ~ Xin lỗi và giúp trồng lại. >> Together they plant new flowers. ~ いっしょに あたらしい はなを うえました。 ~ issho ni atarashii hana o uemashita. ~ Hai bạn cùng trồng hoa mới.
C- Run away. ~ にげる。 ~ nigeru. ~ Bỏ chạy. >> Bunny cries alone in the broken garden. ~ うさぎは ひとりで ないています。 ~ usagi wa hitori de naite imasu. ~ Thỏ ngồi khóc một mình.
= Say sorry when I make a mistake. ~ まちがえたら ごめんなさいと いう。 ~ machigaetara gomen nasai to iu. ~ Khi làm sai, con nói lời xin lỗi.
? Lần gần nhất con nói "con xin lỗi" là khi nào?
M What do you say when you make a mistake? ~ まちがえたら なんて いう？ ~ machigaetara nante iu? ~ Khi làm sai con sẽ nói gì?

# good-truth | good | b
T Pig Tells the Truth ~ ほんとうの こと ~ hontō no koto ~ Heo con nói thật
@ room | pig:happy | ball
L Pig plays ball in the house. ~ ぶたは いえの なかで ボールあそびを しました。 ~ buta wa ie no naka de bōru asobi o shimashita. ~ Heo con chơi bóng trong nhà.
@ room | pig:sad | ball
L Crash! Mom's cup is broken. ~ ガシャン！ママの コップが われました。 ~ gashan! mama no koppu ga waremashita. ~ Choang! Cái cốc của mẹ bị vỡ.
C+ Tell Mom the truth. ~ ママに ほんとうの ことを いう。 ~ mama ni hontō no koto o iu. ~ Nói thật với mẹ. >> Mom hugs Pig. "Thank you for telling me." ~ ママは ぶたを だきしめました。「おしえてくれて ありがとう」 ~ mama wa buta o dakishimemashita. "oshiete kurete arigatō" ~ Mẹ ôm Heo con: "Cảm ơn con đã nói thật."
C- Say the cat did it. ~ 「ねこが やった」と いう。 ~ "neko ga yatta" to iu. ~ Đổ cho Mèo. >> Cat gets the blame, and Pig feels bad inside. ~ ねこが しかられて、ぶたの こころが いたいです。 ~ neko ga shikararete, buta no kokoro ga itai desu. ~ Mèo bị mắng oan, Heo con thấy áy náy.
= Telling the truth is brave. ~ ほんとうの ことを いうのは ゆうき。 ~ hontō no koto o iu no wa yūki. ~ Nói thật là dũng cảm.
? Vì sao nói thật lại quan trọng?
M Why is telling the truth good? ~ どうして ほんとうの ことを いうの？ ~ dōshite hontō no koto o iu no? ~ Vì sao nói thật là tốt?

# good-thanks | good | c
T Thank You, Dog ~ ありがとう ~ arigatō ~ Cảm ơn bạn Chó
@ beach | cat:sad | toy
L Kitty dropped her toy in the water. ~ ねこは おもちゃを みずに おとしました。 ~ neko wa omocha o mizu ni otoshimashita. ~ Mèo con đánh rơi đồ chơi xuống nước.
@ beach | cat:happy dog:happy | toy
L Dog jumps in and brings it back. ~ いぬが とびこんで、とってきてくれました。 ~ inu ga tobikonde, totte kite kuremashita. ~ Chó nhảy xuống nhặt lên giúp.
C+ Say "Thank you!" ~ 「ありがとう！」と いう。 ~ "arigatō!" to iu. ~ Nói "Cảm ơn bạn!" >> Dog wags his tail. They become best friends. ~ いぬは しっぽを ふりました。なかよしに なりました。 ~ inu wa shippo o furimashita. nakayoshi ni narimashita. ~ Chó vẫy đuôi. Hai bạn thành bạn thân.
C- Take the toy and go. ~ だまって もっていく。 ~ damatte motte iku. ~ Cầm đồ chơi rồi đi luôn. >> Dog feels sad. Next time he may not help. ~ いぬは かなしい きもちに なりました。 ~ inu wa kanashii kimochi ni narimashita. ~ Chó thấy buồn, lần sau có thể chẳng muốn giúp nữa.
= Say thank you when someone helps. ~ たすけてもらったら ありがとう。 ~ tasukete morattara arigatō. ~ Được giúp thì nói lời cảm ơn.
? Hôm nay ai đã giúp con? Con đã cảm ơn chưa?
M Who do you want to thank? ~ だれに ありがとうと いいたい？ ~ dare ni arigatō to iitai? ~ Con muốn cảm ơn ai?

# good-kind | good | d
T Not Funny ~ わらえない じょうだん ~ waraenai jōdan ~ Trò đùa không vui
@ school | kid:calm frog:sad pig:happy | -
L Some kids laugh at Frog's voice. ~ みんなが かえるの こえを わらっています。 ~ minna ga kaeru no koe o waratte imasu. ~ Vài bạn cười chê giọng của Ếch.
@ school | kid:calm frog:sad | -
L Frog looks down and says nothing. ~ かえるは したを むいて だまっています。 ~ kaeru wa shita o muite damatte imasu. ~ Ếch cúi đầu, không nói gì.
C+ Say "Stop, that's not kind." ~ 「やめて。やさしくないよ」と いう。 ~ "yamete. yasashikunai yo" to iu. ~ Nói "Dừng lại, như vậy không tử tế." >> The laughing stops. Frog smiles a little. ~ わらいが とまりました。かえるは すこし わらいました。 ~ warai ga tomarimashita. kaeru wa sukoshi waraimashita. ~ Tiếng cười dừng lại. Ếch mỉm cười một chút.
C+ Tell a teacher. ~ せんせいに はなす。 ~ sensei ni hanasu. ~ Kể với thầy cô. >> The teacher talks to the class. Everyone says sorry. ~ せんせいが はなして、みんな あやまりました。 ~ sensei ga hanashite, minna ayamarimashita. ~ Cô nói chuyện với cả lớp, mọi người xin lỗi Ếch.
C- Laugh with them. ~ いっしょに わらう。 ~ issho ni warau. ~ Cười theo các bạn. >> Frog stays home the next day. ~ つぎの ひ、かえるは がっこうを やすみました。 ~ tsugi no hi, kaeru wa gakkō o yasumimashita. ~ Hôm sau, Ếch nghỉ học ở nhà.
= Being kind takes courage. ~ やさしく するには ゆうきが いる。 ~ yasashiku suru ni wa yūki ga iru. ~ Tử tế cần có lòng dũng cảm.
? Nếu thấy bạn bị chê cười, con sẽ làm gì?
M What would you do to help Frog? ~ かえるを どう たすける？ ~ kaeru o dō tasukeru? ~ Con sẽ giúp Ếch thế nào?

# speak-want | speak | a
T Chick Says What She Wants ~ ひよこの おねがい ~ hiyoko no onegai ~ Gà con nói điều mình muốn
@ room | chick:sad | cake
L Chick wants a piece of cake. ~ ひよこは ケーキが ほしいです。 ~ hiyoko wa kēki ga hoshii desu. ~ Gà con muốn ăn bánh.
@ room | chick:sad bear:calm | cake
L But Chick is shy. ~ でも ひよこは はずかしい。 ~ demo hiyoko wa hazukashii. ~ Nhưng Gà con ngại quá.
C+ Say "May I have some, please?" ~ 「ください」と いう。 ~ "kudasai" to iu. ~ Nói "Cho con xin ạ." >> Bear gives Chick a big piece! ~ くまは おおきい ケーキを くれました！ ~ kuma wa ōkii kēki o kuremashita! ~ Gấu đưa cho Gà con miếng bánh to!
C- Say nothing. ~ なにも いわない。 ~ nani mo iwanai. ~ Không nói gì cả. >> The cake is all gone. ~ ケーキは なくなりました。 ~ kēki wa naku narimashita. ~ Bánh hết sạch rồi.
= I can say what I want, politely. ~ ていねいに いえば つたわる。 ~ teinei ni ieba tsutawaru. ~ Nói lễ phép thì ai cũng hiểu con muốn gì.
? Khi muốn điều gì, con sẽ nói thế nào cho lễ phép?
M What do you want today? ~ きょう なにが ほしい？ ~ kyō nani ga hoshii? ~ Hôm nay con muốn gì?

# speak-no | speak | b
T It's OK to Say No ~ いやと いっていい ~ iya to itte ii ~ Được phép nói "Không"
@ park | bunny:happy fox:happy | ball
L Fox wants to play rough games. ~ きつねは らんぼうな あそびを したがります。 ~ kitsune wa ranbō na asobi o shitagarimasu. ~ Cáo muốn chơi trò xô đẩy.
@ park | bunny:sad fox:happy | -
L Bunny does not like it. It hurts. ~ うさぎは いやです。いたいから。 ~ usagi wa iya desu. itai kara. ~ Thỏ không thích, vì đau lắm.
C+ Say "No, I don't like that." ~ 「いや、それは きらい」と いう。 ~ "iya, sore wa kirai" to iu. ~ Nói "Không, tớ không thích." >> Fox stops. They play a gentle game. ~ きつねは やめました。やさしい あそびを しました。 ~ kitsune wa yamemashita. yasashii asobi o shimashita. ~ Cáo dừng lại. Hai bạn chơi trò nhẹ nhàng.
C- Keep quiet and cry. ~ がまんして なく。 ~ gaman shite naku. ~ Im lặng chịu đựng rồi khóc. >> Fox does not know Bunny is hurt. ~ きつねは うさぎが いたいことを しりません。 ~ kitsune wa usagi ga itai koto o shirimasen. ~ Cáo không biết là Thỏ đang đau.
= My feelings matter. I can say no. ~ じぶんの きもちは だいじ。いやと いえる。 ~ jibun no kimochi wa daiji. iya to ieru. ~ Cảm xúc của con quan trọng. Con có quyền nói "không".
? Khi có ai làm con khó chịu, con sẽ nói gì?
M When do you say no? ~ どんな とき いやと いう？ ~ donna toki iya to iu? ~ Khi nào con nói "không"?

# speak-idea | speak | c
T Owl's Big Idea ~ ふくろうの アイデア ~ fukurō no aidea ~ Ý tưởng của Cú mèo
@ school | owl:calm bear:happy dog:happy | -
L The class is planning a party. ~ クラスで パーティーの けいかくを しています。 ~ kurasu de pātī no keikaku o shite imasu. ~ Cả lớp đang lên kế hoạch tổ chức tiệc.
@ school | owl:calm | star
L Owl has an idea, but she is not sure. ~ ふくろうには アイデアが あります。でも じしんが ありません。 ~ fukurō ni wa aidea ga arimasu. demo jishin ga arimasen. ~ Cú có một ý tưởng nhưng chưa tự tin.
C+ Raise her wing and share it. ~ はねを あげて はなす。 ~ hane o agete hanasu. ~ Giơ cánh lên và nói ra. >> Everyone loves the star party idea! ~ ほしの パーティーに みんな さんせい！ ~ hoshi no pātī ni minna sansei! ~ Cả lớp thích ngay ý tưởng tiệc ngôi sao!
C- Keep the idea inside. ~ だまっている。 ~ damatte iru. ~ Giữ ý tưởng trong lòng. >> The party is fine, but Owl wonders "What if…?" ~ パーティーは ふつう。ふくろうは 「もし いっていたら…」 ~ pātī wa futsū. fukurō wa "moshi itte itara…" ~ Bữa tiệc bình thường, Cú cứ tiếc "Giá mà mình nói…"
= My ideas are worth sharing. ~ じぶんの かんがえを はなそう。 ~ jibun no kangae o hanasō. ~ Ý kiến của con đáng được nói ra.
? Con có ý tưởng nào muốn kể cho cả nhà nghe không?
M Tell me one idea you have. ~ あなたの アイデアを ひとつ おしえて。 ~ anata no aidea o hitotsu oshiete. ~ Kể một ý tưởng của con đi.

# speak-different | speak | d
T I Think Differently ~ ちがう かんがえ ~ chigau kangae ~ Tớ nghĩ khác
@ school | kid:calm cat:happy pig:happy | book
L The group wants to copy answers for homework. ~ みんなが しゅくだいの こたえを うつそうと いっています。 ~ minna ga shukudai no kotae o utsusō to itte imasu. ~ Cả nhóm rủ nhau chép đáp án bài tập.
@ school | kid:sad | book
L Lan thinks it is wrong, but everyone agrees. ~ ランちゃんは よくないと おもいます。でも みんなは さんせいです。 ~ Ran-chan wa yokunai to omoimasu. demo minna wa sansei desu. ~ Lan thấy như vậy là sai, nhưng mọi người đều đồng ý.
C+ Say "Let's try it ourselves." ~ 「じぶんで やろうよ」と いう。 ~ "jibun de yarō yo" to iu. ~ Nói "Mình tự làm đi các bạn." >> Two friends agree. They learn more together. ~ ふたりが さんせいしました。いっしょに べんきょうしました。 ~ futari ga sansei shimashita. issho ni benkyō shimashita. ~ Hai bạn đồng ý. Cả nhóm cùng học, hiểu bài hơn.
C- Copy like everyone. ~ みんなと おなじように うつす。 ~ minna to onaji yō ni utsusu. ~ Chép theo mọi người. >> In the test, Lan does not understand the questions. ~ テストで ランちゃんは わかりませんでした。 ~ tesuto de Ran-chan wa wakarimasen deshita. ~ Đến bài kiểm tra, Lan không hiểu gì cả.
= I can disagree kindly. ~ やさしく ちがうと いえる。 ~ yasashiku chigau to ieru. ~ Con có thể nói khác ý một cách tử tế.
? Khi con nghĩ khác mọi người, con sẽ nói ra thế nào?
M When did you think differently? ~ みんなと ちがう かんがえを もった ことは？ ~ minna to chigau kangae o motta koto wa? ~ Có lần nào con nghĩ khác mọi người không?

# brave-sing | brave | a
T Little Frog Sings ~ かえるの うた ~ kaeru no uta ~ Ếch con dám hát
@ meadow | frog:sad | -
L Frog wants to sing, but he is scared. ~ かえるは うたいたい。でも こわい。 ~ kaeru wa utaitai. demo kowai. ~ Ếch muốn hát nhưng sợ.
@ meadow | frog:calm bunny:happy chick:happy | star
L His friends are waiting. ~ ともだちが まっています。 ~ tomodachi ga matte imasu. ~ Các bạn đang chờ.
C+ Take a big breath and sing. ~ しんこきゅうして うたう。 ~ shinkokyū shite utau. ~ Hít thật sâu rồi hát. >> Ribbit, ribbit! Everyone claps! ~ ケロケロ！みんな はくしゅ！ ~ kerokero! minna hakushu! ~ Ộp ộp! Mọi người vỗ tay!
C- Hide behind a leaf. ~ はっぱに かくれる。 ~ happa ni kakureru. ~ Trốn sau chiếc lá. >> The song is over. Frog wishes he tried. ~ うたは おわりました。かえるは ざんねん。 ~ uta wa owarimashita. kaeru wa zannen. ~ Bài hát kết thúc. Ếch tiếc vì đã không thử.
= I can try, even if I'm scared. ~ こわくても やってみる。 ~ kowakute mo yatte miru. ~ Dù sợ, con vẫn thử.
? Có việc gì con sợ nhưng vẫn muốn thử không?
M What makes you brave? ~ どうすると ゆうきが でる？ ~ dō suru to yūki ga deru? ~ Điều gì giúp con dũng cảm?

# brave-hand | brave | b
T Raise Your Hand ~ てを あげて ~ te o agete ~ Giơ tay lên nào
@ school | bunny:calm owl:calm | book
L Teacher asks, "Who knows the answer?" ~ せんせいが 「わかる ひと？」と ききました。 ~ sensei ga "wakaru hito?" to kikimashita. ~ Cô hỏi: "Ai biết câu trả lời?"
@ school | bunny:sad | book
L Bunny knows, but her heart beats fast. ~ うさぎは わかります。でも どきどき。 ~ usagi wa wakarimasu. demo dokidoki. ~ Thỏ biết, nhưng tim đập thình thịch.
C+ Raise her hand. ~ てを あげる。 ~ te o ageru. ~ Giơ tay. >> "Correct!" Bunny feels proud. ~ 「せいかい！」うさぎは うれしい。 ~ "seikai!" usagi wa ureshii. ~ "Đúng rồi!" Thỏ thấy thật tự hào.
C+ Try, even if she might be wrong. ~ まちがえても いってみる。 ~ machigaete mo itte miru. ~ Thử nói dù có thể sai. >> Teacher says, "Good try! Let's think together." ~ 「いいね！いっしょに かんがえよう」 ~ "ii ne! issho ni kangaeyō" ~ Cô khen: "Giỏi lắm! Mình cùng nghĩ nhé."
C- Look at the floor. ~ したを みる。 ~ shita o miru. ~ Cúi nhìn xuống sàn. >> Someone else answers. Bunny feels small. ~ ほかの こが こたえました。うさぎは しょんぼり。 ~ hoka no ko ga kotaemashita. usagi wa shonbori. ~ Bạn khác trả lời. Thỏ thấy buồn buồn.
= Mistakes help me learn. ~ まちがえても だいじょうぶ。 ~ machigaete mo daijōbu. ~ Sai cũng không sao, con học được thêm.
? Ở lớp con đã giơ tay phát biểu lần nào chưa? Con thấy thế nào?
M How do you feel when you answer in class? ~ じゅぎょうで こたえる とき どんな きもち？ ~ jugyō de kotaeru toki donna kimochi? ~ Khi trả lời trên lớp con cảm thấy thế nào?

# brave-hello | brave | c
T Hello, New Friend ~ はじめまして ~ hajimemashite ~ Xin chào bạn mới
@ park | pig:calm | ball
L A new pig comes to the park. ~ あたらしい ぶたが こうえんに きました。 ~ atarashii buta ga kōen ni kimashita. ~ Có một bạn Heo mới đến công viên.
@ park | pig:sad dog:happy cat:happy | ball
L Pig stands alone and watches. ~ ぶたは ひとりで みています。 ~ buta wa hitori de mite imasu. ~ Heo đứng một mình nhìn các bạn chơi.
C+ Walk over and say hello. ~ 「こんにちは。いっしょに あそぼう」と いう。 ~ "konnichiwa. issho ni asobō" to iu. ~ Lại gần và chào "Chơi cùng nhé!" >> Pig has three new friends today! ~ ぶたは あたらしい ともだちが さんにん できました！ ~ buta wa atarashii tomodachi ga sannin dekimashita! ~ Hôm nay Heo có thêm ba người bạn mới!
C- Wait until someone asks. ~ さそわれるまで まつ。 ~ sasowareru made matsu. ~ Chờ ai đó rủ mình. >> The sun goes down. Pig goes home alone. ~ ひが くれました。ぶたは ひとりで かえりました。 ~ hi ga kuremashita. buta wa hitori de kaerimashita. ~ Mặt trời lặn. Heo về nhà một mình.
= Saying hello opens doors. ~ あいさつから ともだちが できる。 ~ aisatsu kara tomodachi ga dekiru. ~ Lời chào mở ra tình bạn.
? Con sẽ làm quen với bạn mới như thế nào?
M How do you make a new friend? ~ どうやって ともだちを つくる？ ~ dō yatte tomodachi o tsukuru? ~ Con làm quen bạn mới thế nào?

# brave-stage | brave | d
T The Class Show ~ がくげいかい ~ gakugeikai ~ Buổi biểu diễn của lớp
@ school | kid:sad | star
L Minh will tell a story on stage tomorrow. ~ ミンくんは あした ぶたいで おはなしを します。 ~ Min-kun wa ashita butai de ohanashi o shimasu. ~ Ngày mai Minh sẽ kể chuyện trên sân khấu.
@ room | kid:sad dog:calm | book
L He is afraid he will forget the words. ~ ことばを わすれるのが しんぱいです。 ~ kotoba o wasureru no ga shinpai desu. ~ Minh sợ mình sẽ quên lời.
C+ Practice with his family every night. ~ まいばん かぞくと れんしゅうする。 ~ maiban kazoku to renshū suru. ~ Tập với cả nhà mỗi tối. >> He forgets one line, smiles, and keeps going. Big applause! ~ ひとつ わすれたけど、にっこり つづけました。だいはくしゅ！ ~ hitotsu wasureta kedo, nikkori tsuzukemashita. daihakushu! ~ Minh quên một câu, mỉm cười rồi kể tiếp. Cả hội trường vỗ tay!
C- Pretend to be sick. ~ びょうきの ふりを する。 ~ byōki no furi o suru. ~ Giả vờ ốm. >> He stays home and misses the fun show. ~ いえに いて、たのしい ショーを みのがしました。 ~ ie ni ite, tanoshii shō o minogashimashita. ~ Minh ở nhà và bỏ lỡ buổi diễn vui.
= Practice turns fear into courage. ~ れんしゅうすれば、こわさが ゆうきに かわる。 ~ renshū sureba, kowasa ga yūki ni kawaru. ~ Luyện tập biến nỗi sợ thành dũng cảm.
? Trước một việc quan trọng, con chuẩn bị thế nào?
M What will you practice to be brave? ~ ゆうきを だすために なにを れんしゅうする？ ~ yūki o dasu tame ni nani o renshū suru? ~ Con sẽ tập gì để dũng cảm hơn?
`;
