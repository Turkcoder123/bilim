// BILIM — sahypa taýýarlyk skripti (index.html-den aýryldy: CSP script-src 'self' üçin)
/* viewport meta ýok/ýitirilen bolsa (köne keşirlenen HTML) — derrew goýýarys */
(function () {
  var h = document.head;
  if (!h) return;
  if (!document.querySelector('meta[name="viewport"]')) {
    var m = document.createElement('meta');
    m.setAttribute('name', 'viewport');
    m.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
    h.appendChild(m);
  }
  document.documentElement.classList.add('js');
})();
