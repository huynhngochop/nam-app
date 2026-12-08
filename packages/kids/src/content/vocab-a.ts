/** Từ vựng lứa Mầm (2–3 tuổi): đồ vật, con vật, người quen thuộc nhất. Định dạng: xem parse.ts. */
export const VOCAB_A = `
## fruits | a | #FFE1DA | 🍎 | Fruits ~ くだもの ~ kudamono ~ Trái cây
apple | 🍎 | red | apple ~ りんご ~ ringo ~ quả táo
green-apple | 🍏 | green | green apple ~ あおりんご ~ aoringo ~ táo xanh
banana | 🍌 | yellow | banana ~ バナナ ~ banana ~ quả chuối
orange | 🍊 | orange | orange ~ オレンジ ~ orenji ~ quả cam
grapes | 🍇 | purple | grapes ~ ぶどう ~ budō ~ quả nho
strawberry | 🍓 | red | strawberry ~ いちご ~ ichigo ~ quả dâu tây
watermelon | 🍉 | green | watermelon ~ すいか ~ suika ~ dưa hấu
peach | 🍑 | pink | peach ~ もも ~ momo ~ quả đào
lemon | 🍋 | yellow | lemon ~ レモン ~ remon ~ chanh vàng
pear | 🍐 | green | pear ~ なし ~ nashi ~ quả lê
cherries | 🍒 | red | cherries ~ さくらんぼ ~ sakuranbo ~ quả anh đào
pineapple | 🍍 | yellow | pineapple ~ パイナップル ~ painappuru ~ quả dứa
mango | 🥭 | orange | mango ~ マンゴー ~ mangō ~ quả xoài
melon | 🍈 | green | melon ~ メロン ~ meron ~ dưa lưới
kiwi | 🥝 | green | kiwi ~ キウイ ~ kiui ~ quả kiwi
coconut | 🥥 | brown | coconut ~ ココナッツ ~ kokonattsu ~ quả dừa
blueberries | 🫐 | blue | blueberries ~ ブルーベリー ~ burūberī ~ quả việt quất
avocado | 🥑 | green | avocado ~ アボカド ~ abokado ~ quả bơ

## animals | a | #DFF3D8 | 🐶 | Animals ~ どうぶつ ~ dōbutsu ~ Con vật
dog | 🐶 | - | dog ~ いぬ ~ inu ~ con chó
cat | 🐱 | - | cat ~ ねこ ~ neko ~ con mèo
rabbit | 🐰 | white | rabbit ~ うさぎ ~ usagi ~ con thỏ
bear | 🐻 | brown | bear ~ くま ~ kuma ~ con gấu
mouse | 🐭 | - | mouse ~ ねずみ ~ nezumi ~ con chuột
pig | 🐷 | pink | pig ~ ぶた ~ buta ~ con lợn
cow | 🐮 | - | cow ~ うし ~ ushi ~ con bò
horse | 🐴 | brown | horse ~ うま ~ uma ~ con ngựa
sheep | 🐑 | white | sheep ~ ひつじ ~ hitsuji ~ con cừu
goat | 🐐 | white | goat ~ やぎ ~ yagi ~ con dê
chicken | 🐔 | white | chicken ~ にわとり ~ niwatori ~ con gà
chick | 🐤 | yellow | chick ~ ひよこ ~ hiyoko ~ gà con
duck | 🦆 | - | duck ~ あひる ~ ahiru ~ con vịt
frog | 🐸 | green | frog ~ かえる ~ kaeru ~ con ếch
fish | 🐟 | blue | fish ~ さかな ~ sakana ~ con cá
bird | 🐦 | blue | bird ~ とり ~ tori ~ con chim
monkey | 🐵 | brown | monkey ~ さる ~ saru ~ con khỉ
elephant | 🐘 | - | elephant ~ ぞう ~ zō ~ con voi
lion | 🦁 | orange | lion ~ ライオン ~ raion ~ con sư tử
tiger | 🐯 | orange | tiger ~ とら ~ tora ~ con hổ
turtle | 🐢 | green | turtle ~ かめ ~ kame ~ con rùa
snake | 🐍 | green | snake ~ へび ~ hebi ~ con rắn

## colors | a | #E3E8FF | 🎨 | Colors ~ いろ ~ iro ~ Màu sắc
red | 🔴 | red | red ~ あか ~ aka ~ màu đỏ
blue | 🔵 | blue | blue ~ あお ~ ao ~ màu xanh dương
yellow | 🟡 | yellow | yellow ~ きいろ ~ kiiro ~ màu vàng
green | 🟢 | green | green ~ みどり ~ midori ~ màu xanh lá
orange | 🟠 | orange | orange ~ オレンジ ~ orenji ~ màu cam
purple | 🟣 | purple | purple ~ むらさき ~ murasaki ~ màu tím
pink | 🌸 | pink | pink ~ ピンク ~ pinku ~ màu hồng
white | ⚪ | white | white ~ しろ ~ shiro ~ màu trắng
black | ⚫ | black | black ~ くろ ~ kuro ~ màu đen
brown | 🟤 | brown | brown ~ ちゃいろ ~ chairo ~ màu nâu
gray | 🌫️ | - | gray ~ はいいろ ~ haiiro ~ màu xám
gold | 🥇 | - | gold ~ きんいろ ~ kin'iro ~ màu vàng kim
silver | 🥈 | - | silver ~ ぎんいろ ~ gin'iro ~ màu bạc
rainbow | 🌈 | - | rainbow colors ~ にじいろ ~ nijiiro ~ màu cầu vồng

## family | a | #FFF1D6 | 🏠 | Family ~ かぞく ~ kazoku ~ Gia đình
mom | 👩 | - | mom ~ おかあさん ~ okāsan ~ mẹ
dad | 👨 | - | dad ~ おとうさん ~ otōsan ~ bố
baby | 👶 | - | baby ~ あかちゃん ~ akachan ~ em bé
grandma | 👵 | - | grandma ~ おばあちゃん ~ obāchan ~ bà
grandpa | 👴 | - | grandpa ~ おじいちゃん ~ ojiichan ~ ông
brother | 👦 | - | big brother ~ おにいちゃん ~ oniichan ~ anh trai
sister | 👧 | - | big sister ~ おねえちゃん ~ onēchan ~ chị gái
little-brother | 🧒 | - | little brother ~ おとうと ~ otōto ~ em trai
little-sister | 👧 | - | little sister ~ いもうと ~ imōto ~ em gái
family | 👪 | - | family ~ かぞく ~ kazoku ~ gia đình
parents | 👫 | - | parents ~ りょうしん ~ ryōshin ~ bố mẹ
aunt | 👩 | - | aunt ~ おばさん ~ obasan ~ cô, dì
uncle | 👨 | - | uncle ~ おじさん ~ ojisan ~ chú, bác
cousin | 🧒 | - | cousin ~ いとこ ~ itoko ~ anh chị em họ
me | 🙋 | - | me ~ わたし ~ watashi ~ con, mình
friend | 🧑 | - | friend ~ ともだち ~ tomodachi ~ bạn
pet | 🐕 | - | pet ~ ペット ~ petto ~ thú cưng

## body | a | #FFE1EA | 👀 | My Body ~ からだ ~ karada ~ Cơ thể
head | 🧑 | - | head ~ あたま ~ atama ~ cái đầu
face | 😊 | - | face ~ かお ~ kao ~ khuôn mặt
eyes | 👀 | - | eyes ~ め ~ me ~ đôi mắt
ears | 👂 | - | ears ~ みみ ~ mimi ~ đôi tai
nose | 👃 | - | nose ~ はな ~ hana ~ cái mũi
mouth | 👄 | red | mouth ~ くち ~ kuchi ~ cái miệng
teeth | 🦷 | white | teeth ~ は ~ ha ~ răng
tongue | 👅 | red | tongue ~ した ~ shita ~ cái lưỡi
hair | 💇 | - | hair ~ かみ ~ kami ~ tóc
neck | 🦒 | - | neck ~ くび ~ kubi ~ cái cổ
hand | ✋ | - | hand ~ て ~ te ~ bàn tay
fingers | 🖐️ | - | fingers ~ ゆび ~ yubi ~ ngón tay
arm | 💪 | - | arm ~ うで ~ ude ~ cánh tay
leg | 🦵 | - | leg ~ あし ~ ashi ~ cái chân
foot | 🦶 | - | foot ~ あしの うら ~ ashi no ura ~ bàn chân
toes | 🦶 | - | toes ~ あしの ゆび ~ ashi no yubi ~ ngón chân
heart | ❤️ | red | heart ~ しんぞう ~ shinzō ~ trái tim
bones | 🦴 | white | bones ~ ほね ~ hone ~ xương
brain | 🧠 | pink | brain ~ のう ~ nō ~ bộ não

## toys | a | #EFE3FA | 🧸 | Toys ~ おもちゃ ~ omocha ~ Đồ chơi
ball | ⚽ | white | ball ~ ボール ~ bōru ~ quả bóng
teddy | 🧸 | brown | teddy bear ~ くまの ぬいぐるみ ~ kuma no nuigurumi ~ gấu bông
toy-car | 🚗 | red | toy car ~ ミニカー ~ minikā ~ ô tô đồ chơi
kite | 🪁 | - | kite ~ たこ ~ tako ~ con diều
balloon | 🎈 | red | balloon ~ ふうせん ~ fūsen ~ bóng bay
blocks | 🧱 | red | blocks ~ つみき ~ tsumiki ~ đồ xếp hình
robot | 🤖 | - | robot ~ ロボット ~ robotto ~ người máy
drum | 🥁 | - | drum ~ たいこ ~ taiko ~ cái trống
doll | 🪆 | - | doll ~ にんぎょう ~ ningyō ~ búp bê
puzzle | 🧩 | - | puzzle ~ パズル ~ pazuru ~ trò ghép hình
yo-yo | 🪀 | - | yo-yo ~ ヨーヨー ~ yōyō ~ con yo-yo
dice | 🎲 | white | dice ~ サイコロ ~ saikoro ~ xúc xắc
crayons | 🖍️ | - | crayons ~ クレヨン ~ kureyon ~ bút sáp màu
game | 🎮 | - | video game ~ ゲーム ~ gēmu ~ trò chơi điện tử
cards | 🃏 | - | cards ~ トランプ ~ toranpu ~ bộ bài
paints | 🎨 | - | paints ~ えのぐ ~ enogu ~ màu vẽ

## food | a | #FFE9D6 | 🍚 | Food ~ たべもの ~ tabemono ~ Đồ ăn
rice | 🍚 | white | rice ~ ごはん ~ gohan ~ cơm
bread | 🍞 | brown | bread ~ パン ~ pan ~ bánh mì
egg | 🥚 | white | egg ~ たまご ~ tamago ~ quả trứng
milk | 🥛 | white | milk ~ ぎゅうにゅう ~ gyūnyū ~ sữa
water | 💧 | blue | water ~ みず ~ mizu ~ nước
cake | 🍰 | pink | cake ~ ケーキ ~ kēki ~ bánh ngọt
noodles | 🍜 | - | noodles ~ めん ~ men ~ mì
icecream | 🍦 | white | ice cream ~ アイス ~ aisu ~ kem
cookie | 🍪 | brown | cookie ~ クッキー ~ kukkī ~ bánh quy
candy | 🍬 | - | candy ~ あめ ~ ame ~ kẹo
chocolate | 🍫 | brown | chocolate ~ チョコレート ~ chokorēto ~ sô-cô-la
cheese | 🧀 | yellow | cheese ~ チーズ ~ chīzu ~ phô mai
soup | 🍲 | - | soup ~ スープ ~ sūpu ~ món súp
sandwich | 🥪 | - | sandwich ~ サンドイッチ ~ sandoitchi ~ bánh kẹp
pizza | 🍕 | - | pizza ~ ピザ ~ piza ~ bánh pizza
hamburger | 🍔 | - | hamburger ~ ハンバーガー ~ hanbāgā ~ bánh hamburger
fries | 🍟 | yellow | French fries ~ フライドポテト ~ furaido poteto ~ khoai tây chiên
meat | 🍖 | - | meat ~ にく ~ niku ~ thịt
chicken | 🍗 | - | chicken ~ とりにく ~ toriniku ~ thịt gà
hotdog | 🌭 | - | hot dog ~ ホットドッグ ~ hotto doggu ~ bánh mì xúc xích
honey | 🍯 | yellow | honey ~ はちみつ ~ hachimitsu ~ mật ong
juice | 🧃 | - | juice ~ ジュース ~ jūsu ~ nước ép
sushi | 🍣 | - | sushi ~ すし ~ sushi ~ sushi
onigiri | 🍙 | white | rice ball ~ おにぎり ~ onigiri ~ cơm nắm
pancake | 🥞 | - | pancake ~ パンケーキ ~ pankēki ~ bánh kếp
popcorn | 🍿 | white | popcorn ~ ポップコーン ~ poppukōn ~ bỏng ngô
salad | 🥗 | green | salad ~ サラダ ~ sarada ~ rau trộn
spaghetti | 🍝 | - | spaghetti ~ スパゲッティ ~ supagetti ~ mì Ý
butter | 🧈 | yellow | butter ~ バター ~ batā ~ bơ
donut | 🍩 | - | donut ~ ドーナツ ~ dōnatsu ~ bánh vòng

## vehicles | a | #DCEFFF | 🚗 | Vehicles ~ のりもの ~ norimono ~ Xe cộ
car | 🚗 | red | car ~ くるま ~ kuruma ~ ô tô
bus | 🚌 | yellow | bus ~ バス ~ basu ~ xe buýt
train | 🚆 | - | train ~ でんしゃ ~ densha ~ tàu hỏa
plane | ✈️ | white | airplane ~ ひこうき ~ hikōki ~ máy bay
boat | ⛵ | white | boat ~ ボート ~ bōto ~ con thuyền
ship | 🚢 | - | ship ~ ふね ~ fune ~ tàu thủy
bike | 🚲 | - | bike ~ じてんしゃ ~ jitensha ~ xe đạp
motorbike | 🛵 | - | motorbike ~ バイク ~ baiku ~ xe máy
truck | 🚚 | - | truck ~ トラック ~ torakku ~ xe tải
taxi | 🚕 | yellow | taxi ~ タクシー ~ takushī ~ xe taxi
fire-engine | 🚒 | red | fire engine ~ しょうぼうしゃ ~ shōbōsha ~ xe cứu hỏa
ambulance | 🚑 | white | ambulance ~ きゅうきゅうしゃ ~ kyūkyūsha ~ xe cứu thương
police-car | 🚓 | - | police car ~ パトカー ~ patokā ~ xe cảnh sát
helicopter | 🚁 | - | helicopter ~ ヘリコプター ~ herikoputā ~ trực thăng
rocket | 🚀 | - | rocket ~ ロケット ~ roketto ~ tên lửa
tractor | 🚜 | - | tractor ~ トラクター ~ torakutā ~ máy cày
scooter | 🛴 | - | scooter ~ キックボード ~ kikkubōdo ~ xe trượt scooter
subway | 🚇 | - | subway ~ ちかてつ ~ chikatetsu ~ tàu điện ngầm
bullet-train | 🚄 | white | bullet train ~ しんかんせん ~ shinkansen ~ tàu cao tốc

## numbers | a | #FFF1D6 | 🔢 | Numbers ~ かず ~ kazu ~ Con số
zero | 0️⃣ | - | zero ~ ゼロ ~ zero ~ số không
one | 1️⃣ | - | one ~ いち ~ ichi ~ một
two | 2️⃣ | - | two ~ に ~ ni ~ hai
three | 3️⃣ | - | three ~ さん ~ san ~ ba
four | 4️⃣ | - | four ~ よん ~ yon ~ bốn
five | 5️⃣ | - | five ~ ご ~ go ~ năm
six | 6️⃣ | - | six ~ ろく ~ roku ~ sáu
seven | 7️⃣ | - | seven ~ なな ~ nana ~ bảy
eight | 8️⃣ | - | eight ~ はち ~ hachi ~ tám
nine | 9️⃣ | - | nine ~ きゅう ~ kyū ~ chín
ten | 🔟 | - | ten ~ じゅう ~ jū ~ mười

## shapes | a | #E3E8FF | 🔷 | Shapes ~ かたち ~ katachi ~ Hình khối
circle | ⭕ | red | circle ~ まる ~ maru ~ hình tròn
square | 🟥 | red | square ~ しかく ~ shikaku ~ hình vuông
triangle | 🔺 | red | triangle ~ さんかく ~ sankaku ~ hình tam giác
rectangle | 🟦 | blue | rectangle ~ ちょうほうけい ~ chōhōkei ~ hình chữ nhật
star | ⭐ | yellow | star ~ ほし ~ hoshi ~ ngôi sao
heart | ❤️ | red | heart ~ ハート ~ hāto ~ trái tim
diamond | 🔷 | blue | diamond ~ ひしがた ~ hishigata ~ hình thoi
oval | 🥚 | white | oval ~ だえん ~ daen ~ hình bầu dục
crescent | 🌙 | yellow | crescent ~ みかづき ~ mikazuki ~ hình lưỡi liềm
cross | ❌ | red | cross ~ ばつ ~ batsu ~ dấu nhân
arrow | ➡️ | - | arrow ~ やじるし ~ yajirushi ~ mũi tên
line | ➖ | - | line ~ せん ~ sen ~ đường thẳng
cube | 🧊 | - | cube ~ りっぽうたい ~ rippōtai ~ hình lập phương
sphere | 🌐 | - | sphere ~ きゅう ~ kyū ~ hình cầu

## clothes | a | #FFE1EA | 👕 | Clothes ~ ふく ~ fuku ~ Quần áo
shirt | 👔 | - | shirt ~ シャツ ~ shatsu ~ áo sơ mi
t-shirt | 👕 | blue | T-shirt ~ Tシャツ ~ tīshatsu ~ áo phông
pants | 👖 | blue | pants ~ ズボン ~ zubon ~ quần dài
shorts | 🩳 | - | shorts ~ はんズボン ~ hanzubon ~ quần đùi
dress | 👗 | - | dress ~ ワンピース ~ wanpīsu ~ váy liền
skirt | 👗 | - | skirt ~ スカート ~ sukāto ~ chân váy
coat | 🧥 | - | coat ~ コート ~ kōto ~ áo khoác
hat | 👒 | - | hat ~ ぼうし ~ bōshi ~ cái mũ
cap | 🧢 | blue | cap ~ キャップ ~ kyappu ~ mũ lưỡi trai
shoes | 👟 | - | shoes ~ くつ ~ kutsu ~ đôi giày
socks | 🧦 | - | socks ~ くつした ~ kutsushita ~ đôi tất
boots | 👢 | - | boots ~ ブーツ ~ būtsu ~ đôi ủng
sandals | 🩴 | - | sandals ~ サンダル ~ sandaru ~ dép xăng-đan
scarf | 🧣 | red | scarf ~ マフラー ~ mafurā ~ khăn quàng cổ
gloves | 🧤 | - | gloves ~ てぶくろ ~ tebukuro ~ găng tay
glasses | 👓 | - | glasses ~ めがね ~ megane ~ kính mắt
sunglasses | 🕶️ | black | sunglasses ~ サングラス ~ sangurasu ~ kính râm
pajamas | 🛌 | - | pajamas ~ パジャマ ~ pajama ~ đồ ngủ
bag | 👜 | - | bag ~ かばん ~ kaban ~ cái túi
umbrella | ☂️ | - | umbrella ~ かさ ~ kasa ~ cái ô
swimsuit | 🩱 | - | swimsuit ~ みずぎ ~ mizugi ~ đồ bơi
uniform | 🎽 | - | uniform ~ せいふく ~ seifuku ~ đồng phục
watch | ⌚ | - | watch ~ うでどけい ~ udedokei ~ đồng hồ đeo tay
button | 🔘 | - | button ~ ボタン ~ botan ~ cúc áo

## home | a | #FFF1D6 | 🏡 | My Home ~ わたしの いえ ~ watashi no ie ~ Ngôi nhà của con
house | 🏠 | - | house ~ いえ ~ ie ~ ngôi nhà
door | 🚪 | brown | door ~ ドア ~ doa ~ cửa ra vào
window | 🪟 | - | window ~ まど ~ mado ~ cửa sổ
bed | 🛏️ | - | bed ~ ベッド ~ beddo ~ cái giường
pillow | 🛏️ | white | pillow ~ まくら ~ makura ~ cái gối
chair | 🪑 | brown | chair ~ いす ~ isu ~ cái ghế
table | 🍽️ | - | table ~ テーブル ~ tēburu ~ cái bàn
sofa | 🛋️ | - | sofa ~ ソファ ~ sofa ~ ghế sô-pha
lamp | 💡 | yellow | light ~ でんき ~ denki ~ cái đèn
tv | 📺 | - | TV ~ テレビ ~ terebi ~ ti vi
phone | 📱 | - | phone ~ でんわ ~ denwa ~ điện thoại
clock | ⏰ | red | clock ~ とけい ~ tokei ~ đồng hồ
key | 🔑 | yellow | key ~ かぎ ~ kagi ~ chìa khóa
bath | 🛁 | white | bathtub ~ おふろ ~ ofuro ~ bồn tắm
toilet | 🚽 | white | toilet ~ トイレ ~ toire ~ nhà vệ sinh
shower | 🚿 | - | shower ~ シャワー ~ shawā ~ vòi sen
soap | 🧼 | - | soap ~ せっけん ~ sekken ~ xà phòng
toothbrush | 🪥 | - | toothbrush ~ はブラシ ~ haburashi ~ bàn chải đánh răng
mirror | 🪞 | - | mirror ~ かがみ ~ kagami ~ cái gương
kitchen | 🍳 | - | kitchen ~ だいどころ ~ daidokoro ~ nhà bếp
garden | 🏡 | green | garden ~ にわ ~ niwa ~ khu vườn
stairs | 🪜 | - | stairs ~ かいだん ~ kaidan ~ cầu thang
box | 📦 | brown | box ~ はこ ~ hako ~ cái hộp
basket | 🧺 | - | basket ~ かご ~ kago ~ cái giỏ
broom | 🧹 | - | broom ~ ほうき ~ hōki ~ cái chổi
bucket | 🪣 | - | bucket ~ バケツ ~ baketsu ~ cái xô
candle | 🕯️ | white | candle ~ ろうそく ~ rōsoku ~ cây nến
picture | 🖼️ | - | picture ~ え ~ e ~ bức tranh
fridge | 🧊 | white | fridge ~ れいぞうこ ~ reizōko ~ tủ lạnh
`;
