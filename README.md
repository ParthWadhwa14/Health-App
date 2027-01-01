# Personal Health App (100% Free Standalone Android APK)

A personal, \$0/month fitness & calorie tracking mobile app built with **React Native (Expo)**, **on-device SQLite**, **automatic phone step tracking**, and a **resilient Multi-AI Failover Orchestrator** (Groq → Google Gemini → OpenRouter).

**No Expo Go and no Play Store needed** — GitHub Actions automatically builds a standalone Android `.apk` and hosts a direct download button on GitHub Pages.

## Features
- **Steps Tracking:** Live automatic step counter using your phone's pedometer (`expo-sensors`) + manual adjustment + 7-day trend chart.
- **Fitness Plan:** Mifflin-St Jeor BMR/TDEE calculator with dynamic step-calorie adjustment, weight goal timeline, and macro presets.
- **Calorie Count (3 Modes):**
  - **Image:** Snap or pick a meal photo + optional note (*"homemade, less oil"*) → AI estimates items & macros → editable confirmation screen before saving.
  - **Text:** Natural language entry (*"2 chapatis and 1 katori rajma"*) → AI parses structured items & macros → editable confirmation screen.
  - **Select:** Pre-loaded offline Indian & everyday food library + add your own custom staples (0 API calls, works offline).
- **Daily Analysis:** Calorie ring, net balance, macro bars, meal-type split, and 7-day calorie & step charts.
- **Fitness Coach:** AI chat that automatically reads your live meals, macros, steps, and fitness plan.

---

## One-Time Setup: Direct APK Download via GitHub (100% Free)

1. **Create a GitHub repository** (e.g., `health-app`) and push this folder to `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial Health App"
   git branch -M main
   git remote add origin https://github.com/<your-username>/health-app.git
   git push -u origin main
   ```
2. **Wait ~5–8 minutes** for the **Build Android APK** workflow under the **Actions** tab to finish. It automatically publishes `HealthApp.apk` to **Releases → Latest**.
3. **Enable GitHub Pages** for your direct download button:
   - Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**
   - Select Branch: `main`, Folder: `/docs` → **Save**.
4. Open `https://<your-username>.github.io/health-app/` on your Android phone and tap **Download Latest Android APK** → **Install**!

### Keep All Data Across Future Updates (Permanent Signing Key)
To update the app in-place forever without ever uninstalling or losing your SQLite logs, generate a permanent signing key once:
```bash
bash scripts/generate-signing-key.sh
```
Then add the 4 printed values in GitHub under **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Every future push to `main` will build a signed `.apk` that updates cleanly on top of your installed app.

---

## Setting Up Free Multi-AI Failover
Open the **Settings (gear icon)** inside the app and paste 1, 2, or all 3 free API keys:
1. **Groq (Fastest):** `console.groq.com/keys`
2. **Google Gemini (Best Vision & High Free Quota):** `aistudio.google.com/apikey`
3. **OpenRouter (Backup Free Models):** `openrouter.ai/keys`

If any provider hits a free-tier rate limit (`429`) or temporary outage, the app automatically switches to the next configured provider in your priority list.
