# Zazzou's Finance para Android (Google Play + AdMob)

App Android que leva o Zazzou's Finance dentro dele (Capacitor) e mostra um banner AdMob no fundo do ecrã.
O código do app é o mesmo do site: esta pasta só o empacota.

**Como fica o app da loja**
- Grátis, sem token e sem botões de compra (regra de pagamentos da Google Play).
- Banner AdMob no fundo, depois de entrar; pede consentimento (RGPD) antes do primeiro anúncio.
- Ao criar a senha, o app mostra um **código de recuperação** (também em Dados → Acesso), que substitui o token no "Esqueci a senha".
- Os dados ficam só no telemóvel, como no site. As notícias do Zuli vêm de impactforce.pt.

## 1. Instalar (uma vez, no computador)

1. **Node.js** 22 ou mais recente: https://nodejs.org
2. **Android Studio**: https://developer.android.com/studio (instala também o JDK e o Android SDK).
3. Abra um terminal nesta pasta (`app-android`) e corra:

```bash
npm install
npx cap add android
npm run icones
```

## 2. Ligar a sua conta AdMob

1. Em https://admob.google.com crie a app **Zazzou's Finance** (Android) e um bloco de anúncios **Banner**.
2. Abra `admob.config.json` e troque:
   - `appId` → o **ID da app** (formato `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`)
   - `banner` → o **ID do bloco de anúncios** (formato `ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ`)
   - `teste` → `false` só na versão que vai para a loja.

> Enquanto testa no seu telemóvel, deixe `"teste": true`. Clicar nos seus próprios anúncios reais pode levar o AdMob a suspender a conta.

3. No AdMob, em **Privacidade e mensagens**, crie a mensagem de consentimento RGPD (é a que o app mostra aos utilizadores da Europa).

## 3. Gerar o app

Sempre que o app web mudar, ou depois de mexer em `admob.config.json`:

```bash
npm run sync
npm run abrir
```

`npm run sync` copia o app para `www/`, atualiza o projeto Android e grava o ID do AdMob no `AndroidManifest.xml`.
`npm run abrir` abre o projeto no Android Studio.

**Testar no telemóvel:** ligue o telemóvel por USB (com "Depuração USB" ativa) e carregue em ▶ no Android Studio.

## 4. Pacote para a Google Play (.aab)

1. Em `android/app/build.gradle`, suba `versionCode` (1, 2, 3…) e `versionName` ("1.0", "1.1"…) a cada envio.
2. Android Studio → **Build → Generate Signed App Bundle / APK → Android App Bundle**.
3. Crie uma **chave de carregamento** (upload key) nova. **Guarde o ficheiro .jks e a senha num sítio seguro**: sem eles não consegue atualizar o app. Nunca os ponha no GitHub.
4. Escolha **release**. O ficheiro fica em `android/app/release/app-release.aab`. É esse que envia para a Play Console.

## 5. Depois de publicar

- O AdMob pede o ficheiro **app-ads.txt** em https://impactforce.pt/app-ads.txt. Envie ao Claude o seu ID de editor (`pub-XXXXXXXXXXXXXXXX`) e ele publica o ficheiro.
- A política de privacidade está em https://impactforce.pt/zazzousfinance/privacidade.html (use este link na Play Console e no AdMob).

## 6. Versão paga para a Hotmart (APK, sem anúncios)

Quem compra na Hotmart recebe um ficheiro **APK** com o **Zazzou's Finance Pro**: sem anúncios e ativado com token, como no site.
Tem outro identificador (`pt.impactforce.zazzousfinance.pro`), por isso pode ficar instalado ao lado da versão da Play Store.

1. Na pasta `app-android`:
   ```bash
   npm run sync:pro
   ```
2. Android Studio → **Build → Generate Signed App Bundle or APK… → APK** → a mesma chave (`zazzou-upload.jks`) → **release** → **Create**.
3. O ficheiro fica em `android/app/release/app-release.apk`. Renomeie para `zazzous-finance-pro-1.0.apk` e envie-o na Hotmart, com o manual em PDF.
4. **Antes de voltar a gerar a versão da Play Store**, corra `npm run sync` (sem `:pro`), senão o pacote sai com o identificador errado.
