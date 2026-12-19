# Dodgefight nad rozbitým měsícem

WebXR hra pro Meta Quest 3. Babylon.js, komiksová pastelová grafika, bez build kroku.

## Jak spustit

Projekt je čisté HTML + JS, stačí ho naservírovat statickým serverem.

```bash
cd dodgefight
python3 -m http.server 8000
```

Pak otevři `http://localhost:8000`.

**WebXR vyžaduje zabezpečený kontext (HTTPS nebo localhost).** Pro Quest 3 máš dvě cesty:

1. **Přes kabel (nejrychlejší):**
   ```bash
   adb reverse tcp:8000 tcp:8000
   ```
   V prohlížeči v headsetu otevři `http://localhost:8000`.

2. **Přes HTTPS hosting** (GitHub Pages, Netlify, Cloudflare Pages…). Nahraj obsah
   složky `dodgefight` a otevři přidělenou HTTPS adresu v prohlížeči Questu.

Na obrazovce počítače jde hrát taky, jen myší/klávesnicí.

## Ovládání

### Quest 3
- **Pravá páčka** – nahoru/dolů pitch, doleva/doprava roll
- **Levá páčka** – doleva/doprava zatáčení (yaw), nahoru/dolů výška sedu
- **Spoušť** – lasery (drž pro palbu)
- **A / X** – fotonové torpédo, **B / Y** – boost
- **Grip** – chytit knipl nebo posuvník energie
- **Obě páčky zmáčknout současně** – vycentrovat kokpit (posadí tě doprostřed a srovná loď)
- **Knipl** – chyť ho gripem a nakloň; funguje stejně jako pravá páčka
- **Tlačítka na palubce** – LASER, TORPÉDO, BOOST; zmáčkni je rukou (bez držení spouště)
- **Posuvník ENERGIE** – chyť knoflík a přetáhni; rozděluje energii mezi štíty, motory a zbraně
- **Maňásek pro štěstí** – visí na šňůrce vpravo; šťouchni do něj, houpe se

### Monitor
- **W/S** – pitch, **A/D** – roll, **←/→** – yaw
- **Mezerník** – laser, **F** – torpédo, **Shift** – boost
- **Q/E** – posuvník energie
- Myš – klikni na tlačítka na palubce

## Co je ve scéně

- Kokpit stíhačky: rám, palubka, obrazovka se zaměřovačem a stavem, knipl, tři tlačítka,
  posuvník energie, sedačka, podlaha, boční lišty, škrábanec na skle.
- Rozbitý měsíc: velký měsíc s obřím jasným „šrámem" po výbuchu megaatomovky, z něj
  vyražený roj úlomků, které se pomalu otáčejí.
- Vesmírné pozadí: mlhoviny, hvězdy, vzdálené planety s prstenci.
- Boj: nepřátelské stíhačky na oběžných drahách, lasery, homing torpéda s plošným
  zásahem, štíty, vlny.

## Struktura

```
index.html        načtení Babylon.js z CDN, plátno, startovní obrazovka
src/toon.js       komiksový toon shader, paleta, pomocné funkce
src/environment.js vesmír, mlhoviny, planety, rozbitý měsíc a jeho úlomky
src/cockpit.js    kokpit, knipl, tlačítka, posuvník energie, maňásek, VR ovládání
src/combat.js     nepřátelé, lasery, torpéda, efekty, vlny
src/audio.js      zvuky generované ve WebAudio (bez zvukových souborů)
src/main.js       scéna, herní smyčka, pohybový model lodi
```

## Poznámky k ladění

V konzoli prohlížeče je `DF.debug` s odkazy na scénu, kokpit, boj a stav lodi.
`DF.debug.combat.stats` ukazuje počty výstřelů, zásahů a zabití.
`DF.ship.freezeDrift = true` zastaví let vpřed (hodí se při zkoumání scény).
