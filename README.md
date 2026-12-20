# Taula de dramaturg

Estudi complet d’escriptura teatral per a **Google Chrome** amb **arquitectura híbrida** (**Extensió de Chrome Manifest V3** + **PWA instal·lable**), emmagatzematge **offline-first** (IndexedDB) i sincronització a una **carpeta visible de Google Drive** (`Taula de dramaturg/`).

---

## Funcionalitats incloses

- **Escriptura teatral automatitzada (`Escriptura`):** Format europeu (`PERSONATGE.- Diàleg`) i anglosaxó, acotacions en cursiva, dreceres (`Ctrl+1..6`, `Enter`, `Tab`), autocompletat i registre automàtic de personatges, revisió ortotipogràfica català/castellà, cerca/reemplaçament, mode Focus (màquina d’escriure), dictat oral per veu, Pomodoro, objectiu diari i vista prèvia paginada.
- **Traducció teatral i edició bilingüe paral·lela (`CA ↔ ES / EN`):** Columna paral·lela sincronitzada bloc a bloc amb suport per a Gemini API (BYOK), Chrome Translator local o MyMemory, i exportació a **PDF bilingüe**.
- **Estructura i Calaixera de descarts (`Estructura`):** Tauler de targetes arrossegables (*drag & drop*), reordenació sense trencar el format i calaixera per desar i recuperar escenes o fragments descartats.
- **Personatges i Repartiment (`Personatges`):** Targetes amb monogrames i colors, analítica de rèpliques/paraules/tics lèxics, reanomenat global, matriu de presència per escena, **calculadora de doblatge de repartiment** i **mapa visual SVG de relacions**.
- **Notes i Investigació (`Notes` / `Investigació`):** Notes ancorades a escenes i rèpliques exactes amb categories de color, i espai d’investigació amb imatges/PDFs + **Web Clipper de clic dret a Chrome**.
- **Fitxa, Diagnòstic, Ritme i Regidoria (`Fitxa`):** Dossier complet exportable a PDF, qüestionari *Story Check*, analitzador de ritme dramàtic i **guió de regidoria automàtic** (`#attrezzo`, `#llum`, `#so`, `#vestuari`, `#efectes`) exportable a CSV.
- **Esborranys i Fases de Reescriptura (`Esborranys`):** Fixar/protegir fases (*Escaleta*, *1r Esborrany*, *Lectura de taula*, *Assaig*, *Definitiva*), comparador visual línia a línia (*Diff*), restauració segura amb còpia automàtica, duplicació d’obres i bifurcacions.
- **Mode Assaig (`▶ Mode assaig`):** Estimador de durada teatral detallat, cronòmetre real per escena amb historial, teleprompter ajustable, ocultació de rèpliques per memoritzar, **taula italiana virtual multipersonatge** (veus natives del navegador, **Gemini 3.8 TTS** amb la clau pròpia de cada usuari, o Piper/Edge en local) i quadern de direcció ràpid.
- **Quadern d’Investigació Gemini (`Investigació`):** Analitza PDFs, imatges, cites, Fitxa i Manuscrit amb cites explícites utilitzant la clau API pròpia de Gemini (model BYOK), i exportació directa a Google Docs.
- **Importació i Exportació:** Importa `.docx`, `.fountain` i `.json`; exporta **PDF teatral estàndard** amb dissenyador de portada (5 estils), **còpia de lectura amb ressaltat d’actor**, **paquet HTML d’actor**, **PDF bilingüe**, **Dossier PDF**, **Word (`.docx`)**, **Google Docs directe**, **Fountain**, **sobretítols `.srt`** i còpies `.taula.json`.

---

## Publicar-la a GitHub Pages (gratuït i automàtic)

El projecte inclou el workflow `.github/workflows/deploy-pages.yml` i rutes relatives (`./`) preparades per a GitHub Pages:

1. Crea un repositori nou a GitHub (p. ex. `taula-de-dramaturg`) i puja-hi el codi a la branca `main`.
2. Al repositori de GitHub, ves a **Settings → Pages → Build and deployment → Source** i selecciona **GitHub Actions**.
3. En cada `git push` a `main`, GitHub executarà els tests, compilarà la PWA i la publicarà automàticament a `https://<el-teu-usuari>.github.io/<nom-del-repo>/`.
4. Cada usuari guarda les seves dades localment al seu navegador (100 % privat, vegeu `privacitat.html`) i pot activar opcionalment la seva pròpia clau gratuïta de Gemini o sincronitzar-se amb el seu Google Drive.

---

## Com executar-ho i instal·lar-ho a Chrome

```bash
npm install
npm run dev              # Mode desenvolupament web (http://localhost:5173)
npm run build:all        # Compila la PWA (dist/) i l'Extensió de Chrome MV3 (dist-extension/)
npm test                 # Executa els tests unitaris
```

### Carregar com a Extensió de Chrome (Manifest V3)
1. Executa `npm run build:extension` (o `npm run build:all`).
2. Obre `chrome://extensions` a Google Chrome.
3. Activa el **Mode de desenvolupador** (a dalt a la dreta).
4. Fes clic a **Carrega l’extensió sense empaquetar** (*Load unpacked*) i selecciona la carpeta `dist-extension/`.
5. Fixa la icona de **Taula de dramaturg** a la barra de Chrome. En fer-hi clic s’obrirà en pestanya completa, i tindràs el **Web Clipper** fent clic dret a qualsevol web.

---

## Configurar la sincronització amb Google Drive (`Taula de dramaturg/`)

1. Entra a [Google Cloud Console](https://console.cloud.google.com/) i crea un projecte gratuït.
2. Activa la **Google Drive API**.
3. Configura la pantalla de consentiment OAuth (**External** en mode *Testing*, afegeix el teu correu com a *Test user*) amb els àmbits:
   - `https://www.googleapis.com/auth/drive.file`
   - `https://www.googleapis.com/auth/userinfo.profile`
   - `https://www.googleapis.com/auth/userinfo.email`
4. Crea les credencials **OAuth 2.0 Client ID**:
   - **Per a l’Extensió de Chrome:** tipus *Chrome Extension* indicant l’**ID de l’extensió** que mostra `chrome://extensions`. Enganxa el `client_id` a `extension/manifest.json` i torna a executar `npm run build:extension`. *(Consell: si publiques l’extensió a la Chrome Web Store, actualitza l’OAuth Client amb l’ID definitiu assignat per la botiga.)*
   - **Per a la PWA / Web:** tipus *Web application* amb els orígens autoritzats (p. ex. `http://localhost:5173` o el teu domini) i enganxa el `client_id` dins **Configuració → Google Drive** de la pròpia app.
