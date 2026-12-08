/** Từ vựng mở rộng, phần 1 (giao tiếp, nhà cửa, nông trại, mua sắm, đường phố…). Định dạng: xem parse.ts. */
export const VOCAB_E = `
## greetings | a | #FFF1D6 | 👋 | Greetings ~ あいさつ ~ aisatsu ~ Chào hỏi
hello | 👋 | - | hello ~ こんにちは ~ konnichiwa ~ xin chào
goodbye | 🙋 | - | goodbye ~ さようなら ~ sayōnara ~ tạm biệt
bye-bye | 👋 | - | bye-bye ~ バイバイ ~ baibai ~ bai bai
good-morning | 🌅 | - | good morning ~ おはよう ~ ohayō ~ chào buổi sáng
good-night | 🌙 | yellow | good night ~ おやすみ ~ oyasumi ~ chúc ngủ ngon
thank-you | 🙏 | - | thank you ~ ありがとう ~ arigatō ~ cảm ơn
sorry | 🙇 | - | sorry ~ ごめんね ~ gomen ne ~ xin lỗi
please | 🤲 | - | please ~ おねがい ~ onegai ~ làm ơn
yes | 👍 | - | yes ~ はい ~ hai ~ vâng, có
no | 🙅 | - | no ~ いいえ ~ iie ~ không
excuse-me | 🙋 | - | excuse me ~ すみません ~ sumimasen ~ xin phép, xin lỗi
welcome | 🤗 | - | welcome ~ ようこそ ~ yōkoso ~ chào mừng
nice-to-meet | 🤝 | - | nice to meet you ~ はじめまして ~ hajimemashite ~ rất vui được gặp
see-you | 👀 | - | see you ~ またね ~ mata ne ~ hẹn gặp lại
im-home | 🏠 | - | I'm home ~ ただいま ~ tadaima ~ con về rồi
welcome-home | 🏡 | - | welcome home ~ おかえり ~ okaeri ~ về rồi à
lets-eat | 🍽️ | - | let's eat ~ いただきます ~ itadakimasu ~ mời cả nhà ăn cơm
thanks-meal | 😋 | - | thanks for the meal ~ ごちそうさま ~ gochisōsama ~ con ăn xong rồi ạ
congratulations | 🎉 | - | congratulations ~ おめでとう ~ omedetō ~ chúc mừng
youre-welcome | 😊 | - | you're welcome ~ どういたしまして ~ dō itashimashite ~ không có gì

## pronouns | b | #FFE1EA | 🧑‍🤝‍🧑 | People ~ ひと ~ hito ~ Mọi người
i | 🙋 | - | I ~ わたし ~ watashi ~ tôi, con
you | 🫵 | - | you ~ あなた ~ anata ~ bạn
he | 👦 | - | he ~ かれ ~ kare ~ anh ấy, cậu ấy
she | 👧 | - | she ~ かのじょ ~ kanojo ~ cô ấy, bạn ấy
we | 👨‍👩‍👧 | - | we ~ わたしたち ~ watashitachi ~ chúng mình
they | 👥 | - | they ~ かれら ~ karera ~ họ
boy | 👦 | - | boy ~ おとこのこ ~ otoko no ko ~ bé trai
girl | 👧 | - | girl ~ おんなのこ ~ onna no ko ~ bé gái
man | 👨 | - | man ~ おとこのひと ~ otoko no hito ~ người đàn ông
woman | 👩 | - | woman ~ おんなのひと ~ onna no hito ~ người phụ nữ
child | 🧒 | - | child ~ こども ~ kodomo ~ đứa trẻ
adult | 🧑 | - | adult ~ おとな ~ otona ~ người lớn
person | 🧍 | - | person ~ ひと ~ hito ~ người
everyone | 👨‍👩‍👧‍👦 | - | everyone ~ みんな ~ minna ~ mọi người
neighbor | 🏘️ | - | neighbor ~ となりの ひと ~ tonari no hito ~ hàng xóm
guest | 🛎️ | - | guest ~ おきゃくさん ~ okyakusan ~ khách
king | 🤴 | - | king ~ おうさま ~ ōsama ~ nhà vua
queen | 👸 | - | queen ~ じょおう ~ joō ~ nữ hoàng
prince | 🤴 | - | prince ~ おうじ ~ ōji ~ hoàng tử
princess | 👸 | pink | princess ~ おひめさま ~ ohimesama ~ công chúa
superhero | 🦸 | red | superhero ~ スーパーヒーロー ~ sūpā hīrō ~ siêu anh hùng
fairy | 🧚 | - | fairy ~ ようせい ~ yōsei ~ nàng tiên
wizard | 🧙 | purple | wizard ~ まほうつかい ~ mahōtsukai ~ phù thủy

## farm | b | #DFF3D8 | 🚜 | On the Farm ~ のうじょう ~ nōjō ~ Nông trại
farm | 🚜 | - | farm ~ のうじょう ~ nōjō ~ nông trại
barn | 🛖 | red | barn ~ なや ~ naya ~ chuồng trại
field | 🌾 | yellow | field ~ はたけ ~ hatake ~ cánh đồng
rice-field | 🌾 | green | rice field ~ たんぼ ~ tanbo ~ ruộng lúa
fence | 🚧 | - | fence ~ さく ~ saku ~ hàng rào
hay | 🌾 | yellow | hay ~ ほしくさ ~ hoshikusa ~ cỏ khô
water-buffalo | 🐃 | black | water buffalo ~ すいぎゅう ~ suigyū ~ con trâu
ox | 🐂 | brown | ox ~ おうし ~ ōshi ~ con bò đực
donkey | 🫏 | - | donkey ~ ロバ ~ roba ~ con lừa
goose | 🪿 | white | goose ~ がちょう ~ gachō ~ con ngỗng
hen | 🐔 | white | hen ~ めんどり ~ mendori ~ gà mái
lamb | 🐑 | white | lamb ~ こひつじ ~ kohitsuji ~ cừu non
piglet | 🐖 | pink | piglet ~ こぶた ~ kobuta ~ lợn con
seed | 🌱 | green | seed ~ たね ~ tane ~ hạt giống
grow | 🌿 | green | grow ~ そだてる ~ sodateru ~ trồng, nuôi
feed | 🥣 | - | feed ~ えさを あげる ~ esa o ageru ~ cho ăn
harvest | 🧺 | - | harvest ~ しゅうかく ~ shūkaku ~ thu hoạch
scarecrow | 🎃 | - | scarecrow ~ かかし ~ kakashi ~ bù nhìn
well | 🪣 | - | well ~ いど ~ ido ~ cái giếng
pond | 💧 | blue | pond ~ いけ ~ ike ~ cái ao

## rooms | b | #FFF1D6 | 🛋️ | Rooms and Furniture ~ へやと かぐ ~ heya to kagu ~ Phòng và đồ đạc
room | 🚪 | - | room ~ へや ~ heya ~ căn phòng
living-room | 🛋️ | - | living room ~ いま ~ ima ~ phòng khách
bedroom | 🛏️ | - | bedroom ~ しんしつ ~ shinshitsu ~ phòng ngủ
bathroom | 🛁 | white | bathroom ~ おふろば ~ ofuroba ~ phòng tắm
dining-room | 🍽️ | - | dining room ~ しょくどう ~ shokudō ~ phòng ăn
balcony | 🌇 | - | balcony ~ ベランダ ~ beranda ~ ban công
roof | 🏠 | red | roof ~ やね ~ yane ~ mái nhà
wall | 🧱 | red | wall ~ かべ ~ kabe ~ bức tường
floor | 🟫 | brown | floor ~ ゆか ~ yuka ~ sàn nhà
ceiling | ⬆️ | - | ceiling ~ てんじょう ~ tenjō ~ trần nhà
gate | ⛩️ | red | gate ~ もん ~ mon ~ cổng
elevator | 🛗 | - | elevator ~ エレベーター ~ erebētā ~ thang máy
closet | 🚪 | brown | closet ~ クローゼット ~ kurōzetto ~ tủ quần áo
shelf | 📚 | - | shelf ~ たな ~ tana ~ cái kệ
drawer | 🗄️ | - | drawer ~ ひきだし ~ hikidashi ~ ngăn kéo
blanket | 🛌 | - | blanket ~ もうふ ~ mōfu ~ cái chăn
curtain | 🪟 | - | curtain ~ カーテン ~ kāten ~ rèm cửa
carpet | 🟥 | red | carpet ~ じゅうたん ~ jūtan ~ tấm thảm
fan | 🌀 | - | fan ~ せんぷうき ~ senpūki ~ quạt điện
air-conditioner | ❄️ | white | air conditioner ~ エアコン ~ eakon ~ máy điều hòa
washing-machine | 🫧 | white | washing machine ~ せんたくき ~ sentakuki ~ máy giặt
vacuum | 🧹 | - | vacuum cleaner ~ そうじき ~ sōjiki ~ máy hút bụi
trash-can | 🗑️ | - | trash can ~ ごみばこ ~ gomibako ~ thùng rác
plant-pot | 🪴 | green | plant pot ~ うえきばち ~ uekibachi ~ chậu cây
calendar | 📅 | - | calendar ~ カレンダー ~ karendā ~ lịch
remote | 🎛️ | - | remote control ~ リモコン ~ rimokon ~ điều khiển

## cleaning | b | #DCEFFF | 🧹 | Cleaning ~ そうじ ~ sōji ~ Dọn dẹp
sweep | 🧹 | - | sweep ~ はく ~ haku ~ quét nhà
mop | 🧽 | - | mop ~ ふく ~ fuku ~ lau nhà
wash-dishes | 🍽️ | - | wash the dishes ~ さらを あらう ~ sara o arau ~ rửa bát
do-laundry | 👕 | - | do the laundry ~ せんたくする ~ sentaku suru ~ giặt quần áo
fold | 👚 | - | fold clothes ~ ふくを たたむ ~ fuku o tatamu ~ gấp quần áo
hang | 🧺 | - | hang up ~ ほす ~ hosu ~ phơi đồ
tidy | 📦 | - | tidy up ~ かたづける ~ katazukeru ~ thu dọn
throw-away | 🗑️ | - | throw away ~ すてる ~ suteru ~ vứt đi
make-bed | 🛏️ | - | make the bed ~ ベッドを ととのえる ~ beddo o totonoeru ~ dọn giường
water-plants | 🪴 | green | water the plants ~ みずを やる ~ mizu o yaru ~ tưới cây
sponge | 🧽 | yellow | sponge ~ スポンジ ~ suponji ~ miếng bọt biển
dust | 💨 | - | dust ~ ほこり ~ hokori ~ bụi
bubbles | 🫧 | white | bubbles ~ あわ ~ awa ~ bong bóng xà phòng
gloves | 🧤 | yellow | rubber gloves ~ ゴムてぶくろ ~ gomu tebukuro ~ găng tay cao su
towel | 🧺 | - | towel ~ タオル ~ taoru ~ khăn tắm
shampoo | 🧴 | - | shampoo ~ シャンプー ~ shanpū ~ dầu gội
toothpaste | 🪥 | white | toothpaste ~ はみがきこ ~ hamigakiko ~ kem đánh răng
comb | 💇 | - | comb ~ くし ~ kushi ~ cái lược
tissue | 🧻 | white | tissue ~ ティッシュ ~ tisshu ~ khăn giấy

## garden | c | #DFF3D8 | 🌻 | In the Garden ~ にわで ~ niwa de ~ Trong vườn
root | 🌱 | brown | root ~ ね ~ ne ~ rễ cây
stem | 🌿 | green | stem ~ くき ~ kuki ~ thân cây
branch | 🌳 | brown | branch ~ えだ ~ eda ~ cành cây
petal | 🌸 | pink | petal ~ はなびら ~ hanabira ~ cánh hoa
bud | 🌷 | - | bud ~ つぼみ ~ tsubomi ~ nụ hoa
soil | 🟫 | brown | soil ~ つち ~ tsuchi ~ đất
shovel | 🪏 | - | shovel ~ シャベル ~ shaberu ~ cái xẻng
watering-can | 🚿 | green | watering can ~ じょうろ ~ jōro ~ bình tưới
hose | 🚰 | green | hose ~ ホース ~ hōsu ~ vòi nước
bench | 🪑 | brown | bench ~ ベンチ ~ benchi ~ ghế dài
path | 🛤️ | - | path ~ こみち ~ komichi ~ lối đi
bush | 🌳 | green | bush ~ しげみ ~ shigemi ~ bụi cây
lotus | 🪷 | pink | lotus ~ はす ~ hasu ~ hoa sen
cherry-blossom | 🌸 | pink | cherry blossom ~ さくら ~ sakura ~ hoa anh đào
maple-leaf | 🍁 | red | maple leaf ~ もみじ ~ momiji ~ lá phong
fallen-leaves | 🍂 | orange | fallen leaves ~ おちば ~ ochiba ~ lá rụng
bamboo | 🎍 | green | bamboo ~ たけ ~ take ~ cây tre
palm-tree | 🌴 | green | palm tree ~ ヤシの き ~ yashi no ki ~ cây dừa
pine-tree | 🌲 | green | pine tree ~ まつ ~ matsu ~ cây thông
herb | 🌿 | green | herb ~ ハーブ ~ hābu ~ rau thơm

## shopping | c | #FFE9D6 | 🛍️ | Shopping ~ かいもの ~ kaimono ~ Mua sắm
shopping | 🛍️ | - | shopping ~ かいもの ~ kaimono ~ mua sắm
coin | 🪙 | yellow | coin ~ こうか ~ kōka ~ đồng xu
wallet | 👛 | - | wallet ~ さいふ ~ saifu ~ cái ví
price | 🏷️ | - | price ~ ねだん ~ nedan ~ giá tiền
cheap | 🪙 | - | cheap ~ やすい ~ yasui ~ rẻ
expensive | 💎 | blue | expensive ~ たかい ~ takai ~ đắt
pay | 💳 | - | pay ~ はらう ~ harau ~ trả tiền
change | 🪙 | - | change ~ おつり ~ otsuri ~ tiền thừa
receipt | 🧾 | white | receipt ~ レシート ~ reshīto ~ hóa đơn
cart | 🛒 | - | shopping cart ~ カート ~ kāto ~ xe đẩy hàng
shopping-bag | 🛍️ | - | shopping bag ~ かいものぶくろ ~ kaimonobukuro ~ túi mua hàng
cashier | 🧑‍💼 | - | cashier ~ レジ ~ reji ~ quầy thu ngân
sale | 🏷️ | red | sale ~ セール ~ sēru ~ giảm giá
open | 🟢 | green | open ~ えいぎょうちゅう ~ eigyōchū ~ đang mở cửa
closed | 🔴 | red | closed ~ へいてん ~ heiten ~ đóng cửa
bakery | 🥐 | - | bakery ~ パンや ~ pan'ya ~ tiệm bánh
toy-shop | 🧸 | - | toy shop ~ おもちゃや ~ omochaya ~ cửa hàng đồ chơi
bookshop | 📚 | - | bookshop ~ ほんや ~ hon'ya ~ hiệu sách
flower-shop | 💐 | pink | flower shop ~ はなや ~ hanaya ~ cửa hàng hoa
convenience-store | 🏪 | - | convenience store ~ コンビニ ~ konbini ~ cửa hàng tiện lợi
how-much | ❓ | - | how much ~ いくら ~ ikura ~ bao nhiêu tiền
gift-wrap | 🎁 | red | gift wrap ~ ラッピング ~ rappingu ~ gói quà

## road | c | #DCEFFF | 🚦 | On the Road ~ どうろ ~ dōro ~ Trên đường
street | 🛣️ | - | street ~ とおり ~ tōri ~ đường phố
crosswalk | 🚸 | - | crosswalk ~ おうだんほどう ~ ōdan hodō ~ vạch sang đường
sidewalk | 🚶 | - | sidewalk ~ ほどう ~ hodō ~ vỉa hè
corner | 🔄 | - | street corner ~ かど ~ kado ~ góc phố
red-light | 🔴 | red | red light ~ あかしんごう ~ akashingō ~ đèn đỏ
green-light | 🟢 | green | green light ~ あおしんごう ~ aoshingō ~ đèn xanh
stop | 🛑 | red | stop ~ とまれ ~ tomare ~ dừng lại
seatbelt | 🔗 | - | seat belt ~ シートベルト ~ shītoberuto ~ dây an toàn
helmet | ⛑️ | red | helmet ~ ヘルメット ~ herumetto ~ mũ bảo hiểm
wheel | 🛞 | black | wheel ~ タイヤ ~ taiya ~ bánh xe
engine | ⚙️ | - | engine ~ エンジン ~ enjin ~ động cơ
gas-station | ⛽ | red | gas station ~ ガソリンスタンド ~ gasorin sutando ~ cây xăng
parking | 🅿️ | blue | parking ~ ちゅうしゃじょう ~ chūshajō ~ bãi đỗ xe
traffic-jam | 🚗 | red | traffic jam ~ じゅうたい ~ jūtai ~ tắc đường
tunnel | 🚇 | - | tunnel ~ トンネル ~ tonneru ~ đường hầm
railway | 🛤️ | - | railway ~ せんろ ~ senro ~ đường ray
platform | 🚉 | - | platform ~ ホーム ~ hōmu ~ sân ga
passenger | 🧳 | - | passenger ~ じょうきゃく ~ jōkyaku ~ hành khách
driver-seat | 💺 | - | seat ~ ざせき ~ zaseki ~ chỗ ngồi
horn | 📯 | - | horn ~ クラクション ~ kurakushon ~ còi xe
speed | 💨 | - | speed ~ スピード ~ supīdo ~ tốc độ
sign | 🪧 | - | sign ~ ひょうしき ~ hyōshiki ~ biển báo
careful | ⚠️ | yellow | be careful ~ きを つけて ~ ki o tsukete ~ cẩn thận
cross | 🚸 | - | cross the road ~ わたる ~ wataru ~ sang đường

## playground | a | #DFF3D8 | 🎠 | Playground ~ こうえんの あそび ~ kōen no asobi ~ Sân chơi
slide | 🛝 | red | slide ~ すべりだい ~ suberidai ~ cầu trượt
swing | 🎠 | - | swing ~ ブランコ ~ buranko ~ xích đu
seesaw | ⚖️ | - | seesaw ~ シーソー ~ shīsō ~ bập bênh
sandbox | 🏖️ | yellow | sandbox ~ すなば ~ sunaba ~ hố cát
monkey-bars | 🧗 | - | monkey bars ~ うんてい ~ untei ~ xà đu
jungle-gym | 🧗 | - | jungle gym ~ ジャングルジム ~ janguru jimu ~ khung leo trèo
merry-go-round | 🎠 | - | merry-go-round ~ メリーゴーランド ~ merīgōrando ~ vòng quay ngựa gỗ
ferris-wheel | 🎡 | - | Ferris wheel ~ かんらんしゃ ~ kanransha ~ vòng đu quay
roller-coaster | 🎢 | - | roller coaster ~ ジェットコースター ~ jetto kōsutā ~ tàu lượn siêu tốc
hide-and-seek | 🙈 | - | hide-and-seek ~ かくれんぼ ~ kakurenbo ~ trốn tìm
tag | 🏃 | - | tag ~ おにごっこ ~ onigokko ~ đuổi bắt
turn | 🔄 | - | my turn ~ ぼくの ばん ~ boku no ban ~ đến lượt
line-up | 🚶 | - | line up ~ ならぶ ~ narabu ~ xếp hàng
bubbles | 🫧 | - | blowing bubbles ~ しゃぼんだま ~ shabondama ~ thổi bong bóng
sandcastle | 🏰 | yellow | sandcastle ~ すなの おしろ ~ suna no oshiro ~ lâu đài cát

## beach | b | #DCEFFF | 🏖️ | Beach Day ~ うみの ひ ~ umi no hi ~ Đi biển
wave | 🌊 | blue | wave ~ なみ ~ nami ~ con sóng
shell | 🐚 | white | shell ~ かい ~ kai ~ vỏ sò
swim-ring | 🛟 | red | swim ring ~ うきわ ~ ukiwa ~ phao bơi
beach-ball | 🏐 | - | beach ball ~ ビーチボール ~ bīchi bōru ~ bóng bãi biển
sunscreen | 🧴 | - | sunscreen ~ ひやけどめ ~ hiyakedome ~ kem chống nắng
sun-hat | 👒 | - | sun hat ~ むぎわらぼうし ~ mugiwarabōshi ~ mũ cói
goggles | 🥽 | - | goggles ~ ゴーグル ~ gōguru ~ kính bơi
lighthouse | 🗼 | red | lighthouse ~ とうだい ~ tōdai ~ ngọn hải đăng
seagull | 🐦 | white | seagull ~ かもめ ~ kamome ~ chim hải âu
dig | 🪏 | - | dig ~ ほる ~ horu ~ đào
float | 🛟 | - | float ~ うく ~ uku ~ nổi
sunset | 🌅 | orange | sunset ~ ゆうひ ~ yūhi ~ hoàng hôn
towel | 🧺 | - | beach towel ~ バスタオル ~ basutaoru ~ khăn tắm biển
coconut-tree | 🌴 | green | coconut tree ~ ヤシの き ~ yashi no ki ~ cây dừa
summer-vacation | 🏝️ | - | summer vacation ~ なつやすみ ~ natsuyasumi ~ nghỉ hè

## accessories | b | #EFE3FA | 🎀 | Accessories ~ こもの ~ komono ~ Phụ kiện
backpack | 🎒 | - | backpack ~ リュック ~ ryukku ~ ba lô
ribbon | 🎀 | pink | ribbon ~ リボン ~ ribon ~ ruy băng, nơ
necklace | 📿 | - | necklace ~ ネックレス ~ nekkuresu ~ vòng cổ
ring | 💍 | - | ring ~ ゆびわ ~ yubiwa ~ chiếc nhẫn
crown | 👑 | yellow | crown ~ おうかん ~ ōkan ~ vương miện
tie | 👔 | blue | tie ~ ネクタイ ~ nekutai ~ cà vạt
belt | 🥋 | black | belt ~ ベルト ~ beruto ~ thắt lưng
raincoat | 🧥 | yellow | raincoat ~ レインコート ~ reinkōto ~ áo mưa
rain-boots | 👢 | yellow | rain boots ~ ながぐつ ~ nagagutsu ~ ủng đi mưa
mittens | 🧤 | red | mittens ~ ミトン ~ miton ~ găng tay hở ngón
earmuffs | 🎧 | - | earmuffs ~ みみあて ~ mimiate ~ bịt tai giữ ấm
hairpin | 💇 | pink | hair clip ~ ヘアピン ~ heapin ~ kẹp tóc
handkerchief | 🧣 | - | handkerchief ~ ハンカチ ~ hankachi ~ khăn tay
slippers | 🩴 | - | slippers ~ スリッパ ~ surippa ~ dép đi trong nhà
sneakers | 👟 | white | sneakers ~ スニーカー ~ sunīkā ~ giày thể thao
lipstick | 💄 | red | lipstick ~ くちべに ~ kuchibeni ~ son môi
purse | 👛 | pink | purse ~ がまぐち ~ gamaguchi ~ ví nhỏ
name-tag | 📛 | - | name tag ~ なふだ ~ nafuda ~ bảng tên
`;
