// The case study's section guide: marks the section being read, jumps to one on click,
// and steps aside once the study has scrolled past it.
(function () {
  var guide = document.querySelector('.k-guide');
  if (!guide) return;
  var links = [].slice.call(guide.querySelectorAll('a'));
  var sections = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
  var study = document.querySelector('.more'); // the footer sits fixed behind the page, so watch where the study ends
  var calm = matchMedia('(prefers-reduced-motion: reduce)');

  // where a section sits in the page, ignoring the slide-up it may not have played yet
  function top(el) {
    var y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  }

  function update() {
    var line = scrollY + innerHeight * 0.4;
    var current = 0; // "Top" until the first section is reached
    sections.forEach(function (s, i) { if (i && top(s) <= line) current = i; });
    links.forEach(function (a, i) {
      a.classList.toggle('is-current', i === current);
      if (i === current) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    guide.classList.toggle('is-hidden', study.getBoundingClientRect().bottom < guide.getBoundingClientRect().bottom + 24);
  }

  links.forEach(function (a, i) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      // 100px clear of the top, so the heading lands below the nav
      // "Top" goes all the way up
      scrollTo({ top: i ? top(sections[i]) - 100 : 0, behavior: calm.matches ? 'auto' : 'smooth' });
    });
  });

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();
