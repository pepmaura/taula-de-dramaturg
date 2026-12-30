# Taula de dramaturg

[![Llicència MIT](https://img.shields.io/badge/llic%C3%A8ncia-MIT-blue.svg)](LICENSE)
[![GitHub Pages](https://img.shields.io/badge/web%20app-disponible-2ea44f.svg)](https://pepmaura.github.io/taula-de-dramaturg/)

Estudi d’escriptura teatral de **programari lliure** (llicència [MIT](LICENSE)) per a navegador web (**PWA instal·lable**, adaptada a escriptori i mòbil) i **Extensió de Chrome Manifest V3**. Funciona **100 % en local (`IndexedDB`)** i ofereix integracions **opcionals** amb **Google Drive** i **intel·ligència artificial** —tant amb **Gemini API** (*BYOK*) com amb **IA 100 % local** (**Ollama / LM Studio / llama.cpp** o models descarregats directament dins el navegador amb **WebGPU**).

- **Aplicació web en directe:** https://pepmaura.github.io/taula-de-dramaturg/
- **Pàgina de presentació i vídeo tutorial:** https://pepmaura.github.io/taula-de-dramaturg/presentacio.html
- **Repositori i codi font:** https://github.com/pepmaura/taula-de-dramaturg
- **Errors i propostes:** https://github.com/pepmaura/taula-de-dramaturg/issues
- **Guia de contribució:** [CONTRIBUTING.md](CONTRIBUTING.md)

---

## Funcionalitats incloses

- **Interfície multiidioma (`CA` / `ES` / `EN`) i 7 temes:** català per defecte, castellà i anglès, amb selector ràpid a la barra superior i 7 paletes de color (fosques i clares).
- **Escriptura teatral automatitzada (`Escriptura`):** format europeu (`PERSONATGE: Diàleg`) i anglosaxó, acotacions en cursiva, dreceres (`Ctrl+1..6`, `Enter`, `Tab`), detecció automàtica de personatges (incloses abreviatures com `B:`, `J:` i botó **Detectar diàlegs**), revisió ortotipogràfica català/castellà, cerca/reemplaçament, mode Focus, dictat oral, Pomodoro, objectiu diari, vista prèvia paginada i fonts (*Georgia*, *Times New Roman*, *Garamond*, *Calibri*, *Arial*, *Courier*, *Inter*).
- **Traducció teatral i edició bilingüe paral·lela (`CA ↔ ES ↔ EN`):** columna paral·lela sincronitzada bloc a bloc adaptada a l’idioma actiu de l’usuari, amb suport per a Gemini API (opcional), **IA local (Ollama / LM Studio / llama.cpp o models WebGPU descarregats dins el navegador)**, Chrome Translator local o MyMemory, i exportació a PDF bilingüe.
- **Estructura i calaixera de descarts (`Estructura`):** tauler de targetes arrossegables (*drag & drop*) i calaixera per desar i recuperar escenes o fragments descartats.
- **Personatges i repartiment (`Personatges`):** fitxes amb monogrames i colors, analítica de rèpliques/paraules, reanomenat global, matriu de presència per escena, calculadora de doblatge de repartiment i mapa visual SVG de relacions.
- **Notes i investigació (`Notes` / `Investigació`):** notes ancorades a escenes i rèpliques, arxivador local de PDF/imatges/cites, **múltiples quaderns de NotebookLM** vinculats per obra i quadern d’investigació IA opcional (Gemini API, servidor local Ollama/LM Studio o IA offline al navegador via WebGPU).
- **Portada, fitxa, diagnòstic, ritme i regidoria (`Portada i fitxa`):** dossier complet exportable a PDF, generació opcional d’**esborrany editable amb IA** (Gemini o local), qüestionari *Story Check*, analitzador de ritme dramàtic i guió de regidoria (`#attrezzo`, `#llum`, `#so`, `#vestuari`, `#efectes`) exportable a CSV.
- **Esborranys i fases de reescriptura (`Esborranys`):** fixar/protegir fases, comparador visual línia a línia (*Diff*), restauració segura, duplicació d’obres i bifurcacions.
- **Mode assaig (`Mode assaig`):** estimador de durada teatral per nombre de paraules i tipus de dicció (inclosa l’opció **sincronitzada amb la velocitat del teleprompter**), cronòmetre real amb historial per escena, teleprompter ajustable, ocultació de rèpliques per memoritzar i quadern de direcció ràpid.
- **Adaptació mòbil:** barra superior en dues files en pantalles estretes i panells desplegables (*drawers*) d’*Estructura* i *Notes* al mode escriptura.
- **Importació i exportació:** importa `.docx`, `.fountain`, `.txt` i `.taula.json`; exporta PDF teatral (5 estils de portada), còpia de lectura amb ressaltat d’actor, paquet HTML d’actor, PDF bilingüe, dossier PDF, Word (`.docx`), Google Docs directe (opcional), Fountain, sobretítols `.srt` i còpies `.taula.json`.

---

## Intel·ligència artificial opcional (Gemini API o IA 100 % local)

Totes les funcions d’IA (**Quadern d’investigació**, **esborrany automàtic de la fitxa** i **traducció teatral literària**) són **100 % opcionals** i es configuren des de **Configuració (⚙)** escollint entre tres motors:

| Motor | On s’executa | Instal·lació externa | Ideal per a |
| :--- | :--- | :--- | :--- |
| **IA local (Ollama / LM Studio / llama.cpp)** | Al teu ordinador (`localhost`) | Sí (Ollama o LM Studio) | Màxima privacitat + alta qualitat en català (`gemma3:12b`, `qwen2.5:14b`, `salamandra`) |
| **IA al navegador (WebGPU)** | Dins el navegador (100 % offline) | Cap | Provar IA local sense instal·lar res; descarrega el model un sol cop a la memòria cau |
| **Gemini API (núvol · BYOK)** | API de Google amb la teva clau | Cap | Obres molt llargues (1M de context) i lectura multimodal nativa de PDFs i imatges |

### 1. Com connectar Ollama, LM Studio o llama.cpp en local

1. Obre **Configuració (⚙) → IA local (Ollama / LM Studio)** i tria un preset (`Ollama · localhost:11434`, `LM Studio · localhost:1234` o `llama.cpp · localhost:8080`).
2. Si fas servir l’aplicació web des de GitHub Pages (`https://...`), habilita **CORS** al servidor local perquè el navegador hi pugui connectar:
   - **Ollama (macOS / Linux):**
     ```bash
     OLLAMA_ORIGINS="*" ollama serve
     ```
   - **Ollama (Windows PowerShell):**
     ```powershell
     $env:OLLAMA_ORIGINS="*"; ollama serve
     ```
   - **LM Studio:** a la pestanya *Local Server*, activa l’opció **Enable CORS** i inicia el servidor.
3. Prem **Detectar models** dins de *Configuració (⚙)* per seleccionar automàticament qualsevol model que tinguis descarregat.
   - *Models recomanats per a dramatúrgia en català/castellà:* `gemma3:12b` (o `gemma3:4b` en equips modestos), `qwen2.5:14b` o `salamandra`.

### 2. Com fer servir la IA descarregada dins el navegador (WebGPU)

1. Obre **Configuració (⚙) → IA al navegador (WebGPU)** des d’un navegador d’escriptori amb suport WebGPU (Chrome, Edge o similar).
2. Tria un model del desplegable (per defecte **Qwen 2.5 1.5B Instruct**, ~1 GB; també tens opcions des de 0,7 GB fins a 2,5 GB com *Qwen 2.5 3B*, *Qwen 3* o *Gemma 2 2B*).
3. Prem **Descarregar i carregar model**. Els pesos es guarden a la memòria cau del navegador (no s’esborren en actualitzar l’app) i després funciona **100 % fora de línia**. Quan acabis, pots prémer **Alliberar GPU** o **Esborrar de la cau** en qualsevol moment.

> **Nota sobre PDFs amb IA local:** Gemini llegeix PDFs binaris directament; quan fas servir **Ollama / LM Studio** o **WebGPU**, l’aplicació extreu automàticament el text dels PDFs al mateix navegador (els PDFs escanejats com a imatge sense text seleccionable no es poden llegir amb models només de text).

---

## Privacitat i model sense servidor propi

- Totes les obres es desen localment al navegador (`IndexedDB`).
- **Google Drive** i **Gemini API** són **100 % opcionals**: cadascú connecta el seu compte o la seva pròpia clau API, que mai no s’envia a cap servidor del projecte.
- Amb **IA local (Ollama / LM Studio)** o **WebGPU al navegador**, ni tan sols les consultes d’IA surten del teu equip.
- Vegeu [public/privacitat.html](public/privacitat.html).

---

## Desenvolupament local

```bash
npm install
npm run dev              # Mode desenvolupament web (http://localhost:5173)
npm test                 # Executa els tests unitaris
npm run build:all        # Compila la PWA (dist/) i l'Extensió de Chrome MV3 (dist-extension/)
```

### Publicació a GitHub Pages

El projecte inclou el workflow `.github/workflows/deploy-pages.yml`. A cada `git push` a `main`, GitHub executa els tests, compila `dist/` i publica l’aplicació automàticament a GitHub Pages.

---

## Llicència i autoria

**Taula de dramaturg** és programari lliure publicat sota la [Llicència MIT](LICENSE).  
Copyright © 2026 **Josep R. Cerdà (pepmaura)**.

Si vols informar d’un error, proposar una millora o contribuir amb codi, consulta [CONTRIBUTING.md](CONTRIBUTING.md).
