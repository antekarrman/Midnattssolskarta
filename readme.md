# Midnattssolskarta: Midnattssolsutforskare i Norra Europa

En interaktiv webbapplikation för att beräkna och visualisera var midnattssolen är synlig under midsommarsolståndet i norra Europa. Applikationen tar hänsyn till atmosfärisk refraktion, observatörens höjd (horisontsänkning) och eventuella terränghinder (berg) i siktlinjen mot norr.

## Funktioner

1. **Interaktiv Karta (Leaflet.js)**: Shadas med midnattssolsgränsen vid havsnivå. Uppdateras i realtid när datum eller inställningar ändras.
2. **Datumväljare (Midsommarsolståndet)**: Dra i reglaget för att se hur midnattssolsgränsen förskjuts norrut när man rör sig bort från den 21 juni.
3. **Atmosfärisk Refraktion**: Använder **Sæmundssons formel** för att beräkna hur mycket atmosfären böjer ljusstrålarna. Detta gör att solen syns även när den geometriskt befinner sig upp till ~0.57° under horisonten.
4. **Horisontsänkning (Dip)**: Beräknar hur mycket horisonten sänks baserat på höjden ö.h. ($d \approx 1.62' \sqrt{h}$).
5. **Terränganalys (Berg)**: Gör en realtidsförfrågan till **Open-Meteo Elevation API** för att hämta en 100 km lång profil norrut från den klickade punkten. Visar om berg blockerar siktlinjen till solen vid midnatt och ritar upp detta i en snygg SVG-profil.

## Formler som används

* **Deklination ($\delta$)**:
  $$\delta = 23.439 \cdot \sin\left(\frac{2\pi(284 + n)}{365}\right)$$
* **Geometrisk solhöjd vid midnatt ($a_{\text{midnatt}}$)**:
  $$a_{\text{midnatt}} = \text{latitud} + \delta - 90^\circ$$
* **Refraktion ($R$ i bågminuter)**:
  $$R = \frac{1.02}{\tan\left(h + \frac{10.3}{h + 5.11}\right)}$$
* **Horisontsänkning ($d$ i grader)**:
  $$d = 0.027^\circ \cdot \sqrt{\text{höjd}}$$
* **Jordkrökningseffekt vid avstånd $x$**:
  $$\text{Fall} = \frac{x^2}{2 \cdot R_{\text{jord}}}$$

## Installation & Körning

Öppna helt enkelt `index.html` i valfri modern webbläsare. Ingen installation eller server krävs (förutom internetuppkoppling för att ladda kartkaklor och anropa höjd-API:et).
