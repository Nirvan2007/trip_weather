window.addEventListener('DOMContentLoaded', () => {
  const masthead = document.querySelector('.masthead'),
    menuToggle = document.createElement('button'),
    menu = document.createElement('nav'),
    quickActions = document.createElement('div');
  menuToggle.className = 'menu-toggle';
  menuToggle.type = 'button';
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-controls', 'assembly-menu');
  menuToggle.innerHTML = '<span>Menu</span><b aria-hidden="true">&#9776;</b>';
  const closeMenu = () => {
    menu.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false')
  };
  menuToggle.onclick = () => {
    const open = menu.classList.toggle('is-open');
    menuToggle.setAttribute('aria-expanded', String(open))
  };
  menu.id = 'assembly-menu';
  menu.className = 'assembly-menu';
  menu.innerHTML = '<a href="#bench">New trip</a><a href="#ledger">Daily call</a><a href="#manifest">Packing list</a>';
  const themeToggle = document.createElement('button');
  themeToggle.type = 'button';
  themeToggle.className = 'theme-toggle';
  const THEME_KEY = 'forge-theme',
    metaTheme = document.getElementById('theme-color-meta'),
    paint = t => {
      themeToggle.innerHTML = t === 'dark' ? '<span>Light mode</span><b aria-hidden="true">&#9728;</b>' : '<span>Dark mode</span><b aria-hidden="true">&#9789;</b>';
      themeToggle.setAttribute('aria-pressed', String(t === 'dark'));
      if (metaTheme) metaTheme.content = t === 'dark' ? '#182019' : '#f3ebdf'
    };
  paint(document.documentElement.getAttribute('data-theme') || 'light');
  themeToggle.onclick = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch (e) {}
    paint(next);
    closeMenu()
  };
  menu.append(themeToggle);
  masthead.append(menuToggle, menu);
  quickActions.className = 'quick-actions hidden';
  quickActions.innerHTML = '<button type="button" data-jump="manifest"><span>Things to pack</span><b aria-hidden="true">&#8595;</b></button><button type="button" data-jump="top" aria-label="Back to top"><span>Back to top</span><b aria-hidden="true">&#8593;</b></button>';
  document.body.append(quickActions);
  const syncPanelState = () => {
    const hidden = $('results').classList.contains('hidden');
    menu.querySelectorAll('a[href="#ledger"],a[href="#manifest"]').forEach(a => {
      a.classList.toggle('is-disabled', hidden);
      a.setAttribute('aria-disabled', String(hidden))
    });
    quickActions.classList.toggle('hidden', hidden)
  };
  menu.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (link) {
      if (link.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        return
      }
      closeMenu();
      return
    }
  });
  document.addEventListener('click', e => {
    if (!menu.classList.contains('is-open')) return;
    if (masthead.contains(e.target)) return;
    closeMenu()
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) {
      closeMenu();
      menuToggle.focus()
    }
  });
  new MutationObserver(syncPanelState).observe($('results'), {
    attributes: true,
    attributeFilter: ['class']
  });
  syncPanelState();
  quickActions.addEventListener('click', e => {
    const button = e.target.closest('[data-jump]');
    if (!button) return;
    const target = button.dataset.jump === 'top' ? document.body : $(button.dataset.jump);
    target?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  });
  $('days').addEventListener('click', e => {
    const day = e.target.closest('.day');
    if (!day) return;
    day.classList.toggle('is-open');
    day.setAttribute('aria-expanded', String(day.classList.contains('is-open')))
  });
  $('days').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const day = e.target.closest('.day');
    if (!day) return;
    e.preventDefault();
    day.click()
  });
  new MutationObserver(() => {
    $('days').querySelectorAll('.day').forEach(day => {
      day.tabIndex = 0;
      day.setAttribute('role', 'button');
      day.setAttribute('aria-expanded', String(day.classList.contains('is-open')))
    })
  }).observe($('days'), {
    childList: true
  })
});
const $ = id => document.getElementById(id),
  form = $('trip-form'),
  city = $('city'),
  start = $('start'),
  end = $('end'),
  submit = $('submit'),
  sections = ['loading', 'error', 'places', 'results'].map($);
let trip, busy = false;
const bounds = () => {
  const today = new Date().toLocaleDateString('en-CA'),
    latest = new Date(Date.now() + 15 * 86400000).toLocaleDateString('en-CA');
  [start, end].forEach(x => {
    x.min = today;
    x.max = latest
  });
  return {
    today,
    latest
  }
};
bounds();
const f = d => {
  const mm = +d.precipitation_sum || 0,
    p = +d.precipitation_probability_max || 0,
    feelsMax = Number.isFinite(+d.apparent_temperature_max) ? +d.apparent_temperature_max : +d.temperature_2m_max,
    feelsMin = Number.isFinite(+d.apparent_temperature_min) ? +d.apparent_temperature_min : +d.temperature_2m_min;
  return {
    rain: p >= 45 || mm >= 2,
    heavy: p >= 75 || mm >= 10,
    heat: feelsMax >= 31,
    wind: +d.wind_speed_10m_max >= 35,
    cold: feelsMin <= 11,
    uv: +d.uv_index_max >= 7,
    feelsMax,
    feelsMin
  }
};
const fmt = (x, o) => new Date(`${x}T12:00`).toLocaleDateString(undefined, o);

function hide() {
  sections.forEach(x => x.classList.add('hidden'))
}

function show(id) {
  hide();
  $(id).classList.remove('hidden')
}

function setBusy(x) {
  busy = x;
  submit.disabled = x;
  submit.firstElementChild.textContent = x ? 'Checking…' : 'Assemble trip'
}

function reset() {
  hide();
  form.closest('.bench').classList.remove('hidden');
  setBusy(false);
  scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}

function fail(t, c) {
  $('error-title').textContent = t;
  $('error-copy').textContent = c;
  form.closest('.bench').classList.add('hidden');
  setBusy(false);
  show('error')
}

function advice(d, x, index) {
  const actualMax = Math.round(d.temperature_2m_max),
    actualMin = Math.round(d.temperature_2m_min),
    range = actualMax - actualMin;
  if (x.heavy && x.heat) return 'Hot and very wet: keep the main plans indoors and carry water for the humid spells.';
  if (x.heavy && x.cold) return 'A cold, wet day: choose indoor stops and bring waterproof layers for short walks between them.';
  if (x.heavy) return index % 2 ? 'Persistent rain: make this an indoor-first day and keep a dry change of clothes close.' : 'Heavy rain is likely: plan a flexible indoor day and pack proper rain protection.';
  if (x.heat && x.rain) return 'Warm but showery: schedule outdoor time early, then keep a nearby indoor option.';
  if (x.heat) return range >= 12 ? `Hotter by afternoon (${actualMin}° to ${actualMax}°C): start outside early and carry water.` : 'Hot through the day: choose shade, drink often, and keep the hardest walking for morning.';
  if (x.rain && x.wind) return 'Wet and windy: favour sheltered routes, secure hats, and keep raincoats handy.';
  if (x.rain) return index % 2 ? 'Showers are possible: raincoats and a short indoor backup will keep plans moving.' : 'A damp day: keep the itinerary flexible and put waterproof layers within reach.';
  if (x.cold && x.uv) return `Cool start, bright finish (${actualMin}° to ${actualMax}°C): layer up, then keep sun protection handy.`;
  if (x.cold) return range >= 10 ? `A chilly start (${actualMin}°C): use warm layers that can come off as the day warms.` : 'Cool conditions: begin with a warm layer and plan comfortable outdoor stops.';
  if (x.wind) return 'Breezy conditions: choose sheltered stops and secure hats and loose layers.';
  if (x.uv) return 'A good outdoor day: use sunscreen and shade around midday.';
  return index % 2 ? 'A steady day for outdoor plans with no major weather obstacle.' : 'Comfortable conditions: the day should work well for an easy outdoor itinerary.';
}

function icon(x) {
  return x.heavy ? '☂' : x.rain ? '☂' : x.heat ? '☀' : x.wind ? '≋' : x.cold ? '◌' : x.uv ? '✳' : '✦'
}

function packing(days) {
  const a = new Set(['Comfortable walking shoes', 'Water bottles']);
  days.forEach(d => {
    const x = f(d);
    if (x.rain)['Rain jackets', 'Compact umbrella', 'Spare socks'].forEach(i => a.add(i));
    if (x.heat || x.uv)['Sunscreen SPF 30+', 'A hat for everyone'].forEach(i => a.add(i));
    if (x.heat) a.add('Light, breathable clothes');
    if (x.cold) a.add('Light layers');
    if (x.wind) a.add('Light windbreaker')
  });
  return [...a]
}
async function places(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
  if (!r.ok) throw Error('The city search did not respond.');
  return (await r.json()).results || []
}
async function weather(p) {
  const q = new URLSearchParams({
      latitude: p.latitude,
      longitude: p.longitude,
      timezone: 'auto',
      start_date: trip.start,
      end_date: trip.end,
      daily: 'temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,uv_index_max,wind_speed_10m_max'
    }),
    r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!r.ok) throw Error('The forecast service did not respond.');
  const j = await r.json();
  if (!j.daily?.time?.length) throw Error('There is no forecast for those dates yet.');
  return j.daily.time.map((t, i) => Object.fromEntries(Object.entries(j.daily).map(([k, v]) => [k, v[i]])))
}

function draw(p, days) {
  const n = k => days.filter(d => f(d)[k]).length,
    r = n('rain'),
    h = n('heat'),
    heavy = n('heavy');
  $('location').textContent = `${p.name}, ${p.country}`;
  $('summary').textContent = heavy ? 'Plan around the wet days.' : r && h ? 'Rain and heat both need a plan.' : r ? 'A few wet-weather pivots.' : h ? 'Pace the day around the heat.' : 'The conditions look workable.';
  $('summary-copy').textContent = heavy ? `${heavy} ${heavy===1?'day has':'days have'} significant rain forecast. Keep the itinerary flexible and identify indoor alternatives first.` : r && h ? `${r} wet and ${h} hot ${r===1&&h===1?'day needs':'days need'} a little extra preparation.` : r ? `${r} ${r===1?'day needs':'days need'} rain cover; the remaining outlook is workable.` : h ? `${h} ${h===1?'day runs':'days run'} hot, so claim the cooler hours for outdoor plans.` : 'No large weather signal looks set to disrupt the trip.';
  $('dates').textContent = `${fmt(days[0].time,{month:'short',day:'numeric'})} — ${fmt(days.at(-1).time,{month:'short',day:'numeric'})}`;
  const list = $('days');
  list.innerHTML = '';
  days.forEach((d, index) => {
    const x = f(d),
      e = document.createElement('article');
    e.className = `day ${x.heavy||x.heat?'caution':''}`;
    e.innerHTML = `<div class="day-date"><strong>${fmt(d.time,{weekday:'short'})}</strong><small>${fmt(d.time,{month:'short',day:'numeric'})}</small></div><div class="signal" role="img" aria-label="Weather signal">${icon(x)}</div><p>${advice(d,x,index)}</p><div class="metrics"><span>${Math.round(d.temperature_2m_max)}° / ${Math.round(d.temperature_2m_min)}° actual</span><span>${Math.round(x.feelsMax)}° / ${Math.round(x.feelsMin)}° feels like</span><span>${Math.round(d.precipitation_probability_max||0)}% rain</span><span>${Math.round(d.wind_speed_10m_max||0)} km/h</span></div>`;
    list.append(e)
  });
  const bag = $('packing');
  bag.innerHTML = '';
  packing(days).forEach(i => {
    const li = document.createElement('li');
    li.textContent = i;
    bag.append(li)
  });
  form.closest('.bench').classList.add('hidden');
  setBusy(false);
  show('results');
  scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}
async function load(p) {
  if (busy) return;
  setBusy(true);
  show('loading');
  try {
    draw(p, await weather(p))
  } catch (e) {
    fail('The forecast needs another try.', e instanceof TypeError ? 'Check your connection and try again.' : e.message)
  }
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const b = bounds(),
    days = Math.round((new Date(`${end.value}T12`) - new Date(`${start.value}T12`)) / 86400000) + 1;
  if (!city.value.trim() || !start.value || !end.value) return fail('A few parts are missing.', 'Add a destination and both travel dates.');
  if (start.value < b.today || end.value < start.value || days > 14 || end.value > b.latest) return fail('Those dates do not fit the forecast window.', 'Choose up to 14 days, starting today and within the next 16 days.');
  trip = {
    start: start.value,
    end: end.value
  };
  setBusy(true);
  show('loading');
  try {
    const ps = await places(city.value.trim());
    if (!ps.length) return fail('That destination did not resolve.', 'Check the spelling or add the country.');
    if (ps.length === 1) {
      busy = false;
      return load(ps[0])
    }
    const list = $('place-list');
    list.innerHTML = '';
    ps.forEach(p => {
      const b = document.createElement('button');
      b.innerHTML = `<span>${p.name}</span><small>${[p.admin1,p.country].filter(Boolean).join(', ')}</small><b>↗</b>`;
      b.onclick = () => load(p);
      list.append(b)
    });
    form.closest('.bench').classList.add('hidden');
    setBusy(false);
    show('places')
  } catch (e) {
    fail('The city search needs another try.', e instanceof TypeError ? 'Check your connection and try again.' : e.message)
  }
});
document.querySelectorAll('[data-reset]').forEach(b => b.onclick = reset);
