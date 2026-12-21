# Testar o App CBLP no Android e no iOS

O App CBLP é um PWA: roda no navegador e pode ser instalado na tela inicial. Por isso, testá-lo
no celular significa testá-lo nos motores dos navegadores móveis: **Chrome no Android (Chromium)**
e **Safari no iPhone (WebKit)**.

| Onde | Android | iPhone |
|---|---|---|
| Testes automáticos (PC ou servidor) | Pixel 7 e Galaxy S9+ no Chromium | iPhone 15 e iPhone SE no WebKit |
| Janela simulada no PC | `npm run ver:android` | `npm run ver:iphone` / `npm run ver:iphone-se` |
| Aparelho virtual completo no Windows | Emulador oficial do Android (script abaixo) | Não existe no Windows: o simulador da Apple só roda em Mac |
| Celular de verdade | `npm run dev:celular` + Wi-Fi | `npm run dev:celular` + Wi-Fi |

## 1. Preparar o PC (uma vez)

No PowerShell, dentro da pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\preparar-pc.ps1
```

Instala Node.js, Git (se faltarem), as dependências do projeto e os navegadores de teste.

## 2. Ver o app como iPhone e como Android no PC

```powershell
npm run dev
```

Em outra janela:

```powershell
npm run ver:iphone
```

```powershell
npm run ver:android
```

Abre uma janela com o tamanho, o toque e o navegador de cada aparelho. O `ver:iphone` usa o
WebKit, o mesmo motor do Safari no iOS: é o jeito mais fiel de testar o iPhone sem um Mac.

## 3. Testes automáticos nos 4 aparelhos e no computador

```powershell
npm run test:mobile
```

```powershell
npm run test:mobile:report
```

Entra com as contas de demonstração e percorre: tela de entrada, início da atleta, carteirinha e
conferência, registro do treino, aula do curso, fila de demandas e nota interna, responsável legal
e indicadores da gestão. Em cada tela verifica se nada rola para os lados e se os botões têm área
de toque adequada. O relatório guarda uma foto de cada tela em cada aparelho.

Só um sistema: `npm run test:ios` ou `npm run test:android`.

## 4. Emulador Android completo (opcional)

PowerShell **como Administrador**:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\instalar-emulador-android.ps1
```

Na primeira vez o script liga a "Plataforma do Hipervisor do Windows" e pede para reiniciar; rode
de novo depois. Ele instala o emulador oficial do Google e cria um Pixel 7 com Android 14.

Para abrir o app no emulador (com `npm run dev` rodando):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\abrir-no-android.ps1
```

No Chrome do emulador: menu ⋮ → **Adicionar à tela inicial** para testar o app instalado.

## 5. No seu iPhone ou Android de verdade

PC e celular no mesmo Wi-Fi:

```powershell
npm run dev:celular
```

O terminal mostra um endereço como `https://192.168.0.10:5173`. Abra no celular. O certificado é
de desenvolvimento, então o navegador avisa: toque em **Mostrar detalhes → visitar este site**
(iPhone) ou **Avançado → continuar** (Android). Para instalar como app: no Safari, **Compartilhar →
Adicionar à Tela de Início**; no Chrome, **⋮ → Adicionar à tela inicial**.

Se não abrir, libere a porta 5173 no Firewall do Windows quando ele perguntar (rede privada).

## O que estes testes não cobrem

- **Safari real do iOS:** o WebKit do teste é o mesmo motor, mas detalhes do Safari (barra de
  endereço, teclado, notificações push) só aparecem num iPhone de verdade. Antes do lançamento,
  vale uma rodada no aparelho (passo 5).
- **Notificações push no iPhone:** exigem o app instalado na tela inicial, iOS 16.4 ou superior e
  o servidor de produção configurado.
