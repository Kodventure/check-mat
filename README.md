# Check Mat · Çarpım Kapışması

İki oyuncunun kendi telefonlarından aynı çarpım tablosu maçına katıldığı oyun.

**Oyun adresi:** https://checkmat.kodwork.tr

**Alternatif Sites yayını:** https://carpim-kapismasi-ikizler-261206.hcivelek.chatgpt.site

## Oynama

1. İlk telefonda **Maç oluştur** seçin; adınızı yazın.
2. İkinci telefonda **Maça katıl** seçin; 4 haneli kodu girin.
3. İlk oyuncu maçı başlatsın. Herkes kendi telefonundaki büyük **A / B / C** düğmeleriyle cevap versin.
4. İsterseniz TV tarayıcısında **TV ekranını aç** seçeneğine aynı kodu girin. İzleme ekranı oyuncu yeri kaplamaz.

Sunucunun ilk kabul ettiği geçerli cevap işlenir. Doğru cevap **+2**, yanlış cevap **−1** puandır. İnternet gecikmesi ulaşma sırasını etkileyebilir. Bir maçta en fazla iki oyuncu olur.

1–10 tabloları karışık sorulur. Her cevaptan sonra doğru işlem 4,5 saniye büyük ve yeşil gösterilir. Yanlış bilinen işlemler üç başka sorudan sonra yeniden sorulur; maç sonunda kalan tekrarlar da tamamlanır. Sol yarı 1. oyuncuya, sağ yarı 2. oyuncuya aittir: doğru cevap yeşil, yanlış cevap 45° çizgili kırmızı kaplama gösterir.

Maç odaları iki saat sonra kapanır. Aynı sekme yenilendiğinde oyuncu bağlantısı korunur. Sekmeyi kapatmak veya ana sayfaya dönmek oyuncu yerini başka bir kişiye devretmez; yeni bir maç açabilirsiniz.

## Mevcut CloudPanel kurulumu

- Alan adı: `checkmat.kodwork.tr`
- Site kullanıcısı: `kodwork-checkmat`
- Uygulama: `/home/kodwork-checkmat/apps/check-mat`
- Kalıcı veritabanı: `/home/kodwork-checkmat/data/check-mat/game.sqlite`
- Servis: `check-mat.service`
- Yerel uygulama portu: `127.0.0.1:3087`
- Nginx alan adı yapılandırması: `/etc/nginx/sites-enabled/checkmat.kodwork.tr.conf`

CloudPanel HTTPS ve alan adını yönetir; Nginx uygulamaya vekillik eder. Uygulama systemd ile site kullanıcısı altında çalışır ve sunucu açılınca başlar. Servis örneği: `deploy/check-mat.service`. Sunucuda güncelleme (root):

```sh
runuser -u kodwork-checkmat -- sh -c 'cd /home/kodwork-checkmat/apps/check-mat && git pull --ff-only && node scripts/build.mjs'
systemctl restart check-mat
curl http://127.0.0.1:3087/healthz
```

Sunucu veritabanı yedeği için uygulama kullanıcısının erişebildiği ayrı bir yedek diziniyle SQLite çevrim içi backup yöntemini kullanın. Çalışan veritabanının yalnız `.sqlite` dosyasını kopyalamak WAL içindeki güncel kayıtları atlayabilir.

## Sunucuya kurulum (Docker)

Sunucuda Docker Engine ve Compose eklentisi bulunmalıdır.

```sh
git clone https://github.com/Kodventure/check-mat.git
cd check-mat
cp .env.example .env
# .env içindeki PUBLIC_ORIGIN değerini gerçek HTTPS adresinizle değiştirin.
docker compose up -d --build
```

Uygulama varsayılan olarak `127.0.0.1:3000` üzerinde çalışır. Nginx, Caddy veya mevcut ters vekilinizle alan adınızı bu adrese yönlendirin ve HTTPS kullanın. Nginx örneği: `deploy/nginx.conf`.

`PUBLIC_ORIGIN`, telefonda açılan adresle aynı olmalıdır: örneğin `https://oyun.example.com`. Yanlışsa sunucu başka kaynaktan gelen yazma isteklerini reddeder.

```sh
curl http://127.0.0.1:3000/healthz
docker compose logs --tail=100 -f
```

Maç verileri `game-data` Docker volume'unda SQLite ile tutulur. Konteyner yeniden oluşturulunca veriler korunur. `docker compose down -v` veritabanını siler.

Güncelleme:

```sh
git pull --ff-only
docker compose up -d --build
```

Yeni veritabanı şemaları sunucu açılışında uygulanır. Önceden uygulanmış migration dosyalarını değiştirmeyin; yeni migration ekleyin.

## Docker olmadan

Node.js 24 önerilir; en az Node.js 22.13 gerekir. Çalışma zamanında harici npm paketi kullanılmaz.

```sh
npm run build
PUBLIC_ORIGIN=http://localhost:3000 npm start
```

Varsayılan veritabanı `data/game.sqlite` dosyasıdır. `DATABASE_PATH`, `PORT`, `HOST` ve `PUBLIC_ORIGIN` ortam değişkenleriyle yapılandırılır. Sürekli çalıştırmak için mevcut systemd/işlem yöneticinizi kullanın. Birden fazla bağımsız sunucunun aynı SQLite dosyasını ağ diski üzerinden paylaşması desteklenmez.

## Geliştirme ve test

```sh
npm ci
npm test
npm run build
node scripts/validate-artifact.mjs
npm start
```

Şema: `db/schema.ts`. Yeni migration: `npm run db:generate`.

Sunucu testleri eşzamanlı cevapları, iki oyuncu sınırını, puanlamayı, soru tekrarını, eski cevapların reddini ve maç süresini kontrol eder. GitHub Actions testleri, üretim derlemesini ve Docker imajını doğrular.

## Yapı

- `worker/client.html`: telefon ve TV arayüzü.
- `worker/game.js`: ortak oyun kuralları; revision kontrollü atomik kayıt.
- `worker/server.js`: API doğrulaması ve oyun uç noktaları.
- `server/index.mjs`: normal sunucuda Node.js + kalıcı SQLite adaptörü.
- `drizzle/`: sürümlü veritabanı şeması.
- `scripts/build.mjs`: bağımlılıksız Worker derlemesi.
- `.openai/hosting.json`: mevcut Sites yayınının D1 yapılandırması.

Aynı oyun kodu mevcut Sites sunucusunda D1 ile veya kendi sunucunuzda SQLite ile çalışır. İki dağıtımın maçları ve kodları birbirinden ayrıdır.
