# QaimZəki — Ehtiyat Nüsxə (Backup), GitHub və Bərpa Bələdçisi

Bu sənəd **QaimZəki** sosial şəbəkə proqramının bütün mənbə kodlarının, şəkillərin, loqoların və dizayn fayllarının təhlükəsiz saxlanması və gələcəkdə bərpa edilməsi üçün addım-addım təlimatdır.

> **Təhlükəsizlik Qeydi:** Bu faylda heç bir şifrə, API açarı və ya gizli Firebase məlumatı yer almır.

---

## 1. Yoxlanılmış Vacib Fayllar

Ehtiyat nüsxəyə aşağıdakı bütün hissələr daxildir (heç bir fayl silinməyib və üzərinə yazılmayıb):

- **Əsas tətbiq və konfiqurasiya:** `index.html`, `package.json`, `bun.lock`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `metadata.json`, `.gitignore`, `.env.example`
- **Mənbə kodları (`src/`):** `src/main.tsx`, `src/App.tsx`, `src/types.ts`, `src/index.css`
- **Komponentlər (`src/components/`):** Ana səhifə, Shorts, Mesajlar, Kanal/Profil, Bildirişlər, Axtarış, Ayarlar, Giriş ekranları, UveysAI, **UAI loqo**, **Təhlükəsizlik hesabatı paneli** və s.
- **Məntiq və bilik bazası (`src/lib/`):** `firebase.ts`, `i18n.ts`, `mediaUtils.ts`, `moderationStore.ts`, `proStore.ts`, `imageRenderer.ts`, `uveysAiEngine.ts`, `uveysKnowledge.ts`, `uveysMultilingual.ts`, `securityAudit.ts`, `knowledge/*`
- **Şəkillər və loqolar:** `src/assets/images/` (o cümlədən `uveysai_uai_logo_*.jpg`), `public/favicon.svg`, `public/manifest.webmanifest`, `public/assets/aistudio/`
- **Firebase qaydaları və sxem:** `firestore.rules`, `firebase-blueprint.json`, `security_spec.md`

### Gizli məlumatların qorunması
- `.gitignore` faylı `node_modules/`, `dist/`, `build/`, `*.log` və bütün real `.env*` fayllarını GitHub-a göndərilməkdən qoruyur.
- `.env.example` yalnız boş şablon dəyişən adlarını saxlayır (`GEMINI_API_KEY`, `APP_URL`).
- Kod bazasında açıq `AIza...`, `sk-...`, `ghp_...` tipli gizli açar yoxdur.

> **Vacib:** GitHub repozitoriyanızı **Private (Gizli)** olaraq yaradın. `firebase-applet-config.json` standart veb müştəri konfiqurasiyasıdır (server gizli açarı deyil), lakin yenə də **Private** repozitoriya və Firebase Security Rules ilə qorunmalıdır.

---

## 2. GitHub-da Ehtiyat Nüsxə kimi Saxlamaq

1. Chat-dakı **GitHub** düyməsinə toxunun (və ya yuxarı paneldə GitHub inteqrasiyasını açın).
2. Yeni repozitoriya yaradın (məsələn: `qaimzeki-backup`) və görünürlük olaraq **Private** seçin.
3. Layihəni qoşub ilk ehtiyat nüsxəni göndərin (**Sync / Push**).
4. Hər böyük yenilikdən sonra yenidən **Sync / Push** edərək son versiyanı saxlayın.

---

## 3. Gələcəkdə Layihəni Yenidən Açmaq və Bərpa Etmək (Addım-addım)

1. **Kodu yükləyin:**
   ```bash
   git clone https://github.com/<istifadeci_adiniz>/qaimzeki-backup.git
   cd qaimzeki-backup
   ```
2. **Paketləri quraşdırın:**
   ```bash
   npm install
   # və ya
   bun install
   ```
3. **Mühit dəyişənlərini yaradın:**
   - `.env.example` faylının surətini `.env` olaraq yaradın (`.env` faylını heç vaxt GitHub-a yükləməyin).
   - Lazımi dəyərləri yalnız təhlükəsiz mühit dəyişənlərində daxil edin.
4. **Firebase bağlantısını və qaydalarını yoxlayın:**
   - Firebase Console-da layihənin aktiv olduğunu və `Authorized domains` siyahısında domeninizin olduğunu yoxlayın.
   - `firestore.rules` faylının Firebase Firestore-da yayımlandığına əmin olun.
5. **Layihəni işə salın və yoxlayın:**
   ```bash
   npm run build
   npm run lint
   ```
   Tərtib (`build`) və yoxlama (`lint`) xətasız bitdikdən sonra inkişaf etdirməyə davam edə bilərsiniz.

---

## 4. Firestore Məlumat Bazasının Ehtiyat Nüsxəsi və Bərpası

GitHub yalnız **proqram kodlarını və faylları** saxlayır — **istifadəçi məlumatları, videolar, mesajlar və kanallar Firestore bazasında** yerləşir.

### Tövsiyə edilən əlavə qoruma:
1. Google Cloud / Firebase Console → **Firestore** → **Backups / Export** bölməsini açın.
2. **Scheduled Backups** (planlı ehtiyat nüsxə) və ya **Point-in-time Recovery (PITR)** rejimini aktivləşdirin.
3. Ehtiyat nüsxələrin Google Cloud Storage bucket-inə mütəmadi ixracını yoxlayın.
4. Bərpa lazım olduqda Firestore **Restore / Import** bölməsindən tarix seçərək məlumatları yeni və ya mövcud bazaya bərpa edin.

---

## 5. Qısa Təhlükəsizlik Xatırlatması

- Real hesab təhlükəsizliyi üçün **Google hesabınızda 2FA (iki mərhələli doğrulama)** aktiv olsun.
- Ətraflı real təhlükəsizlik statusu və tapılan problemlər üçün proqramda **Ayarlar → Təhlükəsizlik (Admin)** bölməsinə baxın.
