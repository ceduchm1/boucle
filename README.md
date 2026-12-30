# Boucle

Application web pour créer de la musique par boucles : clips, scènes, éditeur de notes, morceau, export. Aucune dépendance, tous les sons sont synthétisés.

    npm start     # puis ouvrir http://localhost:5173
    npm test

- `app/js/model.js` : instruments, gammes, format des projets, démo
- `app/js/engine.js` : synthèse, effets, séquenceur, rendu audio
- `app/js/editor.js` : éditeur de notes (canvas)
- `app/js/app.js` : écrans et panneaux
- `app/js/export.js`, `store.js`, `dom.js` : WAV et MIDI, sauvegarde locale, aides d'interface

Les projets sont enregistrés dans le navigateur. « Sauvegarde du projet » (menu •••) en fait un fichier.
