# Wall hitting AdMob 詳細設定・公開ガイド

## 🌐 0. 独自ドメインがない場合の「公式サイト」作成方法
独自ドメインがなくても、**GitHub Pages** を使って無料で「アプリ紹介 ＋ プライバシーポリシー ＋ app-ads.txt」を公開できます。

### 手順:
1. **GitHubで新しいリポジトリを作成**:
   - 名前は何でもOK（例: `wallhitting-site`）。
   - **Public（公開）** に設定してください。
2. **ファイルをアップロード**:
   - 以下の2つのファイルをリポジトリの直下にアップロード（またはCommit）します。
     - `/app-ads.txt` (プロジェクトのルートにあるもの)
     - `index.html` ([web_template/index.html](file:///c:/Users/haryp/game/pin/docs/current/web_template/index.html) をコピー)
3. **GitHub Pagesを有効化**:
   - リポジトリの **[Settings]** -> **[Pages]** を開く。
   - Build and deployment の Source を **[Deploy from a branch]** に設定。
   - Branch を **[main] / [/(root)]** にして **[Save]**。
4. **URLを確認**:
   - しばらくすると `https://(ユーザー名).github.io/(リポジトリ名)/` というURLでサイトが見られるようになります。

### ストア等への登録:
- **デベロッパーウェブサイト**: `https://(ユーザー名).github.io/(リポジトリ名)/` を登録。
- **プライバシーポリシーURL**: 同じURLを登録（index.html内に中身を書いています）。
- **app-ads.txt**: AdMob側が自動的に `https://(ユーザー名).github.io/(リポジトリ名)/app-ads.txt` を読み取ります。

---

## 🛠 1. ストア情報の紐付け (Link to App Store/Google Play)
AdMobが「どのアプリが自分のものか」を認識するために必須の作業です。

### 手順:
1. **[AdMob 管理画面](https://apps.admob.com/)** にログイン。
2. 左サイドバーの **[アプリ]** をクリックし、対象のアプリ（Wall hitting）を選択。
3. 左メニューの **[アプリの設定]** をクリック。
4. 「アプリストア」フォームの **[編集]** または **[追加]** をクリック。
5. **パッケージ名 (`com.haryp.wallhitting`)** を入力して検索。
6. ストアに表示されている自分のアプリを見つけ、**[保存]** をクリック。

---

## 🚀 5. AdMob エラーの解消 (URL更新・アプリアップデート)
「app-ads.txt の問題を確認して修正してください」というエラーは、**ストアに登録されているURL (Notion) と AdMob ID が紐付いていない**ことが原因です。

### 解決手順:
1. **アプリのバージョンアップ準備**:
   - `app.json` の `version` を `1.0.1` に、`buildNumber` を `2` に上げます。(完了)
2. **ビルドして Apple に送る**:
   ```bash
   eas build --platform ios --auto-submit
   ```
3. **App Store Connect で設定変更**:
   - 新しいバージョン (1.0.1) の作成画面で、以下のURLを **GitHub Pages** のものに書き換えます。
     - **サポートURL / マーケティングURL**: `https://harypary.github.io/wallhitting-site/`
4. **審査に出す**:
   - 変更を保存して審査に提出してください。数日で承認され、URLが更新されます。
5. **AdMobで再確認**:
   - ストアのURLが更新されたら、AdMob管理画面で「アップデートの確認」を押すと、エラーが消えて「認定済み」になります。

---

## ✅ 現在のプロジェクトステータス
- [x] アプリ名: Wall hitting
- [x] スタミナシステム実装済み
- [x] リワード広告実装済み
- [x] 本番用AdMob ID設定済み (`pub-8388601065600220`)
- [x] `app-ads.txt` ファイル生成済み (`/app-ads.txt`)
- [/] アプリ更新 (v1.0.1) 準備中

---

## 📑 2. app-ads.txt の設定 (自動生成済み)
内容: `google.com, pub-8388601065600220, DIRECT, f08c47fec0942fa0`

- プロジェクトルートの [app-ads.txt](file:///c:/Users/haryp/game/pin/app-ads.txt) を上記「0番」の手順で作成したサイトのルートに設置してください。

---

## ✉️ 3. プライバシーとメッセージ (GDPR/同意設定)
1. AdMobメニューから **[プライバシーとメッセージ]** を選択。
2. 「GDPR」カードの **[作成]** ボタンをクリック。
3. 言語「日本語」でメッセージを作成し、対象アプリを選択して **[公開]**。

---

## 📱 4. テストデバイスの登録（重要・停止リスク回避）
1. AdMobメニューの **[設定]** -> **[テストデバイス]** を選択。
2. 自分のスマホの **広告 ID（IDFA または AAID）** を入力して追加。
3. これにより、自分のデバイスでは安全な「テスト広告」が出るようになります。
