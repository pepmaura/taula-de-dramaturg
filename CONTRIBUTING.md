# Guia de contribució — Taula de dramaturg

Gràcies pel teu interès a millorar **Taula de dramaturg**, un estudi d’escriptura teatral de programari lliure (llicència [MIT](LICENSE)). Qualsevol aportació de la comunitat és benvinguda: correccions d’errors, traduccions, millores d’accessibilitat, plantilles teatrals o noves funcionalitats.

## Com reportar errors o proposar millores

Obre un **Issue** al repositori de GitHub:
https://github.com/pepmaura/taula-de-dramaturg/issues

Si es tracta d’un error, ajuda molt incloure:
- El navegador i dispositiu (escriptori o mòbil).
- Els passos per reproduir el problema.
- Una captura de pantalla o el missatge d’error (si n’hi ha).

## Com contribuir amb codi (Pull Request)

1. Fes un *fork* del repositori i crea una branca nova a partir de `main`.
2. Instal·la les dependències:
   ```bash
   npm install
   ```
3. Executa el servidor de desenvolupament:
   ```bash
   npm run dev
   ```
4. Abans d’enviar la *Pull Request*, assegura’t que passen els tests i la compilació:
   ```bash
   npm test
   npm run build
   ```
5. Obre la *Pull Request* descrivint clarament què canvia i per què.

## Convencions del projecte

- **Privacitat i cost zero per a la comunitat:** no s’han d’incloure claus d’API ni secrets al codi. Les integracions amb Google Drive i IA (Gemini API BYOK o IA local amb Ollama/LM Studio i WebGPU) funcionen sempre de manera 100 % opcional.
- **Multiidioma (`CA` / `ES` / `EN`):** qualsevol text nou visible a la interfície ha d’afegir-se a `src/i18n/translations.ts` en les tres llengües.
- **Normativa catalana:** als títols i menús en català no s’aplica la majúscula inicial a cada paraula (només a la primera paraula, noms propis i sigles).
- **Adaptació mòbil:** els canvis de disseny s’han de veure correctament tant en escriptori com en pantalles mòbils.

## Llicència

En enviar una contribució, acceptes que el teu codi es publiqui sota la mateixa llicència [MIT](LICENSE) del projecte.
