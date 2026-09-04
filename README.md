# Local Quiz Studio

Local Quiz Studio は、ブラウザだけで教材を作成・管理・学習できるローカルファーストのクイズアプリです。基本機能にアカウント、サーバー、APIキーは必要ありません。任意の「教えて LLM」機能だけ、利用する外部AIサービスのAPIキーを設定します。

[アプリを試す](https://local-quiz-studio.pages.dev/) ・ [教材をつくる・なおす](https://local-quiz-studio.pages.dev/studio.html) ・ [Windows版をダウンロード](https://github.com/hinahina-vr/local-quiz-studio-contest/releases/latest)

> **インストール不要のWindows版** — ZIPを展開して `Quiz ZEN Academy.exe` をダブルクリックするだけ。Node.jsもコマンド操作も不要で、教材・履歴・設定・画像はすべてそのPC内に保存されます。

![Local Quiz Studio のクイズ画面](./contest-thumbnail.png)

## 主な機能

- ZIPを解凍してダブルクリックするだけのWindowsポータブル版
- 科目・セクション・問題の追加、編集、削除、並べ替え
- AIとの対話による科目・セクション・5択問題の下書き、検証、プレビュー、一括保存
- 単一選択、複数選択、○×、文字入力
- 学習画面は常に5択表示（出題方式の選択操作なし）
- CSVの検証、行別エラー、プレビュー、重複処理
- IndexedDBへの自動保存
- 教材と学習履歴を含む完全JSONバックアップ
- 回答履歴、ブックマーク、理解度、間隔反復
- 実際のUIを案内する初回オンボーディング
- PC・スマートフォン・キーボード操作への対応
- 安全なMarkdown・数式表示、XSSサニタイズ（ブラウザ標準APIで実装）

## Windowsポータブル版

[GitHub Releases](https://github.com/hinahina-vr/local-quiz-studio-contest/releases/latest) から `Quiz-ZEN-Academy-Windows.zip` をダウンロードし、次の3ステップで利用できます。

1. ZIPを右クリックして「すべて展開」
2. `Quiz ZEN Academy.exe` をダブルクリック
3. 自動的に開くブラウザで学習・教材作成を開始

インストール、Node.js、ターミナル操作は不要です。ランチャーはWindows標準の.NET Frameworkだけを使い、外部へ公開されない `127.0.0.1:57421` でアプリを開きます。固定URLなので、同じブラウザを使う限り、ZIPを更新しても端末内の教材・履歴・設定を継続利用できます。終了するときはWindowsの通知領域にあるアイコンを右クリックし、「終了」を選びます。

ポータブル版でもデータはクラウドへ保存されません。ブラウザのサイトデータを削除すると失われるため、画面左側の「セーブ」から完全バックアップを定期的に書き出してください。AI機能を使う場合だけ、インターネット接続と利用者自身のAPIキーが必要です。

Windows上でZIPを再生成する場合：

```powershell
npm ci
npm run build:portable:windows
```

生成物は `artifacts/Quiz-ZEN-Academy-Windows.zip` です。

## ローカル起動

Node.js 22以降を推奨します。

```bash
npm install
npm run dev
```

- クイズ画面: `http://localhost:5173/local-quiz-studio/`
- 教材管理画面: `http://localhost:5173/local-quiz-studio/studio.html`

本番ビルドとテスト：

```bash
npm run typecheck
npm test
npm run build
```

## 保存とプライバシー

教材と学習履歴はブラウザのIndexedDBへ保存され、クラウド同期はありません。ブラウザのサイトデータを削除すると失われるため、データ管理画面から定期的に完全バックアップを保存してください。LLM機能を実行した場合だけ、画面に示した問題情報・会話・教材コンテキストを選択中の外部AIサービスへ送信します。

## 元アプリからの継承範囲

クイズ画面は元の `index.html`、`styles.css`、`app.js` を基礎に、配布版で廃止したVRM機能（読込UI、プレビュー、回答アニメーション、関連アセット）だけを除いて収録しています。右レール、ツールバー、LLMボタンなど、VRM以外の既存UIは維持しています。教材管理画面専用の `studio.css` は `studio.html` だけが読み込み、クイズ画面には適用されません。

配布版にはCC0の書き下ろし例題と、出典・改変表示を各問に付けたIPA公式公開問題を収録します。元アプリの非公開問題データは収録せず、修了科目一覧は空になります。OTPと個人用同期API、運営者共通の秘密情報も収録しません。教材の編集、CSV、バックアップ、復元はすべてローカルで動作します。

## コンテスト向け実行構成

配布されるアプリ本体は、HTML、CSS、JavaScriptとブラウザ標準APIだけで動作します。実行時の外部JavaScriptライブラリは使用しておらず、`package.json` の `dependencies` は空です。UI描画、IndexedDB、CSV解析、入力検証、安全なMarkdown・数式表示、アイコン、テーマ演出はこのリポジトリ内のコードで実装しています。WebフォントはSIL Open Font LicenseのKaisei Optiをリポジトリ内に同梱しており、Google Fontsなど外部CDNへの通信は行いません。

Vite、TypeScript、Vitest、Wranglerなど `devDependencies` のパッケージは、ビルド・型検査・自動テスト・デプロイのための開発ツールです。生成したブラウザ向け配布物へライブラリのランタイムは組み込みません。詳細は [コンテスト適合メモ](./CONTEST_COMPLIANCE.md) と [Third-party notices](./THIRD_PARTY_NOTICES.md) を確認してください。

## IPA公式問題

ITパスポート、基本情報技術者、応用情報技術者には、シラバス別の学習用36問に加えて、年度・期別の実践セット119問を同梱しています。公式問題データは合計155件（学習用セクションとの重複を含む）、CC0書き下ろしを含む全例題は183件です。

- ITパスポート: 令和8・7・6年度の公開問題から各10問
- 基本情報技術者: 令和8年度19問、令和7・6年度各20問の科目A公開問題
- 応用情報技術者: 令和7年度秋期・春期、令和6年度秋期の午前問題から各10問

年度・期別の実践セットは公式の問番号順に並びます。図表に依存する問題は、内容を保ったままテキスト化しています。基本情報技術者の令和8年度問6は図だけでは正確な出題条件を保持できないため、実践セットから除外しています。シラバス別セクションはIPA公式シラバスのストラテジ系・マネジメント系・テクノロジ系に合わせています。

- ITパスポート: シラバスVer.6.5、令和8〜6年度公開問題
- 基本情報技術者: シラバスVer.9.2、令和8〜6年度科目A公開問題
- 応用情報技術者: シラバスVer.7.2、令和7年度秋期・春期、令和6年度秋期午前問題

正答はIPA公式解答例に照合しています。図表のテキスト化、選択肢ラベルのデータ化、画面に合わせた表記調整があるため、各問の小さな「出典はこちら」リンクから、著作権者、試験名、年度、問番号、改変表示、IPA公式利用条件へのリンクをポップアップ表示します。著作権はIPAに帰属し、CC0の対象ではありません。公式資料と利用条件は [Third-party notices](./THIRD_PARTY_NOTICES.md) を確認してください。

## 教えて LLM

LLMパネルの設定ボタンから、接続先、モデルID、APIキーを設定できます。

- OpenRouter（モデル一覧を取得して選択可能）
- OpenAI Responses API
- Anthropic Claude Messages API
- Google Gemini Interactions API
- OpenAI互換API（Groq、xAI、Mistral、Together、DeepSeek、Ollamaなど）

接続先はLLMパネル上部のセレクトボックスで切り替えます。各接続先の設定は別々に保持されます。モデルIDは手入力できるほか、APIが対応している場合は「一覧取得」から選択できます。

教材管理画面の「AIに丸投げ」または各列の「AIで作る」から、同じ接続設定を使う対話型AI教材作成を開けます。作成単位は次の3種類です。

- 科目まるごと: 科目、配下のセクション、各5択問題をまとめて作成
- セクション: 選択中の科目へ、セクションと各5択問題を作成
- 問題: 選択中のセクションへ、1問または複数の5択問題を追加

AIの応答は構造と件数を検証してから全件プレビューし、「確認した下書きを保存」を押した場合だけIndexedDBへ一括保存します。AIの出力を教材として利用する前に、正確性、出典、第三者の権利を利用者自身でも確認してください。

APIキーは現在のタブのsessionStorageだけに保持され、教材・履歴のJSONバックアップには含まれません。タブを閉じると再入力が必要です。ブラウザ保存は秘密管理基盤ではないため、共有PCでは利用後にキーを削除してください。公開サイトで運営者共通キーを埋め込むことは想定していません。

## CSV

データ管理画面からテンプレートを取得できます。CSVは最大5MB・5,000行です。取込前にすべての変更をプレビューし、重複をスキップ・更新・複製・中止から選べます。

`record_type` は `subject`、`section`、`question` のいずれかです。問題形式は `single_choice`、`multiple_choice`、`true_false`、`text` に対応します。

## Cloudflare Pages

本番ビルドをCloudflare Pagesへ直接公開できます。Cloudflare用ビルドは独自ドメイン直下で動くようbase pathを `/` に切り替えます。

```bash
npm run build:cloudflare
npx wrangler pages deploy dist --project-name local-quiz-studio --branch main
```

## ライセンス

- アプリケーションコード: [MIT License](./LICENSE)
- 書き下ろし例題: [CC0 1.0 Universal](./LICENSE-CONTENT)
- IPA公式公開問題: IPA著作物（出典・条件は [Third-party notices](./THIRD_PARTY_NOTICES.md)）
- 同梱フォントと開発ツール: [Third-party notices](./THIRD_PARTY_NOTICES.md)
