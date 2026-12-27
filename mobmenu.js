// BILIM — dizaýn nusgalaryndaky mobil menýu (öň inline <script> bolan)
(function () {
    var b = document.getElementById('menuBtn');
    var m = document.getElementById('mobmenu');
    if (!b || !m) return;
    b.addEventListener('click', function () {
      var open = m.hidden;
      m.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
    });
  })();
