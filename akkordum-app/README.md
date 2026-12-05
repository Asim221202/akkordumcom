# Akkordum.com — Azərbaycan Mahnı Akorları və Tab Platforması

**Akkordum.com** Azərbaycan musiqisi üçün interaktiv gitara akorları, mahnı sözləri, ton dəyişdirmə (transpoze), avtomatik sürüşdürmə (auto-scroll) və mahnı əlavə etmə / sifariş göndərmə platformasıdır. Next.js 15 (App Router), React 19, Tailwind CSS 4 və Firebase (Firestore & Authentication) əsasında qurulmuşdur.

---

## ✨ Əsas Xüsusiyyətlər

- **Ağıllı Axtarış (Fuzzy & Diacritic-Insensitive)**: Azərbaycan hərfləri (`ə-e`, `ş-s`, `ç-c`, `ğ-g`, `ö-o`, `ü-u`, `ı-i`), hərf səhvləri və qarışıq söz sırası ilə sürətli mahnı və ifaçı axtarışı.
- **İnteraktiv Akor Oxuyucu**:
  - Real-vaxt ton dəyişdirmə (**Transpoze** `-6` / `+6` yarımton) və **Kapo** hesablayıcısı.
  - Səhnə və məşq üçün **Avtomatik Sürüşdürmə (Auto-scroll)** və şrift ölçüsü tənzimləyicisi.
  - İnteraktiv gitara akor diaqramları.
- **Avtomatik Mahnı Sözləri və Metadata Axtarışı**:
  - Mahnı əlavə edərkən iTunes və LRCLIB API vasitəsilə mahnının adı, ifaçısı, albomu, üz qabığı və mahnı sözlərinin (`[İntro]`, `[Bənd]`, `[Nəqərat]` struktur etiketləri ilə) avtomatik tapılması.
- **İstifadəçi Hesabı və Moderasiya Sistemi**:
  - **Google ilə Daxil Ol** və E-poçt/Şifrə ilə qeydiyyat (Firebase Auth).
  - **Sürətli İstək Göndər**: Axtarışda tapılmayan mahnıları bir kliklə adminlərə sifariş kimi göndərmə.
  - **Tam Mahnı Əlavə Et**: İstifadəçilərin hazırladığı akorlu mahnıların admin təsdiqinə göndərilməsi.
  - **Admin Paneli**:
    - **Mahnı İstəkləri (İstəklər)**: İstifadəçi sifarişlərini görmək və **"Gör və Mahnını Əlavə Et"** düyməsi ilə birbaşa redaktora yükləyib dərc etmək.
    - **Təsdiq Gözləyən Hazır Mahnılar**: İstifadəçilərin göndərdiyi mahnıları redaktə və təsdiq etmək.

---

## 🛠️ Texnoloji Stek

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Stil & Animasiya**: Tailwind CSS v4, Motion (`motion/react`), Lucide Icons
- **Verilənlər Bazası & Auth**: Firebase Authentication & Cloud Firestore (üstəlik server-tərəfli ehtiyat sinxronizasiya dəstəyi)

---

## 🚀 Kurulum (Lokal Quraşdırma)

### 1. Tələblər
- **Node.js**: `v20.x` və ya daha yeni
- **npm**: `v10.x` və ya daha yeni
- **Firebase Layihəsi**: Firestore Database və Authentication aktiv edilmiş Firebase layihəsi

### 2. Repozitoriyanı Klonlayın və Paketləri Yükləyin

```bash
git clone <repo-url>
cd akkordum
npm install
```

### 3. Ətraf Mühit Dəyişənlərini (`.env.local`) Tənzimləyin

Layihənin kök qovluğunda `.env.example` faylını `.env.local` olaraq kopyalayın:

```bash
cp .env.example .env.local
```

`.env.local` daxilində lazımi dəyişənləri doldurun:

```env
# Tətbiqin çalışdığı URL
APP_URL="http://localhost:3000"

# (İstəyə bağlı) Gemini API açarı
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

### 4. Firebase Konfiqurasiyası

Layihənin kök qovluğundakı `firebase-applet-config.json` faylında öz Firebase Web App məlumatlarınızın olduğundan əmin olun:

```json
{
  "projectId": "your-firebase-project-id",
  "appId": "your-firebase-app-id",
  "apiKey": "your-firebase-web-api-key",
  "authDomain": "your-firebase-project-id.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "your-firebase-project-id.firebasestorage.app",
  "messagingSenderId": "your-sender-id"
}
```

**Firebase Console üzərində edilməli olanlar:**
1. **Authentication > Sign-in method** bölməsindən **Google** və **Email/Password** provayderlərini aktiv edin.
2. **Authentication > Settings > Authorized domains** siyahısına lokal (`localhost`) və production domenlərinizi əlavə edin.
3. **Firestore Database** yaradın və `firestore.rules` faylındakı təhlükəsizlik qaydalarını tətbiq edin.

### 5. İnkişaf Serverini (Dev Server) Başladın

```bash
npm run dev
```

Brauzerdə [http://localhost:3000](http://localhost:3000) ünvanını açın.

---

## 🧪 Test və Kod Yoxlaması

Lokal olaraq unit testləri, TypeScript/Next.js build yoxlamasını və ESLint-i işə salmaq üçün:

```bash
# Unit testləri işə salmaq (axtarış, iTunes/LRCLIB, mahnı strukturu)
npx tsx --test lib/itunes.test.ts lib/song-lookup.test.ts

# Lint yoxlaması
npm run lint

# Production build yoxlaması
npm run build
```

---

## 🌐 Deploy (Canlıya Çıxarma)

### 1. Firestore Təhlükəsizlik Qaydalarını Deploy Etmək

`firestore.rules` faylını Firebase CLI vasitəsilə öz Firebase layihənizə deploy edin:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project <YOUR_FIREBASE_PROJECT_ID>
```

> **Admin İcazəsi**: `firestore.rules` və `src/lib/auth-context.tsx` daxilində admin e-poçtu (`rahimasim15@gmail.com`) təyin edilmişdir. Öz admin hesabınızı əlavə etmək üçün bu fayllardakı admin e-poçtunu yeniləyin və qaydaları yenidən deploy edin.

---

### 2. Vercel ilə Deploy (Tövsiyə Olunan)

1. Layihəni GitHub / GitLab / Bitbucket hesabınıza yükləyin.
2. [Vercel](https://vercel.com) panelində **"Add New Project"** seçib repozitoriyanı idxal edin.
3. **Environment Variables** bölməsinə `.env.example` daxilindəki dəyişənləri (`APP_URL` və s.) əlavə edin.
4. **Deploy** düyməsinə klikləyin.
5. Deploy tamamlandıqdan sonra Vercel-in verdiyi domeni (`https://your-app.vercel.app`) **Firebase Console > Authentication > Settings > Authorized domains** siyahısına əlavə edin ki, **Google ilə Daxil Ol** problemsiz işləsin.

---

### 3. Google Cloud Run / Docker / VPS ilə Deploy

Standart Node.js mühitində və ya konteynerdə işə salmaq üçün:

```bash
# 1. Asılılıqları quraşdırın
npm ci

# 2. Production üçün build edin
npm run build

# 3. Production serveri 3000 portunda başladın
PORT=3000 npm run start
```

Google Cloud Run və ya fərdi domen istifadə edirsinizsə, həmin domeni də Firebase Authentication **Authorized domains** siyahısına əlavə etməyi unutmayın.

---

## 📂 Layihə Strukturu

```text
├── app/
│   ├── api/                 # Server API marşrutları (/api/songs, /api/song-requests, /api/song-lookup, /api/itunes)
│   ├── globals.css          # Tailwind CSS v4 qlobal stilləri
│   ├── layout.tsx           # Kök layout və metadata
│   └── page.tsx             # Əsas səhifə
├── components/
│   ├── account-auth-view.tsx # Giriş, Qeydiyyat (Google & E-poçt) və Hesabım paneli
│   ├── admin-studio.tsx      # Mahnı Əlavə Etmə, Mahnı İstəkləri və Admin Təsdiq/Moderasiya studiyası
│   ├── akorlar-platform.tsx  # Ana səhifə, ağıllı axtarış, mahnı oxuyucusu, sürətli istək modalı
│   └── chord-diagram.tsx     # İnteraktiv gitara akor diaqramları
├── lib/
│   ├── chord-engine.ts      # Akor transpoze, ton və sətir parseri
│   ├── itunes.ts            # iTunes API və Azərbaycan hərfləri ilə ağıllı axtarış mühərriki
│   └── song-lookup.ts       # Mahnı sözləri (LRCLIB) və struktur etiketləmə ([Nəqərat], [Bənd] və s.)
├── src/
│   ├── db/                  # Server-tərəfli məlumat modeli və ehtiyat yaddaş
│   └── lib/                 # Firebase Auth konteksti və Firestore müştəri funksiyaları
├── firestore.rules          # Cloud Firestore təhlükəsizlik qaydaları
└── firebase-blueprint.json  # Firestore verilənlər bazası sxemi
```
