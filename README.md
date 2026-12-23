**Türkçe** · [English](README.en.md)

# Gol Arenası

![Gol Arenası](assets/img/cover.webp)

Işıklar altında hızlı kafes futbolu. Saha camla çevrili, top duvarlardan seker ve oyun hiç durmaz. Her takımda bir kaleci ve 2 ile 4 arası oyuncu var.

## Maç türleri

- **Maç:** Süre bitince önde olan kazanır. Beraberlikte altın gol oynanır, 45 saniye gol olmazsa kaleciler sahadan çıkar.
- **Çılgın:** Sahaya güçler düşer: roket şut, buz, dev kale, turbo ve mıknatıs.
- **3 gol:** Süre yok. Üç gole ilk ulaşan kazanır.
- **Kupa:** Çeyrek final, yarı final, final ve kupadan sonra açılan efsane maçı.

## Nasıl oynanır

- **Klavye ve fare:** WASD ya da oklarla koş. Boşluk ya da sol tıkı basılı tut, bırakınca şut çek. E ya da sağ tık pas, Shift depar, Q çalım, F kayma, C kamera.
- **Oyun kolu:** Sol çubukla koş, A şut, B pas, X kayma, RT depar, LB çalım.
- **Dokunmatik:** Solda sürükleyerek koş, sağdaki düğmelerle şut, pas, depar ve çalım.

Top sende değilken pas düğmesi pas isteme olur. Dokunmatikte çalım düğmesinin yerine kayma düğmesi gelir. Tuşlar maçta kullandığın aygıta göre ekranda yazar, klavye ve oyun kolu atamalarını Ayarlar'dan değiştirebilirsin.

- **Tam vuruş:** Şutu güç çubuğunun yeşil bölümünde bırak.
- **Boşluğa pas:** Depara basılıyken pas ver.
- **Vole ve rövaşata:** Havadaki topa durdurmadan vur.
- **Takım ateşi:** Pas, top kapma, kurtarış ve çalım çubuğu doldurur, dolunca sıradaki sert şut alev alır.
- **Sevinç:** Golden sonra şut, pas, depar ya da çalım düğmesine bas.

## Kimlerle

- Botlarla tek başına, üç zorlukta.
- Aynı cihazda 4 kişiye kadar, aynı takımda ya da karşı karşıya. Klavyeyi iki kişi paylaşabilir (ikinci oyuncu ok tuşları ile J, K, L, I, O), diğerleri oyun kolu kullanır.
- Çevrimiçi odalarda 8 kişiye kadar. Maç sürerken de katılabilirsin, boş yerleri botlar doldurur.

## Geliştiriciler için

Derleme gerekmez, statik dosyalardır. game.cayadev.com'da SDK sitenin kendisinden gelir. SDK yoksa oyun yalnız çevrimdışı açılır.

Yerelde çalıştırmak için klasörü bir yerel sunucuyla aç: `npx serve .`

Testler (Node 20+): `npm test`. `GAMECAYADEV_PATH` ortam değişkeni site deposunu gösterirse `cayagame.json` sitenin denetleyicisinden de geçer.

| Dosya | İş |
|---|---|
| `js/data.js` | Formalar, kupa takımları, güç renkleri |
| `js/sim.js` | Kurallar, top, oyuncular, kaleci, botlar, anlık görüntü |
| `js/arena.js` | Saha, kafes, kaleler, tribün, ışıklar |
| `js/star.js` | Yıldız oyuncular: Tizemi ve Kovaru, forma, hareket, yüz ifadesi |
| `js/view.js` | Oyuncular, top, kameralar, gol tekrarı, etkiler |
| `js/game.js` | Seçenekler, gösterge, kupa, istatistik, başarımlar |
| `js/kit/` | Ortak altyapı: menü, ağ, giriş, ses, 3D sahne |

Menüden seçilebilen iki yıldız oyuncu var: [Tizemi](https://github.com/CaYatur/Tizemi) ve [Kovaru](https://github.com/CaYatur/Kovaru). Güçleri öbür oyuncularla aynıdır, modelleri yalnız seçilince iner.

Görseller ve sesler kodla üretilir. Kullanılanlar: [three.js](https://threejs.org) (MIT), [Geist](https://vercel.com/font) (SIL OFL 1.1).

## Lisans

Kod MIT, ayrıntı için `LICENSE` dosyasına bak. Tizemi ve Kovaru karakterleri (`assets/star`) © Çağan Turgut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.tr).
